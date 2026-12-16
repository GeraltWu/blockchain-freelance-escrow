"""Small on-demand cache of public contract events; no background worker."""

import logging
from datetime import timedelta
from threading import Lock

from .event_reader import EventReader, WINDOW_BLOCKS
from .extensions import db
from .models import ActivityCursor, ActivityEvent
from .utils.serializers import utcnow


SYNC_INTERVAL = timedelta(seconds=20)
RESCAN_BLOCKS = 12
SCAN_CHUNK_BLOCKS = WINDOW_BLOCKS
_sync_lock = Lock()
logger = logging.getLogger(__name__)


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
            for first in range(start, reader.chain.block_number + 1, SCAN_CHUNK_BLOCKS):
                last = min(first + SCAN_CHUNK_BLOCKS - 1, reader.chain.block_number)
                events = reader.scan_range(first, last)
                # Commit only completely read chunks, so later failures retain progress.
                ActivityEvent.query.filter(
                    ActivityEvent.chain_id == key[0], ActivityEvent.core_address == key[1],
                    ActivityEvent.block_number >= first,
                ).delete(synchronize_session=False)
                events.sort(key=lambda event: (event['blockNumber'], event['transactionIndex'], event['logIndex']))
                for event in events:
                    db.session.add(ActivityEvent(
                        chain_id=key[0], core_address=key[1], project_id=event['projectId'],
                        block_number=event['blockNumber'], tx_hash=event['txHash'],
                        log_index=event['logIndex'], payload=event,
                    ))
                if cursor is None:
                    cursor = ActivityCursor(
                        chain_id=key[0], core_address=key[1], checked_at=now - SYNC_INTERVAL,
                    )
                    db.session.add(cursor)
                cursor.block_number = last
                # An incomplete catch-up must not be treated as a fresh full sync.
                if last == reader.chain.block_number:
                    cursor.checked_at = utcnow()
                db.session.commit()
        except (RuntimeError, ValueError) as failure:
            logger.warning('Activity sync failed: saved_block=%s reason=%s',
                           cursor.block_number if cursor else None, failure)
            if cursor:
                return cursor.block_number, cursor.checked_at, True
            raise
        return cursor.block_number, cursor.checked_at, False
