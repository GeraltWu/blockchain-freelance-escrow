"""Small on-demand cache of public contract events; no background worker."""

from datetime import timedelta
from threading import Lock

from .chain_reader import TransientRpcError
from .event_reader import EventReader
from .extensions import db
from .models import ActivityCursor, ActivityEvent
from .utils.serializers import utcnow


SYNC_INTERVAL = timedelta(seconds=20)
RESCAN_BLOCKS = 12
SCAN_CHUNK_BLOCKS = 1000
_sync_lock = Lock()


def _cursor_key(config):
    return config['TARGET_CHAIN_ID'], config['CORE_ADDRESS'].lower()


def sync_activity(config, force=False):
    """Return (last scanned block, checked at, stale); keep cached rows on RPC failure."""
    key = _cursor_key(config)
    with _sync_lock:
        cursor = db.session.get(ActivityCursor, key)
        now = utcnow()
        if cursor and not force and now - cursor.checked_at < SYNC_INTERVAL:
            return cursor.block_number, cursor.checked_at, False

        try:
            reader = EventReader(config)
            start = max(reader.from_block, cursor.block_number - RESCAN_BLOCKS + 1) if cursor else reader.from_block
            start = min(start, reader.chain.block_number)
            events = []
            for first in range(start, reader.chain.block_number + 1, SCAN_CHUNK_BLOCKS):
                last = min(first + SCAN_CHUNK_BLOCKS - 1, reader.chain.block_number)
                events.extend(reader.scan_range(first, last))
        except TransientRpcError:
            if cursor:
                return cursor.block_number, cursor.checked_at, True
            raise

        ActivityEvent.query.filter(
            ActivityEvent.chain_id == key[0], ActivityEvent.core_address == key[1],
            ActivityEvent.block_number >= start,
        ).delete(synchronize_session=False)
        events.sort(key=lambda event: (event['blockNumber'], event['transactionIndex'], event['logIndex']))
        for event in events:
            db.session.add(ActivityEvent(
                chain_id=key[0], core_address=key[1], project_id=event['projectId'],
                block_number=event['blockNumber'], tx_hash=event['txHash'],
                log_index=event['logIndex'], payload=event,
            ))
        if cursor is None:
            cursor = ActivityCursor(chain_id=key[0], core_address=key[1])
            db.session.add(cursor)
        cursor.block_number = reader.chain.block_number
        cursor.checked_at = utcnow()
        db.session.commit()
        return cursor.block_number, cursor.checked_at, False
