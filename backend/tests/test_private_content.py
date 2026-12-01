import time
import unittest
from unittest.mock import patch

from app import create_app
from app.extensions import db
from app.models import ContentRecord, ProjectMetadata
from app.routes.content import EVENTS


CLIENT = '0x' + 'aa' * 20
FREELANCER = '0x' + 'bb' * 20
ARBITRATOR = '0x' + 'cc' * 20
OUTSIDER = '0x' + 'dd' * 20
CORE = '0x' + '22' * 20
HASH = '0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45'
TX_HASH = '0x' + '11' * 32


class TestConfig:
    TESTING = True
    SECRET_KEY = 'test-only-secret'
    RPC_URL = 'https://rpc.invalid'
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    CORS_ORIGINS = 'http://localhost:61060'
    AUTH_ORIGIN = 'http://localhost:61060'
    TARGET_CHAIN_ID = 11155111
    CORE_ADDRESS = CORE
    MANAGER_ADDRESS = '0x' + '33' * 20


class FakeRpc:
    def __init__(self):
        self.latest = 107

    def call(self, method, params):
        if method == 'eth_chainId':
            return hex(11155111)
        if method == 'eth_blockNumber':
            return hex(self.latest)
        if method == 'web3_sha3':
            return HASH if params[0] == '0x616263' else '0x' + 'ff' * 32
        if method == 'eth_getTransactionReceipt':
            return {
                'status': '0x1', 'blockNumber': hex(100), 'from': FREELANCER,
                'to': CORE,
                'logs': [{
                    'address': CORE,
                    'topics': [next(iter(EVENTS['WORK'])), hex(1), hex(0)],
                    'data': HASH + '00' * 32,
                    'logIndex': '0x0',
                }],
            }
        raise AssertionError(method)


class FakeReader:
    def project(self, project_id, include_milestones=False):
        if project_id != 1:
            return None
        return {
            'client': CLIENT, 'freelancer': FREELANCER, 'arbitrator': ARBITRATOR,
        }


class PrivateContentTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.context = self.app.app_context()
        self.context.push()
        self.client = self.app.test_client()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.context.pop()

    def login_as(self, address):
        with self.client.session_transaction() as session:
            session['wallet_address'] = address
            session['wallet_signed_at'] = time.time()

    def test_wallet_challenge_and_private_metadata(self):
        challenge = self.client.get('/api/auth/challenge', query_string={'address': CLIENT})
        self.assertEqual(challenge.status_code, 200)
        self.assertIn('Nonce:', challenge.get_json()['message'])
        with patch('app.auth.recover_signer', return_value=CLIENT):
            response = self.client.post('/api/auth/verify', json={'signature': 'signed'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get('/api/auth/me').get_json()['address'], CLIENT)

        with patch('app.routes.projects.ChainReader', return_value=FakeReader()):
            response = self.client.put('/api/projects/1/metadata', json={
                'title': 'Design', 'description': 'Private project brief',
            })
            self.assertEqual(response.status_code, 200)
            self.assertEqual(self.client.get('/api/projects/1/metadata').get_json()['description'], 'Private project brief')
        self.assertEqual(db.session.get(ProjectMetadata, (11155111, CORE, 1)).title, 'Design')

        self.login_as(OUTSIDER)
        with patch('app.routes.projects.ChainReader', return_value=FakeReader()):
            self.assertEqual(self.client.get('/api/projects/1/metadata').status_code, 403)
        with patch('app.routes.content.ChainReader', return_value=FakeReader()):
            self.assertEqual(self.client.get('/api/content?projectId=1').status_code, 403)

    def test_content_requires_matching_confirmed_event_and_role(self):
        self.login_as(FREELANCER)
        payload = {
            'projectId': 1, 'milestoneIndex': 0, 'kind': 'WORK',
            'body': 'abc', 'txHash': TX_HASH,
        }
        fake = FakeRpc()
        with patch('app.routes.content.ChainReader', return_value=FakeReader()), patch('app.routes.content.JsonRpc', return_value=fake):
            fake.latest = 105
            self.assertEqual(self.client.post('/api/content', json=payload).status_code, 425)
            fake.latest = 107
            self.assertEqual(self.client.post('/api/content', json={**payload, 'body': 'wrong'}).status_code, 400)
            response = self.client.post('/api/content', json=payload)
            self.assertEqual(response.status_code, 201)
            self.assertEqual(self.client.post('/api/content', json=payload).status_code, 200)
        self.assertEqual(ContentRecord.query.count(), 1)
        self.login_as(CLIENT)
        with patch('app.routes.content.ChainReader', return_value=FakeReader()):
            records = self.client.get('/api/content?projectId=1').get_json()['items']
        self.assertEqual(records[0]['body'], 'abc')
        self.assertEqual(records[0]['contentHash'], HASH)

    def test_evidence_requires_case_link_to_project_milestone(self):
        self.login_as(CLIENT)

        class EvidenceRpc(FakeRpc):
            linked_case = 5

            def call(self, method, params):
                if method == 'eth_call':
                    return hex(self.linked_case)
                if method == 'eth_getTransactionReceipt':
                    return {
                        'status': '0x1', 'blockNumber': hex(100), 'from': CLIENT,
                        'to': TestConfig.MANAGER_ADDRESS,
                        'logs': [{
                            'address': TestConfig.MANAGER_ADDRESS,
                            'topics': [next(iter(EVENTS['EVIDENCE'])), hex(5), '0x' + '00' * 12 + CLIENT[2:]],
                            'data': HASH,
                            'logIndex': '0x2',
                        }],
                    }
                return super().call(method, params)

        payload = {
            'projectId': 1, 'milestoneIndex': 0, 'caseId': 5,
            'kind': 'EVIDENCE', 'body': 'abc', 'txHash': TX_HASH,
        }
        fake = EvidenceRpc()
        with patch('app.routes.content.ChainReader', return_value=FakeReader()), patch('app.routes.content.JsonRpc', return_value=fake):
            self.assertEqual(self.client.post('/api/content', json=payload).status_code, 201)
            fake.linked_case = 6
            self.assertEqual(self.client.post('/api/content', json=payload).status_code, 400)
        self.login_as(ARBITRATOR)
        with patch('app.routes.content.ChainReader', return_value=FakeReader()):
            self.assertEqual(self.client.get('/api/content?projectId=1').get_json()['items'][0]['kind'], 'EVIDENCE')


if __name__ == '__main__':
    unittest.main()
