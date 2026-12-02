"""Brief database cache for public state; chain remains authoritative."""

from datetime import timedelta
from threading import Lock

from .chain_reader import ChainReader, TransientRpcError
from .extensions import db
from .models import ProjectSnapshot
from .utils.serializers import utcnow


SNAPSHOT_TTL = timedelta(seconds=10)
_snapshot_lock = Lock()


def public_projects(config, force=False):
    """Return (projects, read block, from cache, stale)."""
    key = config['TARGET_CHAIN_ID'], config['CORE_ADDRESS'].lower()
    with _snapshot_lock:
        snapshot = db.session.get(ProjectSnapshot, key)
        if snapshot and not force and utcnow() - snapshot.checked_at < SNAPSHOT_TTL:
            return snapshot.projects, snapshot.read_block, True, False
        try:
            reader = ChainReader(config)
            projects = reader.projects(range(1, reader.project_count + 1))
        except TransientRpcError:
            if snapshot:
                return snapshot.projects, snapshot.read_block, True, True
            raise
        if snapshot is None:
            snapshot = ProjectSnapshot(chain_id=key[0], core_address=key[1])
            db.session.add(snapshot)
        snapshot.projects = projects
        snapshot.read_block = reader.block_number
        snapshot.checked_at = utcnow()
        db.session.commit()
        return projects, reader.block_number, False, False


def summarize_projects(projects, read_block):
    statuses = {status: 0 for status in ('CREATED', 'ACCEPTED', 'FUNDED', 'COMPLETED', 'CANCELLED')}
    funded_wei = 0
    unresolved_wei = 0
    for project in projects:
        statuses[project['status']] += 1
        if project['status'] in ('FUNDED', 'COMPLETED'):
            funded_wei += int(project['totalWei'])
        unresolved_wei += int(project['unresolvedWei'])
    return {
        'projectCount': len(projects), 'projectStatuses': statuses,
        'fundedWei': str(funded_wei), 'unresolvedWei': str(unresolved_wei),
        'allocatedWei': str(funded_wei - unresolved_wei), 'readBlock': read_block,
    }
