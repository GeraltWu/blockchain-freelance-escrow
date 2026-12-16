"""Read and decode contract events from bounded Sepolia block ranges."""

import logging

from .chain_reader import ChainReader, JsonRpc, LogRangeRpcError, TransientRpcError, _bytes_result, _word
from .utils.validators import is_valid_address


WINDOW_BLOCKS = 1000
BATCH_SIZE = 20
GET_CASE = '0xa91a1080'
logger = logging.getLogger(__name__)

# topic0: (contract, name, indexed fields, data fields)
EVENTS = {
    '0x983f3e1f2e1d58521ac0d94f10cf5f3ee5018fe4240deb33d4f116b98832dec2': ('registry', 'ProjectCreated', [('projectId', 'uint'), ('client', 'address'), ('freelancer', 'address')], [('arbitrator', 'address'), ('totalWei', 'uint'), ('deadline', 'uint')]),
    '0x3afbe557720c657b357055519b7971ffa35cd23fd38a67024de49537d7b20e40': ('core', 'ProjectAccepted', [('projectId', 'uint'), ('freelancer', 'address')], []),
    '0xe3805ed669490875ae87c5c8b1ad6ecca0e5e67305a833926d0d4317c4822fc0': ('core', 'ProjectCancelled', [('projectId', 'uint')], []),
    '0x26130d0cd3f6aa101d05e4a4f2ff016fd5b934363d17bdd03ff5dc03ec5934a9': ('core', 'ProjectFunded', [('projectId', 'uint')], [('totalWei', 'uint')]),
    '0xff551b06df87f59a486035d0f1183c805934d184a556a12a2f864300b30fbe38': ('core', 'MilestoneSubmitted', [('projectId', 'uint'), ('milestoneIndex', 'uint')], [('workHash', 'bytes32'), ('submittedAt', 'uint')]),
    '0x4015c818442ce967d404241cd7b3a05a110a53a8ad3a6c6a4f91ddba06513738': ('core', 'RevisionRequested', [('projectId', 'uint'), ('milestoneIndex', 'uint')], [('reasonHash', 'bytes32')]),
    '0xc7877aa0e041ed2c31b978fbc6a136fac3962c8db4cb9328c05d1eded724ac96': ('core', 'MilestoneResubmitted', [('projectId', 'uint'), ('milestoneIndex', 'uint')], [('workHash', 'bytes32'), ('submittedAt', 'uint')]),
    '0xd2d643d3a00650bae3ba42b65050d2d73940ec2348525d88971eb26c3b71a6d3': ('core', 'MilestoneApproved', [('projectId', 'uint'), ('milestoneIndex', 'uint')], [('amountWei', 'uint')]),
    '0x4c060846069acb8d9bb9ef8afbe7aea4e1a5dbd1c1ae09d0dbb7de7c3c1fd02f': ('core', 'MilestoneRefunded', [('projectId', 'uint'), ('milestoneIndex', 'uint')], [('amountWei', 'uint')]),
    '0x37e8063b72a944a76de602f32b82fd8c2a1c6f99564c727ffaf913c7762cd420': ('core', 'Withdrawal', [('projectId', 'uint'), ('recipient', 'address')], [('amountWei', 'uint')]),
    '0x54f187c009b2d185f930a6b4b9cf9b17e06d7998cfa573e8bb70754f47cc2157': ('manager', 'DisputeOpened', [('caseId', 'uint'), ('projectId', 'uint'), ('milestoneIndex', 'uint')], [('opener', 'address'), ('evidenceDeadline', 'uint')]),
    '0x99b1761a6da5d48dd6760d41fd0356d50d2bb2bc00576680c277c6c43456e825': ('manager', 'EvidenceSubmitted', [('caseId', 'uint'), ('submitter', 'address')], [('evidenceHash', 'bytes32')]),
    '0xc3a5fda120acdb55d48be9ebd352f102a5d5ca5978e9851a754d060310029c95': ('manager', 'DisputeResolved', [('caseId', 'uint'), ('projectId', 'uint'), ('milestoneIndex', 'uint')], [('payFreelancer', 'bool'), ('amountWei', 'uint')]),
    '0x7af6aca1decd90059c07119a9c531b10c5249a5101d6c46777c291bc45473cd7': ('manager', 'DisputeTimedOut', [('caseId', 'uint'), ('projectId', 'uint'), ('milestoneIndex', 'uint')], [('clientWei', 'uint'), ('freelancerWei', 'uint')]),
}


def _decode(word, field_type, field_name):
    if len(word) != 32:
        raise ValueError('Invalid event field length')
    value = int.from_bytes(word, 'big')
    if field_type == 'address':
        return '0x' + word[-20:].hex()
    if field_type == 'bytes32':
        return '0x' + word.hex()
    if field_type == 'bool':
        if value not in (0, 1):
            raise ValueError('Invalid event boolean')
        return bool(value)
    return str(value) if field_name.endswith('Wei') else value


def decode_event(log, addresses):
    topics = log.get('topics', [])
    if not topics or topics[0].lower() not in EVENTS:
        return None
    contract, name, indexed, data_fields = EVENTS[topics[0].lower()]
    if log.get('address', '').lower() != addresses[contract] or len(topics) != len(indexed) + 1:
        return None
    data = _bytes_result(log.get('data'))
    if len(data) != 32 * len(data_fields):
        raise ValueError('Unexpected event data length')
    fields = {}
    for index, (field, field_type) in enumerate(indexed):
        fields[field] = _decode(_bytes_result(topics[index + 1]), field_type, field)
    for index, (field, field_type) in enumerate(data_fields):
        fields[field] = _decode(data[index * 32:(index + 1) * 32], field_type, field)
    return {
        'event': name, 'contract': contract, **fields,
        'txHash': log['transactionHash'].lower(),
        'blockNumber': int(log['blockNumber'], 16),
        'transactionIndex': int(log['transactionIndex'], 16),
        'logIndex': int(log['logIndex'], 16),
    }


def _batch(rpc, calls):
    results = []
    for start in range(0, len(calls), BATCH_SIZE):
        results.extend(rpc.batch(calls[start:start + BATCH_SIZE]))
    return results


class EventReader:
    def __init__(self, config, rpc=None):
        if not is_valid_address(config.get('MANAGER_ADDRESS')):
            raise ValueError('MANAGER_ADDRESS must be a deployed contract address')
        self.from_block = config.get('HISTORY_FROM_BLOCK')
        if type(self.from_block) is not int or self.from_block < 0:
            raise ValueError('Set HISTORY_FROM_BLOCK to the Registry deployment block to read history')
        self.chain = ChainReader(config, rpc=rpc or JsonRpc(config.get('HISTORY_RPC_URL') or 'https://sepolia.gateway.tenderly.co'))
        self.addresses = {
            'registry': config['REGISTRY_ADDRESS'].lower(),
            'core': config['CORE_ADDRESS'].lower(),
            'manager': config['MANAGER_ADDRESS'].lower(),
        }
        if self.from_block > self.chain.block_number:
            raise ValueError('HISTORY_FROM_BLOCK is above the current Sepolia block')

    def page(self, before_block=None, project_id=None, window_blocks=WINDOW_BLOCKS):
        if before_block is not None and before_block < self.from_block:
            raise ValueError('beforeBlock is before the Registry deployment block')
        last = min(before_block if before_block is not None else self.chain.block_number, self.chain.block_number)
        first = max(self.from_block, last - window_blocks + 1)
        events = self.scan_range(first, last)
        if project_id is not None:
            events = [event for event in events if event.get('projectId') == project_id]
        events.sort(key=lambda event: (event['blockNumber'], event['transactionIndex'], event['logIndex']), reverse=True)
        return self._response(events, first, last, first - 1 if first > self.from_block else None)

    def _logs(self, first, last):
        try:
            logs = self.chain.rpc.call('eth_getLogs', [{
                'address': list(self.addresses.values()),
                'fromBlock': hex(first), 'toBlock': hex(last),
            }])
        except LogRangeRpcError:
            if first == last:
                raise
            logger.info('Splitting activity log range: first=%s last=%s', first, last)
            middle = (first + last) // 2
            return self._logs(first, middle) + self._logs(middle + 1, last)
        if not isinstance(logs, list):
            raise ValueError('RPC returned invalid contract logs')
        return logs

    def scan_range(self, first, last):
        if first < self.from_block or last > self.chain.block_number or first > last:
            raise ValueError('Invalid activity block range')
        logs = self._logs(first, last)
        events = [event for log in logs if (event := decode_event(log, self.addresses)) is not None]

        # Evidence events index caseId but not projectId; resolve the case at the same read block.
        case_ids = sorted({event['caseId'] for event in events if event['event'] == 'EvidenceSubmitted'})
        if case_ids:
            cases = _batch(self.chain.rpc, [
                ('eth_call', [{
                    'to': self.addresses['manager'], 'data': GET_CASE + f'{case_id:064x}',
                }, self.chain.block_tag])
                for case_id in case_ids
            ])
            project_by_case = {case_id: _word(_bytes_result(raw), 0) for case_id, raw in zip(case_ids, cases)}
            for event in events:
                if event['event'] == 'EvidenceSubmitted':
                    event['projectId'] = project_by_case[event['caseId']]

        if events:
            blocks = sorted({event['blockNumber'] for event in events})
            hashes = sorted({event['txHash'] for event in events})
            block_data = _batch(self.chain.rpc, [
                ('eth_getBlockByNumber', [hex(block), False]) for block in blocks
            ])
            transactions = _batch(self.chain.rpc, [
                ('eth_getTransactionByHash', [tx_hash]) for tx_hash in hashes
            ])
            if any(data is None for data in block_data + transactions):
                raise TransientRpcError('Historical block or transaction is temporarily unavailable')
            timestamps = {block: int(data['timestamp'], 16) for block, data in zip(blocks, block_data)}
            senders = {tx_hash: data['from'].lower() for tx_hash, data in zip(hashes, transactions)}
            for event in events:
                event['timestamp'] = timestamps[event['blockNumber']]
                event['from'] = senders[event['txHash']]
        return events

    def _response(self, events, first, last, next_before_block):
        return {
            'items': events, 'fromBlock': first, 'toBlock': last,
            'readBlock': self.chain.block_number, 'nextBeforeBlock': next_before_block,
            'source': 'chain',
        }
