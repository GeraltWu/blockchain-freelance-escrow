"""Short-lived wallet sessions verified with the chain's ecrecover precompile."""

import re
import secrets
import time
from datetime import datetime, timezone
from urllib.parse import urlsplit

from flask import Blueprint, current_app, jsonify, request, session

from .chain_reader import JsonRpc
from .utils.validators import is_valid_address


bp = Blueprint('auth', __name__)
CHALLENGE_SECONDS = 300
SESSION_SECONDS = 3600
RECOVER_ADDRESS = '0x0000000000000000000000000000000000000001'
SECP256K1_N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141


def wallet_address():
    if not current_app.secret_key:
        return None
    address = session.get('wallet_address')
    signed_at = session.get('wallet_signed_at', 0)
    if not address or time.time() - signed_at > SESSION_SECONDS:
        session.pop('wallet_address', None)
        session.pop('wallet_signed_at', None)
        return None
    return address


def recover_signer(message, signature, rpc=None):
    if not isinstance(signature, str) or not re.fullmatch(r'0x[0-9a-fA-F]{130}', signature):
        raise ValueError('Invalid wallet signature')
    raw = bytes.fromhex(signature[2:])
    r = int.from_bytes(raw[:32], 'big')
    s = int.from_bytes(raw[32:64], 'big')
    v = raw[64]
    if v in (0, 1):
        v += 27
    if v not in (27, 28) or not (0 < r < SECP256K1_N) or not (0 < s <= SECP256K1_N // 2):
        raise ValueError('Invalid wallet signature')

    rpc = rpc or JsonRpc(current_app.config['RPC_URL'])
    message_bytes = message.encode('utf-8')
    payload = b'\x19Ethereum Signed Message:\n' + str(len(message_bytes)).encode('ascii') + message_bytes
    digest = rpc.call('web3_sha3', ['0x' + payload.hex()])
    if not re.fullmatch(r'0x[0-9a-fA-F]{64}', digest):
        raise RuntimeError('RPC returned an invalid signature digest')
    call_data = digest + f'{v:064x}{r:064x}{s:064x}'
    result = rpc.call('eth_call', [{'to': RECOVER_ADDRESS, 'data': call_data}, 'latest'])
    if not re.fullmatch(r'0x[0-9a-fA-F]{64}', result):
        raise ValueError('Wallet signature could not be recovered')
    return '0x' + result[-40:].lower()


@bp.get('/auth/challenge')
def challenge():
    if not current_app.secret_key or not current_app.config.get('RPC_URL'):
        return jsonify({'error': {'message': 'Wallet login is not configured'}}), 503
    origin = current_app.config.get('AUTH_ORIGIN', '').rstrip('/')
    parsed_origin = urlsplit(origin)
    if (
        parsed_origin.scheme not in ('http', 'https') or not parsed_origin.netloc or
        parsed_origin.path or parsed_origin.query or parsed_origin.fragment or
        parsed_origin.username or parsed_origin.password
    ):
        return jsonify({'error': {'message': 'AUTH_ORIGIN must be a frontend origin'}}), 503
    address = request.args.get('address', '')
    if not is_valid_address(address):
        return jsonify({'error': {'message': 'Invalid wallet address'}}), 400
    now = datetime.now(timezone.utc)
    expires = int(now.timestamp()) + CHALLENGE_SECONDS
    issued_at = now.isoformat(timespec='seconds').replace('+00:00', 'Z')
    expires_at = datetime.fromtimestamp(expires, timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')
    message = (
        f'{parsed_origin.netloc} wants you to sign in with your Ethereum account:\n'
        f'{address.lower()}\n\n'
        f'Sign in to read private project content and edit project details.\n\n'
        f'URI: {origin}\n'
        f'Version: 1\n'
        f'Chain ID: {current_app.config["TARGET_CHAIN_ID"]}\n'
        f'Nonce: {secrets.token_hex(16)}\n'
        f'Issued At: {issued_at}\n'
        f'Expiration Time: {expires_at}'
    )
    session['challenge_message'] = message
    session['challenge_address'] = address.lower()
    session['challenge_expires'] = expires
    return jsonify({'message': message, 'expires': expires})


@bp.post('/auth/verify')
def verify():
    message = session.pop('challenge_message', None)
    address = session.pop('challenge_address', None)
    expires = session.pop('challenge_expires', 0)
    if not message or not address or time.time() > expires:
        return jsonify({'error': {'message': 'Sign-in challenge expired; request a new one'}}), 400
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({'error': {'message': 'Expected a JSON object'}}), 400
    try:
        recovered = recover_signer(message, body.get('signature'))
    except ValueError as error:
        return jsonify({'error': {'message': str(error)}}), 401
    except RuntimeError:
        return jsonify({'error': {'message': 'Signature verification RPC is unavailable'}}), 503
    if recovered != address:
        return jsonify({'error': {'message': 'Signature does not match the connected wallet'}}), 401
    session['wallet_address'] = address
    session['wallet_signed_at'] = time.time()
    return jsonify({'address': address})


@bp.get('/auth/me')
def me():
    return jsonify({'address': wallet_address()})


@bp.post('/auth/logout')
def logout():
    session.clear()
    return jsonify({'address': None})
