# Setup Instructions

[中文版](../zh/setup-instructions.md)

This document covers obtaining the source, configuration, local startup and cloud hosting with Nginx. Contract addresses, compilation settings and Remix deployment are recorded separately in [Smart Contract Deployment Details](smart-contract-deployment-details.md).

## 1. Source and runtime

Repository: <https://github.com/GeraltWu/blockchain-freelance-escrow>

```bash
git clone https://github.com/GeraltWu/blockchain-freelance-escrow.git
cd blockchain-freelance-escrow
```

The application requires Python, Node.js/npm and MetaMask. Backend dependencies are in `backend/requirements.txt`; frontend dependencies and locked versions are in `frontend/package.json` and `package-lock.json`. Select Sepolia in MetaMask and prepare test ETH for transaction fees.

Check `node -v` before installing the frontend. The project's Vite 8 dependency specifies Node.js 20.x from 20.19 onward, or 22.12 and later.

## 2. Backend configuration and startup

Copy `backend/.env.example` to `backend/.env` and set:

| Variable | Purpose |
|---|---|
| `RPC_URL` | Backend Sepolia RPC endpoint |
| `REGISTRY_ADDRESS`, `CORE_ADDRESS`, `MANAGER_ADDRESS` | Addresses in [contract deployment details](smart-contract-deployment-details.md) |
| `HISTORY_FROM_BLOCK` | `12320693` |
| `HISTORY_RPC_URL` | Optional historical-log RPC; leave empty for the default |
| `SQLITE_PATH` | `instance/escrow.db` |
| `AUTH_SECRET_KEY` | Random secret for wallet-login sessions |
| `AUTH_ORIGIN` | Locally, `http://localhost:61060` |
| `CORS_ORIGINS` | Locally, `http://localhost:61060,http://127.0.0.1:61060` |
| `COOKIE_SECURE` | `0` for local HTTP; `1` for public HTTPS |

Install dependencies into the chosen Python environment and start the backend:

```bash
cd backend
python -m pip install -r requirements.txt
python run.py
```

The API listens on `http://127.0.0.1:61061`.

## 3. Frontend configuration and startup

Copy `frontend/.env.example` to `frontend/.env`:

| Variable | Value |
|---|---|
| `VITE_API_BASE_URL` | `/api` |
| `VITE_REGISTRY_ADDRESS` | ProjectRegistry address |
| `VITE_CORE_ADDRESS` | EscrowCore address |
| `VITE_MANAGER_ADDRESS` | DisputeManager address |

Use the same contract set in frontend and backend. In another terminal, enter the repository's `frontend/` directory:

```bash
npm ci
npm run dev
```

Open `http://localhost:61060`. Vite forwards `/api` to the backend, while MetaMask handles users' on-chain operations. Automated test commands are in the [testing report](testing-report.md).

## 4. Cloud hosting

Public application: <https://escrow.wuziran.fun/>

The application runs on a self-managed cloud server. Nginx serves frontend assets and forwards `/api` to Flask/Gunicorn. Set the backend's public origin:

```dotenv
AUTH_ORIGIN=https://escrow.wuziran.fun
CORS_ORIGINS=https://escrow.wuziran.fun
COOKIE_SECURE=1
```

From `backend/` on the server, run:

```bash
gunicorn -c gunicorn.conf.py run:app
```

Keep `VITE_API_BASE_URL=/api` and build from `frontend/`:

```bash
npm ci
npm run build
```

Set the Nginx site root to `frontend/dist`, configure HTTPS and add:

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:61061;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Real-IP $remote_addr;
}

location / {
    try_files $uri $uri/ /index.html;
}
```

The API proxy preserves the `/api` prefix; other paths use frontend routing. Restart after backend configuration changes and rebuild after frontend environment changes. No separate indexer process is required.

### Startup checks

Run `python check_rpc.py` from `backend/` on the deployment host. Both endpoints should report chain ID 11155111. For an existing project, run `python check_rpc.py --project 1`, substituting its ID. Restart the backend after changing `RPC_URL` or `HISTORY_RPC_URL`. No frontend rebuild is required. Keep provider secrets out of frontend variables.

Open the home page, then load and refresh `/projects` directly. A 404 only on reload points to the Nginx `try_files` rule. For a 503 on project details, test RPC from the same host. If only Activity fails, check the historical provider's log range and starting block.

### Checking text saves after changing providers

By default `check_rpc.py` checks only chain ID and block height. Project reads can succeed while text saves fail. Saving also requires `eth_getTransactionReceipt`, `web3_sha3` and block-specific `eth_call` on the primary endpoint. Run this public hash check from `backend/` without sending a transaction.

```bash
python -c "from app.config import Config; from app.chain_reader import JsonRpc; print(JsonRpc(Config.RPC_URL).call('web3_sha3', ['0x616263']))"
```

The input is `abc`. Expect `0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45`. If the endpoint rejects the method, retain the exact text and transaction hash and retry saving once support is restored.

## 5. Database

SQLite is stored at `backend/instance/escrow.db`, with required tables created on startup. It contains project titles/descriptions, original work/evidence text, transaction history, synchronization progress and project summaries. Contracts manage funds, roles and business state.

Records link to projects through chain ID, Core address and project ID. The database and journal files are excluded from Git; first startup creates an empty database. Contract state and event history can be read through RPC, while project names, descriptions and originals must be saved in that environment or restored from a database backup. Original text is stored in plain text.

Preserve the database across application updates. When updating an older checkout that still tracks it, back up the database before pulling and restore the file afterwards.
