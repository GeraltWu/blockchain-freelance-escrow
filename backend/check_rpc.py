"""Run in the backend service environment to diagnose both RPC connections."""

import argparse
import sys
import time
from urllib.parse import urlsplit
from urllib.request import getproxies, proxy_bypass

from app.chain_reader import ChainReader, JsonRpc, PROJECT_READ_SECONDS, safe_rpc_error
from app.config import Config


class TimedRpc(JsonRpc):
    def __init__(self, url):
        super().__init__(url, budget_seconds=PROJECT_READ_SECONDS)
        self.round_trips = 0

    def _post(self, payload, label):
        self.round_trips += 1
        started = time.monotonic()
        try:
            return super()._post(payload, label)
        finally:
            count = len(payload) if isinstance(payload, list) else 1
            print(f'  Round {self.round_trips}: {label}, calls={count}, '
                  f'elapsed={time.monotonic() - started:.2f}s', flush=True)


def profile_project(project_id):
    url = Config.RPC_URL
    started = time.monotonic()
    try:
        rpc = TimedRpc(url)
        print(f'Project #{project_id}: host={rpc.host}, read budget={PROJECT_READ_SECONDS}s', flush=True)
        proxy = getproxies().get(urlsplit(url).scheme)
        via_proxy = bool(proxy and not proxy_bypass(rpc.host))
        print('  Transport: ' + ('configured proxy' if via_proxy else 'direct connection'), flush=True)
        config = {name: getattr(Config, name) for name in (
            'RPC_URL', 'REGISTRY_ADDRESS', 'CORE_ADDRESS', 'TARGET_CHAIN_ID',
        )}
        project = ChainReader(config, rpc=rpc).project(project_id, include_milestones=True)
        if project is None:
            print('  Project does not exist on this deployment.', flush=True)
            return 1
        print(f"  OK readBlock={project['readBlock']}, milestones={len(project['milestones'])}, "
              f'total={time.monotonic() - started:.2f}s', flush=True)
        return 0
    except (RuntimeError, ValueError) as error:
        print(f'  FAILED {type(error).__name__}: {safe_rpc_error(error, url)}; '
              f'total={time.monotonic() - started:.2f}s', flush=True)
        return 1


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project', type=int, help='Profile a project read without writing to the database')
    args = parser.parse_args(argv)
    if args.project is not None:
        if args.project < 1:
            parser.error('--project must be a positive project ID')
        return profile_project(args.project)
    failed = False
    for name in ('RPC_URL', 'HISTORY_RPC_URL'):
        url = getattr(Config, name)
        try:
            host = urlsplit(url or '').hostname or '(not configured)'
        except ValueError:
            host = '(invalid URL)'
        print(f'{name}: host={host}', flush=True)
        try:
            rpc = JsonRpc(url)
            chain_id = int(rpc.call('eth_chainId', []), 16)
            if chain_id != Config.TARGET_CHAIN_ID:
                raise ValueError(f'Wrong chain: {chain_id}, expected {Config.TARGET_CHAIN_ID}')
            block = int(rpc.call('eth_blockNumber', []), 16)
            print(f'  OK chainId={chain_id} block={block}', flush=True)
        except (RuntimeError, ValueError) as error:
            message = safe_rpc_error(error, url)
            print(f'  FAILED {type(error).__name__}: {message}', flush=True)
            failed = True
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
