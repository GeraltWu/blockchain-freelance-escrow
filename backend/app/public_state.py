"""Brief database cache for public state; chain remains authoritative."""

import logging
from datetime import timedelta
from threading import Lock

from .chain_reader import ChainReader, PROJECT_READ_SECONDS, TransientRpcError
from .extensions import db
from .models import ProjectSnapshot
from .utils.serializers import utcnow


SNAPSHOT_TTL = timedelta(seconds=10)
_snapshot_lock = Lock()
logger = logging.getLogger(__name__)


def public_projects(config, force=False):
    """Return (projects, read block, from cache, stale)."""
    key = config['TARGET_CHAIN_ID'], config['CORE_ADDRESS'].lower()
    snapshot = db.session.get(ProjectSnapshot, key)
    if snapshot and not force and utcnow() - snapshot.checked_at < SNAPSHOT_TTL:
        return snapshot.projects, snapshot.read_block, True, False
    waited = False
    if not _snapshot_lock.acquire(blocking=False):
        if snapshot:
            # Do not queue cached page requests behind a slow upstream refresh.
            return snapshot.projects, snapshot.read_block, True, True
        if not _snapshot_lock.acquire(timeout=PROJECT_READ_SECONDS):
            raise TransientRpcError('Project data is still loading; retry shortly')
        waited = True
    try:
        snapshot = db.session.get(ProjectSnapshot, key)
        if waited and snapshot is None:
            raise TransientRpcError('Project data could not be refreshed; retry shortly')
        if snapshot and (not force or waited) and utcnow() - snapshot.checked_at < SNAPSHOT_TTL:
            return snapshot.projects, snapshot.read_block, True, False
        try:
            reader = ChainReader(config)
            projects = reader.projects(range(1, reader.project_count + 1))
        except (RuntimeError, ValueError) as failure:
            logger.warning('Public project refresh failed: %s', failure)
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
    finally:
        _snapshot_lock.release()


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
