"""Read current Sepolia project state directly; no background index is needed."""

import json
import logging
import re
import ssl
import time
from datetime import datetime, timezone
from functools import lru_cache
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import parse_qsl, urlsplit

import certifi

from .utils.validators import is_valid_address


logger = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def rpc_ssl_context():
    return ssl.create_default_context(cafile=certifi.where())


def safe_rpc_error(detail, url):
    """Keep diagnostic reasons without logging endpoint URLs or their credentials."""
    message = str(detail).replace(url, '[RPC URL]') if url else str(detail)
    if url:
        try:
            parsed = urlsplit(url)
        except ValueError:
            return re.sub(r'https?://[^\s]+', '[RPC URL]', message)[:300]
        secrets = [parsed.username, parsed.password]
        secrets.extend(part for part in parsed.path.split('/') if len(part) >= 8)
        secrets.extend(value for _, value in parse_qsl(parsed.query) if value)
        for secret in filter(None, secrets):
            message = message.replace(secret, '[redacted]')
    return re.sub(r'https?://[^\s]+', '[RPC URL]', message)[:300]


PROJECT_STATUSES = ('CREATED', 'ACCEPTED', 'FUNDED', 'COMPLETED', 'CANCELLED')
MILESTONE_STATUSES = ('PENDING', 'SUBMITTED', 'REVISION_REQUESTED', 'DISPUTED', 'RELEASED', 'REFUNDED', 'SPLIT')
NEXT_PROJECT_ID = '0xe935b7b1'
GET_PROJECT = '0xf0f3f2c8'
GET_MILESTONE = '0x056da8df'
PROJECT_READ_SECONDS = 12


class TransientRpcError(RuntimeError):
    """A temporary provider or network failure."""


class RateLimitRpcError(TransientRpcError):
    """The RPC provider is throttling read requests."""


class LogRangeRpcError(RuntimeError):
    """A log query must use a smaller block range or result set."""


class JsonRpc:
    def __init__(self, url, budget_seconds=None):
        if not url or not url.startswith(('http://', 'https://')):
            raise ValueError('RPC_URL must be an HTTP(S) URL')
        self.url = url
        self.host = urlsplit(url).hostname or 'unknown'
        self.request_id = 0
        self.deadline = time.monotonic() + budget_seconds if budget_seconds is not None else None

    def _timeout(self):
        remaining = self.deadline - time.monotonic() if self.deadline is not None else 20
        if remaining <= 0:
            raise TransientRpcError('RPC read took too long; retry shortly')
        return min(20, remaining)

    def _retry_pause(self, attempt):
        delay = 1 + attempt * 2
        if self._timeout() <= delay:
            raise TransientRpcError('RPC read took too long; retry shortly')
        time.sleep(delay)

    def _post(self, payload, label):
        timeout = self._timeout()
        started = time.monotonic()
        body = json.dumps(payload).encode('utf-8')
        request = Request(self.url, data=body, headers={'Content-Type': 'application/json'})
        try:
            with urlopen(request, timeout=timeout, context=rpc_ssl_context()) as response:
                payload = json.load(response)
        except HTTPError as error:
            logger.warning('RPC HTTP error: method=%s host=%s status=%s elapsed=%.2fs',
                           label, self.host, error.code, time.monotonic() - started)
            try:
                message = json.load(error).get('error', {}).get('message')
            except (ValueError, AttributeError):
                message = None
            error_type = RateLimitRpcError if error.code == 429 else TransientRpcError if error.code >= 500 else RuntimeError
            detail = safe_rpc_error(message, self.url) if message else ''
            raise error_type(f'{label} failed: HTTP {error.code}' + (f' ({detail})' if detail else '')) from None
        except (URLError, TimeoutError, OSError) as error:
            reason = error.reason if isinstance(error, URLError) else error
            safe_reason = safe_rpc_error(reason, self.url)
            logger.warning('RPC network error: method=%s host=%s type=%s reason=%s elapsed=%.2fs',
                           label, self.host, type(reason).__name__, safe_reason,
                           time.monotonic() - started)
            raise TransientRpcError(f'{label} temporarily unavailable: {safe_reason}') from None
        except json.JSONDecodeError:
            logger.warning('RPC invalid JSON: method=%s host=%s elapsed=%.2fs',
                           label, self.host, time.monotonic() - started)
            raise RuntimeError(f'{label} returned invalid JSON') from None
        elapsed = time.monotonic() - started
        if elapsed >= 2:
            logger.info('Slow RPC response: method=%s host=%s elapsed=%.2fs', label, self.host, elapsed)
        return payload

    def _result(self, payload, request_id, label):
        if not isinstance(payload, dict) or payload.get('id') != request_id:
            logger.warning('RPC invalid response: method=%s host=%s', label, self.host)
            raise RuntimeError(f'{label} returned an invalid JSON-RPC response')
        if payload.get('error'):
            error = payload['error']
            detail = error.get('message', 'RPC error')
            if isinstance(error.get('data'), str):
                detail = f"{detail}: {error['data']}"
            message = safe_rpc_error(detail, self.url)
            code = error.get('code')
            logger.warning('RPC provider error: method=%s host=%s code=%s reason=%s', label, self.host, code, message)
            range_limited = label == 'eth_getLogs' and any(phrase in message.lower() for phrase in (
                'block range', 'blocks range', 'too many results',
                'query returned more than', 'response size exceeded',
            ))
            error_type = (
                LogRangeRpcError if range_limited else
                RateLimitRpcError if code in (429, -32005) else
                TransientRpcError if code == -32603 else RuntimeError
            )
            raise error_type(f'{label} failed: {message}')
        if 'result' not in payload:
            logger.warning('RPC missing result: method=%s host=%s', label, self.host)
            raise RuntimeError(f'{label} returned an invalid JSON-RPC response')
        return payload['result']

    def call(self, method, params):
        self.request_id += 1
        request_id = self.request_id
        for attempt in range(3):
            try:
                payload = self._post({
                    'jsonrpc': '2.0', 'id': request_id,
                    'method': method, 'params': params,
                }, method)
                return self._result(payload, request_id, method)
            except RateLimitRpcError:
                if attempt == 2:
                    raise
                self._retry_pause(attempt)

    def batch(self, calls, return_errors=False):
        if not calls:
            return []
        requests = []
        for method, params in calls:
            self.request_id += 1
            requests.append({
                'jsonrpc': '2.0', 'id': self.request_id,
                'method': method, 'params': params,
            })
        for attempt in range(3):
            try:
                responses = self._post(requests, 'RPC batch')
                if not isinstance(responses, list) or len(responses) != len(requests):
                    logger.warning('RPC invalid batch response: host=%s', self.host)
                    raise RuntimeError('RPC batch returned an invalid response')
                by_id = {item.get('id'): item for item in responses if isinstance(item, dict)}
                results = []
                for item in requests:
                    try:
                        results.append(self._result(by_id.get(item['id']), item['id'], item['method']))
                    except RateLimitRpcError:
                        raise
                    except RuntimeError as failure:
                        if not return_errors:
                            raise
                        results.append(failure)
                return results
            except RateLimitRpcError:
                if attempt == 2:
                    raise
                self._retry_pause(attempt)


def _bytes_result(hex_value):
    if not isinstance(hex_value, str) or not hex_value.startswith('0x'):
        raise ValueError('Invalid contract response')
    return bytes.fromhex(hex_value[2:])


def _word(data, offset):
    if offset < 0 or offset + 32 > len(data):
        raise ValueError('Truncated contract response')
    return int.from_bytes(data[offset:offset + 32], 'big')


def _address(data, offset):
    return '0x' + data[offset + 12:offset + 32].hex()


def _time(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ') if seconds else None


def decode_project(hex_value):
    data = _bytes_result(hex_value)
    if len(data) != 8 * 32:
        raise ValueError('Unexpected getProject response length')
    status = _word(data, 5 * 32)
    count = _word(data, 4 * 32)
    if status >= len(PROJECT_STATUSES) or not 1 <= count <= 10:
        raise ValueError('Invalid project state on chain')
    return {
        'client': _address(data, 0),
        'freelancer': _address(data, 32),
        'arbitrator': _address(data, 64),
        'deadline': _time(_word(data, 3 * 32)),
        'milestoneCount': count,
        'status': PROJECT_STATUSES[status],
        'totalWei': str(_word(data, 6 * 32)),
        'unresolvedWei': str(_word(data, 7 * 32)),
    }


def decode_milestone(hex_value):
    data = _bytes_result(hex_value)
    base = _word(data, 0)
    description_head = base + _word(data, base)
    length = _word(data, description_head)
    if length > 200 or description_head + 32 + length > len(data):
        raise ValueError('Invalid milestone description')
    status = _word(data, base + 2 * 32)
    if status >= len(MILESTONE_STATUSES):
        raise ValueError('Unknown milestone status')
    return {
        'description': data[description_head + 32:description_head + 32 + length].decode('utf-8'),
        'amountWei': str(_word(data, base + 32)),
        'status': MILESTONE_STATUSES[status],
        'workHash': '0x' + data[base + 3 * 32:base + 4 * 32].hex(),
        'revisionReasonHash': '0x' + data[base + 4 * 32:base + 5 * 32].hex(),
        'revisionCount': _word(data, base + 5 * 32),
        'lastSubmittedAt': _time(_word(data, base + 6 * 32)),
        'resolvedAt': _time(_word(data, base + 7 * 32)),
    }


class ChainReader:
    def __init__(self, config, rpc=None):
        for key in ('REGISTRY_ADDRESS', 'CORE_ADDRESS'):
            if not is_valid_address(config.get(key)):
                raise ValueError(f'{key} must be a deployed contract address')
        self.config = config
        self.rpc = rpc or JsonRpc(config.get('RPC_URL'), budget_seconds=PROJECT_READ_SECONDS)
        chain_id, block_number = self.rpc.batch([
            ('eth_chainId', []), ('eth_blockNumber', []),
        ])
        if int(chain_id, 16) != config['TARGET_CHAIN_ID']:
            raise RuntimeError('RPC is connected to the wrong chain')
        self.block_number = int(block_number, 16)
        self.block_tag = hex(self.block_number)
        self._project_count = None

    def _set_project_count(self, next_id):
        self._project_count = int(next_id, 16) - 1
        if self._project_count < 0:
            raise ValueError('Invalid nextProjectId response')

    @property
    def project_count(self):
        if self._project_count is None:
            self._set_project_count(self._call(self.config['REGISTRY_ADDRESS'], NEXT_PROJECT_ID))
        return self._project_count

    def _call(self, address, data):
        return self.rpc.call('eth_call', [{'to': address, 'data': data}, self.block_tag])

    def project(self, project_id, include_milestones=False):
        if project_id < 1:
            return None
        if self._project_count is None:
            # Read both at the pinned block; an unknown ID may revert only its own call.
            next_id, raw = self.rpc.batch([
                ('eth_call', [{'to': self.config['REGISTRY_ADDRESS'], 'data': NEXT_PROJECT_ID}, self.block_tag]),
                ('eth_call', [{'to': self.config['CORE_ADDRESS'], 'data': GET_PROJECT + f'{project_id:064x}'}, self.block_tag]),
            ], return_errors=True)
            if isinstance(next_id, Exception):
                raise next_id
            self._set_project_count(next_id)
        else:
            raw = None
        if project_id > self._project_count:
            return None
        if isinstance(raw, Exception):
            raise raw
        if raw is None:
            raw = self._call(self.config['CORE_ADDRESS'], GET_PROJECT + f'{project_id:064x}')
        result = self._project_result(project_id, raw)
        if include_milestones:
            calls = [
                ('eth_call', [{
                    'to': self.config['CORE_ADDRESS'],
                    'data': GET_MILESTONE + f'{project_id:064x}{index:064x}',
                }, self.block_tag])
                for index in range(result['milestoneCount'])
            ]
            result['milestones'] = [
                {'index': index, **decode_milestone(raw)}
                for index, raw in enumerate(self.rpc.batch(calls))
            ]
        return result

    def _project_result(self, project_id, raw):
        return {
            **decode_project(raw), 'projectId': project_id,
            'chainId': self.config['TARGET_CHAIN_ID'], 'readBlock': self.block_number,
        }

    def projects(self, project_ids):
        ids = list(project_ids)
        if any(not 1 <= project_id <= self.project_count for project_id in ids):
            raise ValueError('Invalid project ID')
        calls = [
            ('eth_call', [{
                'to': self.config['CORE_ADDRESS'],
                'data': GET_PROJECT + f'{project_id:064x}',
            }, self.block_tag])
            for project_id in ids
        ]
        return [
            self._project_result(project_id, raw)
            for project_id, raw in zip(ids, self.rpc.batch(calls))
        ]
