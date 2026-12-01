"""Private text anchored by confirmed Core or DisputeManager events.

Content never changes the chain project or milestone state. The API verifies
the receipt and original text once, then stores an immutable record.
"""

import re

from flask import Blueprint, current_app, jsonify, request

from ..auth import wallet_address
from ..chain_reader import ChainReader, JsonRpc, TransientRpcError
from ..extensions import db
from ..models import ContentRecord
from ..utils.serializers import to_iso


bp = Blueprint('content', __name__)
HASH = re.compile(r'0x[0-9a-fA-F]{64}\Z')
EVENTS = {
    'WORK': {
        '0xff551b06df87f59a486035d0f1183c805934d184a556a12a2f864300b30fbe38',
        '0xc7877aa0e041ed2c31b978fbc6a136fac3962c8db4cb9328c05d1eded724ac96',
    },
    'REVISION_REASON': {'0x4015c818442ce967d404241cd7b3a05a110a53a8ad3a6c6a4f91ddba06513738'},
    'EVIDENCE': {'0x99b1761a6da5d48dd6760d41fd0356d50d2bb2bc00576680c277c6c43456e825'},
}
CASE_ID_OF = '0xa83efef2'
CONTENT_CONFIRMATIONS = 6


def _error(message, status):
    return jsonify({'error': {'message': message}}), status


@bp.errorhandler(TransientRpcError)
def rpc_unavailable(_failure):
    return _error('Sepolia RPC is temporarily unavailable', 503)


@bp.errorhandler(RuntimeError)
@bp.errorhandler(ValueError)
def rpc_invalid(failure):
    current_app.logger.warning('Content RPC read failed: %s', failure)
    return _error('Could not read the configured Sepolia contracts', 503)


def _positive_int(value):
    return value if type(value) is int and value > 0 else None


def _milestone_index(value):
    return value if type(value) is int and 0 <= value <= 9 else None


def _project_for_reader(project_id, address):
    project = ChainReader(current_app.config).project(project_id)
    if project is None:
        return None, _error('Project does not exist on Sepolia', 404)
    participants = (project['client'], project['freelancer'], project['arbitrator'])
    if address not in {item.lower() for item in participants}:
        return None, _error('Only project participants can read this text', 403)
    return project, None


def _matching_log(receipt, kind, project_id, milestone_index, case_id, address, content_hash):
    expected_address = current_app.config['MANAGER_ADDRESS' if kind == 'EVIDENCE' else 'CORE_ADDRESS'].lower()
    if not receipt.get('to') or receipt['to'].lower() != expected_address:
        return None
    for log in receipt.get('logs', []):
        topics = [topic.lower() for topic in log.get('topics', [])]
        if log.get('address', '').lower() != expected_address or len(topics) < 3 or topics[0] not in EVENTS[kind]:
            continue
        data = log.get('data', '').lower()
        if not HASH.fullmatch(data[:66]) or data[:66] != content_hash:
            continue
        if kind == 'EVIDENCE':
            if int(topics[1], 16) != case_id or '0x' + topics[2][-40:] != address:
                continue
        elif int(topics[1], 16) != project_id or int(topics[2], 16) != milestone_index:
            continue
        return int(log['logIndex'], 16)
    return None


def _serialize(record):
    return {
        'id': record.id,
        'projectId': record.project_id,
        'milestoneIndex': record.milestone_index,
        'caseId': record.case_id,
        'kind': record.kind,
        'author': record.author_address,
        'body': record.body,
        'contentHash': record.content_hash,
        'txHash': record.tx_hash,
        'blockNumber': record.block_number,
        'createdAt': to_iso(record.created_at),
    }


@bp.post('/content')
def save_content():
    address = wallet_address()
    if not address:
        return _error('Sign in with your wallet first', 401)
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return _error('Expected a JSON object', 400)
    project_id = _positive_int(payload.get('projectId'))
    milestone_index = _milestone_index(payload.get('milestoneIndex'))
    kind = payload.get('kind')
    body = payload.get('body')
    tx_hash = payload.get('txHash')
    case_id = _positive_int(payload.get('caseId')) if kind == 'EVIDENCE' else None
    if (
        project_id is None or milestone_index is None or kind not in EVENTS or
        not isinstance(body, str) or not 1 <= len(body) <= 1000 or
        not isinstance(tx_hash, str) or not HASH.fullmatch(tx_hash) or
        (kind == 'EVIDENCE' and case_id is None)
    ):
        return _error('Invalid project, milestone, kind, text, case, or transaction hash', 400)
    project, denied = _project_for_reader(project_id, address)
    if denied:
        return denied
    if kind == 'WORK' and address != project['freelancer'].lower():
        return _error('Only the freelancer can save work text', 403)
    if kind == 'REVISION_REASON' and address != project['client'].lower():
        return _error('Only the client can save a revision reason', 403)
    if kind == 'EVIDENCE' and address not in {
        project['client'].lower(), project['freelancer'].lower(),
    }:
        return _error('Only the client or freelancer can save evidence', 403)

    try:
        body_bytes = body.encode('utf-8')
    except UnicodeEncodeError:
        return _error('Text must be valid UTF-8', 400)

    try:
        rpc = JsonRpc(current_app.config.get('RPC_URL'))
        if int(rpc.call('eth_chainId', []), 16) != current_app.config['TARGET_CHAIN_ID']:
            return _error('RPC is connected to the wrong chain', 503)
        receipt = rpc.call('eth_getTransactionReceipt', [tx_hash])
        if not receipt or int(receipt.get('status', '0x0'), 16) != 1:
            return _error('Transaction is not confirmed successfully', 409)
        block_number = int(receipt['blockNumber'], 16)
        latest = int(rpc.call('eth_blockNumber', []), 16)
        if latest - block_number < CONTENT_CONFIRMATIONS:
            return _error('Wait for six blocks after the transaction before saving text', 425)
        if receipt.get('from', '').lower() != address:
            return _error('Transaction sender does not match the signed-in wallet', 403)
        content_hash = rpc.call('web3_sha3', ['0x' + body_bytes.hex()]).lower()
        if not HASH.fullmatch(content_hash):
            return _error('RPC returned an invalid content hash', 502)
        if kind == 'EVIDENCE':
            data = CASE_ID_OF + f'{project_id:064x}{milestone_index:064x}'
            linked = rpc.call('eth_call', [{
                'to': current_app.config['CORE_ADDRESS'], 'data': data,
            }, hex(block_number)])
            if int(linked, 16) != case_id:
                return _error('Evidence case does not belong to this milestone', 400)
    except TransientRpcError:
        return _error('RPC is temporarily unavailable; retry saving the same text later', 503)
    log_index = _matching_log(receipt, kind, project_id, milestone_index, case_id, address, content_hash)
    if log_index is None:
        return _error('No matching contract event and text hash in the transaction', 400)

    normalized_tx = tx_hash.lower()
    record = ContentRecord.query.filter_by(
        chain_id=current_app.config['TARGET_CHAIN_ID'],
        core_address=current_app.config['CORE_ADDRESS'].lower(),
        tx_hash=normalized_tx, log_index=log_index,
    ).first()
    if record is not None:
        return jsonify(_serialize(record))
    record = ContentRecord(
        chain_id=current_app.config['TARGET_CHAIN_ID'],
        core_address=current_app.config['CORE_ADDRESS'].lower(), project_id=project_id,
        milestone_index=milestone_index, case_id=case_id, kind=kind,
        author_address=address, body=body, content_hash=content_hash,
        tx_hash=normalized_tx, block_number=block_number, log_index=log_index,
    )
    db.session.add(record)
    db.session.commit()
    return jsonify(_serialize(record)), 201


@bp.get('/content')
def list_content():
    address = wallet_address()
    if not address:
        return _error('Sign in with your wallet first', 401)
    raw_id = request.args.get('projectId', '')
    if not raw_id.isdecimal() or int(raw_id) < 1:
        return _error('projectId must be a positive integer', 400)
    project_id = int(raw_id)
    _, denied = _project_for_reader(project_id, address)
    if denied:
        return denied
    records = ContentRecord.query.filter_by(
        chain_id=current_app.config['TARGET_CHAIN_ID'],
        core_address=current_app.config['CORE_ADDRESS'].lower(), project_id=project_id,
    ).order_by(ContentRecord.block_number, ContentRecord.log_index).all()
    return jsonify({'items': [_serialize(record) for record in records]})
