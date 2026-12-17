import time
import unittest
from unittest.mock import patch

from flask import g

from app import create_app
from app.chain_reader import TransientRpcError
from app.extensions import db
from app.models import ProjectMetadata
from app.public_state import _snapshot_lock


CLIENT = '0x' + 'a' * 40
FREELANCER = '0x' + 'b' * 40
ARBITRATOR = '0x' + 'c' * 40
OTHER = '0x' + 'd' * 40


class TestConfig:
    TESTING = True
    SECRET_KEY = 'test-only-secret'
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    CORS_ORIGINS = 'http://localhost:61060'
    TARGET_CHAIN_ID = 11155111
    CORE_ADDRESS = '0x' + '2' * 40


class FakeReader:
    block_number = 50
    project_count = 2

    def project(self, project_id, include_milestones=False):
        projects = {
            1: {'client': CLIENT, 'freelancer': FREELANCER, 'arbitrator': ARBITRATOR, 'status': 'ACCEPTED'},
            2: {'client': OTHER, 'freelancer': CLIENT, 'arbitrator': ARBITRATOR, 'status': 'FUNDED'},
        }
        if project_id not in projects:
            return None
        result = {
            'projectId': project_id, 'chainId': 11155111, 'readBlock': 50,
            'totalWei': str(100 * project_id), 'unresolvedWei': '0', 'deadline': None,
            'milestoneCount': 1, **projects[project_id],
        }
        if include_milestones:
            result['milestones'] = [{'index': 0, 'description': 'Wireframes', 'amountWei': '100', 'status': 'PENDING'}]
        return result

    def projects(self, project_ids):
        return [self.project(project_id) for project_id in project_ids]


class ProjectRoutesTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.context = self.app.app_context()
        self.context.push()
        self.client = self.app.test_client()
        db.session.add(ProjectMetadata(
            chain_id=11155111, core_address=TestConfig.CORE_ADDRESS,
            project_id=1, title='Design', description='Private project description',
        ))
        db.session.commit()
        self.reader_patch = patch('app.routes.projects.ChainReader', return_value=FakeReader())
        self.reader_patch.start()
        self.snapshot_reader_patch = patch('app.public_state.ChainReader', return_value=FakeReader())
        self.snapshot_reader_patch.start()

    def tearDown(self):
        self.reader_patch.stop()
        self.snapshot_reader_patch.stop()
        db.session.remove()
        db.drop_all()
        self.context.pop()

    def test_list_reads_chain_filters_and_paginates(self):
        data = self.client.get('/api/projects?page=1&pageSize=1').get_json()
        self.assertEqual(data['total'], 2)
        self.assertEqual([item['projectId'] for item in data['items']], [2])
        self.assertEqual(data['readBlock'], 50)
        self.assertEqual(data['source'], 'chain')
        response = self.client.get(f'/api/projects?address={CLIENT}&role=client')
        self.assertEqual([item['projectId'] for item in response.get_json()['items']], [1])
        detail = self.client.get('/api/projects/1').get_json()
        self.assertEqual(detail['title'], 'Design')
        self.assertEqual(detail['milestones'][0]['description'], 'Wireframes')
        self.assertNotIn('description', detail)

    def test_metadata_uses_current_chain_roles(self):
        with self.client.session_transaction() as session:
            session['wallet_address'] = CLIENT
            session['wallet_signed_at'] = time.time()
        response = self.client.put('/api/projects/2/metadata', json={
            'title': 'Not allowed', 'description': '',
        })
        self.assertEqual(response.status_code, 403)
        response = self.client.put('/api/projects/1/metadata', json={
            'title': 'New title', 'description': 'Only participants',
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(db.session.get(ProjectMetadata, (11155111, TestConfig.CORE_ADDRESS, 1)).title, 'New title')

    def test_other_deployment_metadata_does_not_appear(self):
        db.session.add(ProjectMetadata(
            chain_id=11155111, core_address='0x' + '3' * 40,
            project_id=2, title='Another deployment', description='Private',
        ))
        db.session.commit()
        response = self.client.get('/api/projects/2')
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.get_json()['title'])

    def test_invalid_query_and_unknown_project(self):
        self.assertEqual(self.client.get('/api/projects?pageSize=100').status_code, 400)
        self.assertEqual(self.client.get('/api/projects?role=client').status_code, 400)
        self.assertEqual(self.client.get('/api/projects/7').status_code, 404)

    def test_health_checks_rpc(self):
        data = self.client.get('/api/health').get_json()
        self.assertEqual(data['database'], 'ok')
        self.assertEqual(data['rpc'], 'ok')
        self.assertEqual(data['projectCount'], 2)

    def test_project_response_exposes_backend_processing_time(self):
        response = self.client.get('/api/projects/1')
        self.assertEqual(response.status_code, 200)
        self.assertRegex(response.headers['Server-Timing'], r'^app;dur=\d+\.\d$')

    def test_slow_successful_request_is_logged_without_query_contents(self):
        @self.app.before_request
        def simulate_slow_request():
            g.request_started -= 3

        with self.assertLogs(self.app.logger, level='INFO') as logs:
            response = self.client.get('/api/projects/1?note=private-value')
        self.assertEqual(response.status_code, 200)
        message = '\n'.join(logs.output)
        self.assertIn('path=/api/projects/1', message)
        self.assertIn('status=200', message)
        self.assertNotIn('private-value', message)

    def test_dashboard_summary_uses_current_chain_state(self):
        response = self.client.get('/api/analytics/summary')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data['projectStatuses']['ACCEPTED'], 1)
        self.assertEqual(data['projectStatuses']['FUNDED'], 1)
        self.assertEqual(data['fundedWei'], '200')
        self.assertEqual(data['readBlock'], 50)

    def test_public_snapshot_reuses_data_and_survives_rpc_failure(self):
        first = self.client.get('/api/projects').get_json()
        self.assertEqual(first['source'], 'chain')
        second = self.client.get('/api/projects').get_json()
        self.assertEqual(second['source'], 'database')
        with patch('app.public_state.ChainReader', side_effect=TransientRpcError('offline')):
            stale = self.client.get('/api/projects?refresh=1').get_json()
        self.assertTrue(stale['stale'])
        self.assertEqual(stale['source'], 'database')
        self.assertEqual(stale['items'], second['items'])

    def test_slow_refresh_does_not_block_other_requests_with_saved_data(self):
        first = self.client.get('/api/projects').get_json()
        _snapshot_lock.acquire()
        try:
            with patch('app.public_state.ChainReader') as reader:
                response = self.client.get('/api/projects?refresh=1')
            reader.assert_not_called()
        finally:
            _snapshot_lock.release()
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertTrue(data['stale'])
        self.assertEqual(data['source'], 'database')
        self.assertEqual(data['items'], first['items'])

    def test_waiting_without_a_snapshot_does_not_start_a_second_slow_read(self):
        with patch('app.public_state._snapshot_lock') as lock:
            lock.acquire.side_effect = [False, True]
            with patch('app.public_state.ChainReader') as reader:
                response = self.client.get('/api/projects')
        self.assertEqual(response.status_code, 503)
        reader.assert_not_called()
        lock.release.assert_called_once()


if __name__ == '__main__':
    unittest.main()
