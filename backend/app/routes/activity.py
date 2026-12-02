"""Public transaction history and current-state dashboard metrics."""

from flask import Blueprint, current_app, jsonify, request

from ..activity_store import sync_activity
from ..chain_reader import RateLimitRpcError, TransientRpcError
from ..models import ActivityEvent
from ..public_state import public_projects, summarize_projects
from ..utils.serializers import to_iso


bp = Blueprint('activity', __name__)


def _error(message, status):
    return jsonify({'error': {'message': message}}), status


@bp.errorhandler(RateLimitRpcError)
def rpc_rate_limited(_failure):
    return _error('Sepolia RPC rate limit reached. Wait briefly, then retry history.', 503)


@bp.errorhandler(TransientRpcError)
def rpc_unavailable(_failure):
    return _error('Sepolia RPC is temporarily unavailable', 503)


@bp.errorhandler(RuntimeError)
@bp.errorhandler(ValueError)
def invalid_chain_read(failure):
    current_app.logger.warning('Activity RPC read failed: %s', failure)
    return _error(str(failure) if 'HISTORY_FROM_BLOCK' in str(failure) else 'Could not read Sepolia history', 503)


@bp.get('/analytics/summary')
def summary():
    projects, read_block, cached, stale = public_projects(current_app.config, force=request.args.get('refresh') == '1')
    return jsonify({
        **summarize_projects(projects, read_block),
        'source': 'database' if cached else 'chain', 'stale': stale,
    })


def _positive_number(raw, field):
    if raw is None:
        return None
    if not raw.isdecimal() or int(raw) < 1:
        raise ValueError(f'{field} must be a positive integer')
    return int(raw)


@bp.get('/transactions')
@bp.get('/projects/<int:project_id>/events')
def transactions(project_id=None):
    try:
        query_id = _positive_number(request.args.get('projectId'), 'projectId')
        before_id = _positive_number(request.args.get('beforeId'), 'beforeId')
        page_size = _positive_number(request.args.get('pageSize'), 'pageSize') or 20
    except ValueError as failure:
        return _error(str(failure), 400)
    if project_id is None:
        project_id = query_id
    elif query_id is not None and query_id != project_id:
        return _error('projectId conflicts with the URL', 400)
    if project_id is not None and project_id < 1:
        return _error('projectId must be positive', 400)
    if page_size > 50:
        return _error('pageSize must be at most 50', 400)
    refresh = request.args.get('refresh') == '1'
    read_block, checked_at, stale = sync_activity(current_app.config, force=refresh)
    rows = ActivityEvent.query.filter_by(
        chain_id=current_app.config['TARGET_CHAIN_ID'],
        core_address=current_app.config['CORE_ADDRESS'].lower(),
    )
    if project_id is not None:
        rows = rows.filter(ActivityEvent.project_id == project_id)
    if before_id is not None:
        rows = rows.filter(ActivityEvent.id < before_id)
    records = rows.order_by(ActivityEvent.id.desc()).limit(page_size + 1).all()
    has_more = len(records) > page_size
    records = records[:page_size]
    return jsonify({
        'items': [row.payload for row in records],
        'nextBeforeId': records[-1].id if has_more else None,
        'readBlock': read_block, 'checkedAt': to_iso(checked_at),
        'stale': stale, 'source': 'database',
    })
