"""Run in the backend service environment to diagnose both RPC connections."""

import sys
from urllib.parse import urlsplit

from app.chain_reader import JsonRpc, safe_rpc_error
from app.config import Config


def main():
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
