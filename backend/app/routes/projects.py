"""Public project lists use a brief snapshot; details and roles use Sepolia."""

from flask import Blueprint, current_app, jsonify, request

from ..auth import wallet_address
from ..chain_reader import ChainReader, TransientRpcError
from ..extensions import db
from ..models import ProjectMetadata
from ..public_state import public_projects, summarize_projects
from ..utils.validators import is_valid_address


bp = Blueprint('projects', __name__)
PROJECT_STATUSES = {'CREATED', 'ACCEPTED', 'FUNDED', 'COMPLETED', 'CANCELLED'}
ROLES = {'client', 'freelancer', 'arbitrator'}


def _error(message, status=400):
    return jsonify({'error': {'message': message}}), status


@bp.errorhandler(TransientRpcError)
def rpc_unavailable(_error):
    return _error_response('Sepolia RPC is temporarily unavailable', 503)


@bp.errorhandler(RuntimeError)
@bp.errorhandler(ValueError)
def rpc_invalid(error):
    current_app.logger.warning('Project RPC read failed: %s', error)
    return _error_response('Could not read the configured Sepolia contracts', 503)


def _error_response(message, status):
    return jsonify({'error': {'message': message}}), status


def _positive_query_int(name, default):
    raw = request.args.get(name)
    if raw is None:
        return default
    if not raw.isdecimal() or int(raw) < 1:
        return None
    return int(raw)


def _metadata_map():
    return {
        row.project_id: row
        for row in ProjectMetadata.query.filter_by(
            chain_id=current_app.config['TARGET_CHAIN_ID'],
            core_address=current_app.config['CORE_ADDRESS'].lower(),
        ).all()
    }


def _with_title(project, metadata):
    project['title'] = metadata.title if metadata else None
    project.pop('milestoneCount', None)
    return project


@bp.get('/health')
def health():
    reader = ChainReader(current_app.config)
    return jsonify({
        'database': 'ok', 'chainId': current_app.config['TARGET_CHAIN_ID'],
        'rpc': 'ok', 'readBlock': reader.block_number, 'projectCount': reader.project_count,
    })


@bp.get('/projects')
def list_projects():
    address = request.args.get('address')
    role = request.args.get('role')
    status = request.args.get('status')
    page = _positive_query_int('page', 1)
    page_size = _positive_query_int('pageSize', 10)
    if address is not None and not is_valid_address(address):
        return _error('address must be 0x followed by 40 hex characters')
    if role is not None and role not in ROLES:
        return _error('role must be client, freelancer, or arbitrator')
    if role is not None and address is None:
        return _error('role requires an address filter')
    if status is not None and status not in PROJECT_STATUSES:
        return _error('invalid project status')
    if page is None or page_size is None or page_size > 50:
        return _error('page and pageSize must be positive integers; pageSize must be at most 50')

    projects, read_block, cached, stale = public_projects(current_app.config, force=request.args.get('refresh') == '1')
    titles = _metadata_map()
    matches = []
    for original in reversed(projects):
        project = original.copy()
        project_id = project['projectId']
        if address:
            normalized = address.lower()
            if role:
                if project[role].lower() != normalized:
                    continue
            elif normalized not in {project[item].lower() for item in ROLES}:
                continue
        if status and project['status'] != status:
            continue
        matches.append(_with_title(project, titles.get(project_id)))

    start = (page - 1) * page_size
    return jsonify({
        'items': matches[start:start + page_size], 'total': len(matches),
        'page': page, 'pageSize': page_size, 'readBlock': read_block,
        'source': 'database' if cached else 'chain', 'stale': stale,
        'summary': summarize_projects(projects, read_block),
    })


@bp.get('/projects/<int:project_id>')
def get_project(project_id):
    reader = ChainReader(current_app.config)
    project = reader.project(project_id, include_milestones=True)
    if project is None:
        return _error('Project does not exist on Sepolia', 404)
    metadata = db.session.get(ProjectMetadata, (
        current_app.config['TARGET_CHAIN_ID'], current_app.config['CORE_ADDRESS'].lower(), project_id,
    ))
    return jsonify({**_with_title(project, metadata), 'source': 'chain'})


@bp.route('/projects/<int:project_id>/metadata', methods=['GET', 'PUT'])
def project_metadata(project_id):
    address = wallet_address()
    if not address:
        return _error('Sign in with your wallet first', 401)
    project = ChainReader(current_app.config).project(project_id)
    if project is None:
        return _error('Project does not exist on Sepolia', 404)
    participants = {project[item].lower() for item in ROLES}
    if address not in participants:
        return _error('Only project participants can access metadata', 403)
    metadata = db.session.get(ProjectMetadata, (
        current_app.config['TARGET_CHAIN_ID'], current_app.config['CORE_ADDRESS'].lower(), project_id,
    ))
    if request.method == 'PUT':
        if address != project['client'].lower():
            return _error('Only the client can edit project metadata', 403)
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return _error('Expected a JSON object', 400)
        title = payload.get('title')
        description = payload.get('description')
        if not isinstance(title, str) or len(title) > 120 or not isinstance(description, str) or len(description) > 2000:
            return _error('Title must be at most 120 characters and description at most 2000', 400)
        if metadata is None:
            metadata = ProjectMetadata(
                chain_id=current_app.config['TARGET_CHAIN_ID'],
                core_address=current_app.config['CORE_ADDRESS'].lower(), project_id=project_id,
            )
            db.session.add(metadata)
        metadata.title = title.strip() or None
        metadata.description = description
        db.session.commit()
    return jsonify({
        'projectId': project_id,
        'title': metadata.title if metadata else None,
        'description': metadata.description if metadata else None,
    })
