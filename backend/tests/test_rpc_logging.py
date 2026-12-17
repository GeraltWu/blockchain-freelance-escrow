import io
import json
import ssl
import unittest
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError, URLError

from app.chain_reader import JsonRpc, LogRangeRpcError, TransientRpcError, rpc_ssl_context


class RpcLoggingTest(unittest.TestCase):
    def test_remaining_budget_limits_each_rpc_socket_timeout(self):
        with patch('app.chain_reader.time.monotonic', return_value=100):
            rpc = JsonRpc('https://rpc.invalid', budget_seconds=12)
        response = MagicMock()
        response.__enter__.return_value = io.BytesIO(b'{"jsonrpc":"2.0","id":1,"result":"0x1"}')
        with patch('app.chain_reader.time.monotonic', return_value=105):
            with patch('app.chain_reader.urlopen', return_value=response) as open_rpc:
                self.assertEqual(rpc.call('eth_blockNumber', []), '0x1')
        self.assertEqual(open_rpc.call_args.kwargs['timeout'], 7)

    def test_exhausted_budget_does_not_start_another_rpc(self):
        with patch('app.chain_reader.time.monotonic', return_value=100):
            rpc = JsonRpc('https://rpc.invalid', budget_seconds=12)
        with patch('app.chain_reader.time.monotonic', return_value=113):
            with patch('app.chain_reader.urlopen') as open_rpc:
                with self.assertRaises(TransientRpcError):
                    rpc.call('eth_blockNumber', [])
        open_rpc.assert_not_called()

    def test_batch_can_return_individual_errors_for_a_pinned_project_read(self):
        rpc = JsonRpc('https://rpc.invalid')
        rpc._post = MagicMock(return_value=[
            {'id': 2, 'error': {'code': 3, 'message': 'execution reverted: Project not found'}},
            {'id': 1, 'result': '0x2'},
        ])
        with self.assertLogs('app.chain_reader', level='WARNING'):
            results = rpc.batch([('eth_call', []), ('eth_call', [])], return_errors=True)
        self.assertEqual(results[0], '0x2')
        self.assertIsInstance(results[1], RuntimeError)

    def test_provider_data_explains_range_limit_without_leaking_endpoint(self):
        rpc = JsonRpc('https://rpc.invalid/v2/private-api-key')
        response = {'id': 1, 'error': {
            'code': -32602, 'message': 'invalid params',
            'data': 'Block range too large: maximum 1400 blocks. Endpoint: ' + rpc.url,
        }}
        with self.assertLogs('app.chain_reader', level='WARNING') as logs:
            with self.assertRaises(LogRangeRpcError) as caught:
                rpc._result(response, 1, 'eth_getLogs')
        self.assertIn('maximum 1400 blocks', str(caught.exception))
        self.assertIn('maximum 1400 blocks', '\n'.join(logs.output))
        self.assertNotIn('private-api-key', str(caught.exception))
        self.assertNotIn('private-api-key', '\n'.join(logs.output))

    def test_https_uses_trusted_bundle_with_certificate_and_hostname_checks(self):
        context = rpc_ssl_context()
        self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)
        self.assertTrue(context.check_hostname)
        self.assertGreater(context.cert_store_stats()['x509_ca'], 0)
        response = MagicMock()
        response.__enter__.return_value = io.BytesIO(b'{"jsonrpc":"2.0","id":1,"result":"0xaa36a7"}')
        with patch('app.chain_reader.urlopen', return_value=response) as open_rpc:
            self.assertEqual(JsonRpc('https://rpc.invalid').call('eth_chainId', []), '0xaa36a7')
        self.assertIs(open_rpc.call_args.kwargs['context'], context)

    def test_network_error_logs_method_host_and_reason_without_full_url(self):
        url = 'https://rpc.invalid/v2/private-api-key'
        rpc = JsonRpc(url)
        with patch('app.chain_reader.urlopen', side_effect=URLError('Timed out: ' + url)):
            with self.assertLogs('app.chain_reader', level='WARNING') as logs:
                with self.assertRaises(TransientRpcError):
                    rpc.call('eth_chainId', [])
        message = '\n'.join(logs.output)
        self.assertIn('method=eth_chainId', message)
        self.assertIn('host=rpc.invalid', message)
        self.assertIn('Timed out', message)
        self.assertNotIn('private-api-key', message)

    def test_http_rejection_logs_status_without_response_body(self):
        rpc = JsonRpc('https://rpc.invalid/v2/private-api-key')
        body = json.dumps({'error': {'message': 'Rejected private-api-key'}}).encode()
        failure = HTTPError(rpc.url, 403, 'Forbidden', {}, io.BytesIO(body))
        with patch('app.chain_reader.urlopen', side_effect=failure):
            with self.assertLogs('app.chain_reader', level='WARNING') as logs:
                with self.assertRaises(RuntimeError) as caught:
                    rpc.call('eth_blockNumber', [])
        self.assertIn('status=403', '\n'.join(logs.output))
        self.assertNotIn('private-api-key', '\n'.join(logs.output))
        self.assertNotIn('private-api-key', str(caught.exception))
        self.assertIn('HTTP 403', str(caught.exception))

    def test_provider_error_logs_code(self):
        rpc = JsonRpc('https://rpc.invalid')
        with self.assertLogs('app.chain_reader', level='WARNING') as logs:
            with self.assertRaises(RuntimeError):
                rpc._result({'id': 1, 'error': {'code': -32000, 'message': 'rejected'}}, 1, 'eth_call')
        self.assertIn('code=-32000', '\n'.join(logs.output))


if __name__ == '__main__':
    unittest.main()
