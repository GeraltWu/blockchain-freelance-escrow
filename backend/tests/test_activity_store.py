import unittest
from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch

from app import create_app
from app.chain_reader import TransientRpcError
from app.extensions import db
from app.models import ActivityCursor, ActivityEvent
from app.utils.serializers import utcnow


CORE = '0x' + '22' * 20


class TestConfig:
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    CORS_ORIGINS = 'http://localhost:61060'
    TARGET_CHAIN_ID = 11155111
    CORE_ADDRESS = CORE


def event(block):
    return {
        'event': 'ProjectAccepted', 'projectId': 1,
        'blockNumber': block, 'transactionIndex': 0, 'logIndex': 0,
        'txHash': '0x' + f'{block:064x}',
    }


class FakeReader:
    from_block = 100

    def __init__(self, fail_from=None):
        self.chain = SimpleNamespace(block_number=3010)
        self.fail_from = fail_from
        self.ranges = []

    def scan_range(self, first, last):
        self.ranges.append((first, last))
        if self.fail_from is not None and first >= self.fail_from:
            raise RuntimeError('eth_getLogs failed: invalid params')
        return [event(block) for block in (103, 1050, 2050) if first <= block <= last]


class ActivityStoreTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.context = self.app.app_context()
        self.context.push()
        self.client = self.app.test_client()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.context.pop()

    def seed_cache(self, block=110, age=60):
        db.session.add(ActivityCursor(
            chain_id=11155111, core_address=CORE, block_number=block,
            checked_at=utcnow() - timedelta(seconds=age),
        ))
        payload = event(103)
        db.session.add(ActivityEvent(
            chain_id=11155111, core_address=CORE, project_id=1,
            block_number=103, tx_hash=payload['txHash'], log_index=0, payload=payload,
        ))
        db.session.commit()

    def test_saved_history_survives_provider_and_decode_errors(self):
        self.seed_cache()
        for failure in (RuntimeError('invalid params'), ValueError('bad RPC data'), TransientRpcError('offline')):
            with self.subTest(failure=type(failure).__name__):
                with patch('app.activity_store.EventReader', side_effect=failure):
                    with self.assertLogs('app.activity_store', level='WARNING'):
                        response = self.client.get('/api/transactions')
                self.assertEqual(response.status_code, 200)
                data = response.get_json()
                self.assertTrue(data['stale'])
                self.assertEqual(data['readBlock'], 110)
                self.assertEqual([item['blockNumber'] for item in data['items']], [103])

    def test_no_cache_still_reports_unsuccessful_initial_sync(self):
        with patch('app.activity_store.EventReader', side_effect=RuntimeError('invalid params')):
            with self.assertLogs(level='WARNING'):
                response = self.client.get('/api/transactions')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(ActivityCursor.query.count(), 0)

    def test_long_gap_commits_chunks_and_resumes_after_later_failure(self):
        reader = FakeReader(fail_from=1100)
        with patch('app.activity_store.EventReader', return_value=reader):
            with self.assertLogs('app.activity_store', level='WARNING'):
                response = self.client.get('/api/transactions')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertTrue(data['stale'])
        self.assertEqual(data['readBlock'], 1099)
        self.assertEqual([item['blockNumber'] for item in data['items']], [1050, 103])
        self.assertEqual(reader.ranges, [(100, 1099), (1100, 2099)])

        # Partial progress must not be hidden by the successful-sync cache interval.
        resumed = FakeReader()
        with patch('app.activity_store.EventReader', return_value=resumed):
            response = self.client.get('/api/transactions')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertFalse(data['stale'])
        self.assertEqual(data['readBlock'], 3010)
        self.assertEqual(resumed.ranges[0][0], 1088)
        self.assertTrue(all(last - first + 1 <= 1000 for first, last in resumed.ranges))
        self.assertEqual([item['blockNumber'] for item in data['items']], [2050, 1050, 103])
        self.assertEqual(ActivityEvent.query.count(), 3)

    def test_recent_success_reuses_history_without_rpc(self):
        self.seed_cache(age=0)
        with patch('app.activity_store.EventReader') as reader:
            response = self.client.get('/api/transactions')
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.get_json()['stale'])
        reader.assert_not_called()


if __name__ == '__main__':
    unittest.main()
