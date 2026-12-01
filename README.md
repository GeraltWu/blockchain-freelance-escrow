# Freelance Escrow

A mobile-first milestone escrow application for Ethereum Sepolia. The repository contains three Solidity contracts, a Flask API, and a React interface.

The interface supports a public project overview, project list and details, wallet connection, and project actions: create, accept, cancel before funding, fund, submit or resubmit a milestone, request one revision, approve a milestone, raise a dispute, refund an expired pending milestone, and withdraw credited ETH. The dispute page supports evidence hashes and arbitrator rulings. The API reads current project state directly from Sepolia RPC; the database stores project names, private descriptions, and verified original text. The three contracts are deployed on Sepolia; local contract addresses and RPC settings live in ignored `.env` files.

## Local development

Backend dependencies are listed in `backend/requirements.txt`. From `backend/`, start the API with `python run.py`; it listens on `http://127.0.0.1:61061`. The default SQLite path is `backend/instance/escrow.db`, which is ignored by Git.

Frontend dependencies are listed in `frontend/package.json`. From `frontend/`, run `npm run dev` and open `http://localhost:61060/`. Vite proxies `/api` to the Flask server. Run `npm run lint` and `npm run build` to check the interface.

The wallet sign-in prompt uses `AUTH_ORIGIN` from `backend/.env` (default: `http://localhost:61060`). Set it to the actual frontend origin when using a different host or port. For an HTTPS deployment, set `COOKIE_SECURE=1`.

Only the API process is needed; there is no indexer service or deployment block setting. The API reads `nextProjectId` from ProjectRegistry and project state from EscrowCore at one Sepolia block per request. A newly mined transaction is visible when the RPC reports that block. Project names and descriptions are stored separately after wallet sign-in; private text is stored only after six later blocks and receipt/hash verification.

Put the three contract addresses, an HTTP(S) Sepolia RPC URL, and a random `AUTH_SECRET_KEY` in `backend/.env`. Set `VITE_REGISTRY_ADDRESS`, `VITE_CORE_ADDRESS`, and `VITE_MANAGER_ADDRESS` in `frontend/.env` and restart Vite. The backend uses its RPC URL for public project pages and wallet role checks; do not expose a private RPC key in frontend configuration. Work statements, revision reasons, and evidence are hashed exactly as entered. After six additional blocks, the author can save original text through a wallet-signed session; the API checks the successful transaction event and matching hash before storing it. Only the three project participants can read stored text. Keep a copy until the UI confirms saving succeeded; the original text and transaction hash can be used to retry without sending another transaction. Off-chain records are keyed by chain ID, Core address, and project ID. Existing titles and descriptions in the old local project table are copied to `project_metadata` on API startup. See [contracts](contracts/README.md) and the [design documents](docs/design/README.md).
