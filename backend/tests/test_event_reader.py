import unittest
from unittest.mock import Mock, patch

from app.chain_reader import JsonRpc, LogRangeRpcError, RateLimitRpcError
from app.event_reader import EventReader, decode_event


REGISTRY = '0x' + '11' * 20
CORE = '0x' + '22' * 20
MANAGER = '0x' + '33' * 20
CLIENT = '0x' + 'aa' * 20
FREELANCER = '0x' + 'bb' * 20
ARBITRATOR = '0x' + 'cc' * 20
CREATED_TOPIC = '0x983f3e1f2e1d58521ac0d94f10cf5f3ee5018fe4240deb33d4f116b98832dec2'
EVIDENCE_TOPIC = '0x99b1761a6da5d48dd6760d41fd0356d50d2bb2bc00576680c277c6c43456e825'
TIMED_OUT_TOPIC = '0x7af6aca1decd90059c07119a9c531b10c5249a5101d6c46777c291bc45473cd7'


def word(value):
    return f'{value:064x}'


def address_topic(address):
    return '0x' + '00' * 12 + address[2:]


class FakeRpc:
    latest = 110
    logs = [
        {
            'address': REGISTRY,
            'topics': [CREATED_TOPIC, '0x' + word(1), address_topic(CLIENT), address_topic(FREELANCER)],
            'data': '0x' + '00' * 12 + ARBITRATOR[2:] + word(1000) + word(200),
            'transactionHash': '0x' + '01' * 32,
            'blockNumber': hex(103), 'transactionIndex': '0x0', 'logIndex': '0x0',
        },
        {
            'address': MANAGER,
            'topics': [EVIDENCE_TOPIC, '0x' + word(2), address_topic(CLIENT)],
            'data': '0x' + '12' * 32,
            'transactionHash': '0x' + '02' * 32,
            'blockNumber': hex(104), 'transactionIndex': '0x0', 'logIndex': '0x1',
        },
    ]

    def call(self, method, params):
        if method == 'eth_chainId':
            return hex(11155111)
        if method == 'eth_blockNumber':
            return hex(self.latest)
        if method == 'eth_call':
            return '0x' + word(1) if params[0]['data'].startswith('0xa91a1080') else hex(3)
        if method == 'eth_getLogs':
            start = int(params[0]['fromBlock'], 16)
            end = int(params[0]['toBlock'], 16)
            assert end - start < 1000
            return [log for log in self.logs if start <= int(log['blockNumber'], 16) <= end]
        if method == 'eth_getBlockByNumber':
            return {'timestamp': hex(1700000000)}
        if method == 'eth_getTransactionByHash':
            return {'from': CLIENT}
        raise AssertionError((method, params))

    def batch(self, calls):
        return [self.call(method, params) for method, params in calls]

class EventReaderTest(unittest.TestCase):
    def test_log_range_limit_is_not_retried_as_a_rate_limit(self):
        rpc = JsonRpc('https://rpc.invalid')
        rpc._post = Mock(return_value={
            'id': 1, 'error': {
                'code': -32005, 'message': 'query returned more than 10000 results',
            },
        })
        with self.assertLogs('app.chain_reader', level='WARNING'):
            with patch('app.chain_reader.time.sleep') as pause:
                with self.assertRaises(LogRangeRpcError):
                    rpc.call('eth_getLogs', [{}])
        rpc._post.assert_called_once()
        pause.assert_not_called()

    def test_splits_provider_limited_ranges_without_losing_events(self):
        class LimitedRpc(FakeRpc):
            def __init__(self):
                self.ranges = []

            def call(self, method, params):
                if method == 'eth_getLogs':
                    first = int(params[0]['fromBlock'], 16)
                    last = int(params[0]['toBlock'], 16)
                    if last - first + 1 > 3:
                        raise LogRangeRpcError('Block range too large: maximum 3 blocks')
                    self.ranges.append((first, last))
                return super().call(method, params)

        rpc = LimitedRpc()
        reader = EventReader({
            'REGISTRY_ADDRESS': REGISTRY, 'CORE_ADDRESS': CORE,
            'MANAGER_ADDRESS': MANAGER, 'TARGET_CHAIN_ID': 11155111,
            'HISTORY_FROM_BLOCK': 100,
        }, rpc=rpc)
        events = reader.scan_range(100, 110)
        self.assertEqual([event['blockNumber'] for event in events], [103, 104])
        self.assertEqual([event['projectId'] for event in events], [1, 1])
        covered = [block for first, last in rpc.ranges for block in range(first, last + 1)]
        self.assertEqual(covered, list(range(100, 111)))

    def test_single_block_range_failure_stops_splitting(self):
        rpc = FakeRpc()
        reader = EventReader({
            'REGISTRY_ADDRESS': REGISTRY, 'CORE_ADDRESS': CORE,
            'MANAGER_ADDRESS': MANAGER, 'TARGET_CHAIN_ID': 11155111,
            'HISTORY_FROM_BLOCK': 100,
        }, rpc=rpc)
        with patch.object(rpc, 'call', side_effect=LogRangeRpcError('too many results')) as call:
            with self.assertRaises(LogRangeRpcError):
                reader.scan_range(103, 103)
        call.assert_called_once()

    def test_decodes_timeout_split_amounts(self):
        event = decode_event({
            'address': MANAGER,
            'topics': [TIMED_OUT_TOPIC, '0x' + word(2), '0x' + word(1), '0x' + word(0)],
            'data': '0x' + word(51) + word(50),
            'transactionHash': '0x' + '03' * 32,
            'blockNumber': hex(105), 'transactionIndex': '0x0', 'logIndex': '0x0',
        }, {'registry': REGISTRY, 'core': CORE, 'manager': MANAGER})
        self.assertEqual(event['event'], 'DisputeTimedOut')
        self.assertEqual(event['projectId'], 1)
        self.assertEqual(event['clientWei'], '51')
        self.assertEqual(event['freelancerWei'], '50')

    def test_rpc_batch_retries_provider_rate_limit(self):
        rpc = JsonRpc('https://rpc.invalid')
        rpc._post = Mock(side_effect=[
            RateLimitRpcError('HTTP 429'),
            [{'jsonrpc': '2.0', 'id': 1, 'result': '0x1'}],
        ])
        with patch('app.chain_reader.time.sleep') as pause:
            self.assertEqual(rpc.batch([('eth_blockNumber', [])]), ['0x1'])
        self.assertEqual(pause.call_count, 1)

    def test_page_decodes_project_and_evidence_events(self):
        reader = EventReader({
            'REGISTRY_ADDRESS': REGISTRY, 'CORE_ADDRESS': CORE,
            'MANAGER_ADDRESS': MANAGER, 'TARGET_CHAIN_ID': 11155111,
            'HISTORY_FROM_BLOCK': 100,
        }, rpc=FakeRpc())
        data = reader.page(project_id=1)
        self.assertEqual([item['event'] for item in data['items']], ['EvidenceSubmitted', 'ProjectCreated'])
        self.assertEqual([item['projectId'] for item in data['items']], [1, 1])
        self.assertEqual(data['items'][1]['totalWei'], '1000')
        self.assertEqual(data['items'][0]['from'], CLIENT)
        self.assertEqual(data['fromBlock'], 100)
        self.assertIsNone(data['nextBeforeBlock'])
        self.assertEqual(reader.page(project_id=2)['items'], [])

    def test_cursor_reaches_older_events_without_an_indexer(self):
        rpc = FakeRpc()
        rpc.latest = 1200
        reader = EventReader({
            'REGISTRY_ADDRESS': REGISTRY, 'CORE_ADDRESS': CORE,
            'MANAGER_ADDRESS': MANAGER, 'TARGET_CHAIN_ID': 11155111,
            'HISTORY_FROM_BLOCK': 100,
        }, rpc=rpc)
        newest = reader.page()
        self.assertEqual(newest['items'], [])
        self.assertEqual(newest['nextBeforeBlock'], 200)
        older = reader.page(before_block=newest['nextBeforeBlock'])
        self.assertEqual(len(older['items']), 2)
        self.assertIsNone(older['nextBeforeBlock'])
        self.assertEqual(reader.page(window_blocks=100)['nextBeforeBlock'], 1100)


if __name__ == '__main__':
    unittest.main()
