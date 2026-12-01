# Frontend

React, Vite, Mantine, and ethers power the mobile-first interface. The routes are `/`, `/projects`, `/projects/:projectId`, `/projects/:projectId/milestones/:milestoneIndex/dispute`, and `/create`.

Run `npm run dev` for local development, `npm run lint` for code checks, and `npm run build` for a production bundle. The development server proxies `/api` to the Flask backend on port 61061. Set `VITE_API_BASE_URL` only when the API is hosted separately.

Project creation calls `ProjectRegistry.createProject` with an injected EIP-1193 wallet. Project details call `EscrowCore` for accept, cancel before funding, fund, milestone submission and revision, approval, dispute opening, expired refund, and withdrawal. The dispute page calls `DisputeManager` for evidence and rulings. Set `VITE_REGISTRY_ADDRESS`, `VITE_CORE_ADDRESS`, and `VITE_MANAGER_ADDRESS` in `.env`; transaction controls explain when configuration or the Sepolia wallet network is missing. Public project pages use the backend API, which reads current contract state directly from its Sepolia RPC; project names and private descriptions are stored in the backend database.

Milestone work statements, revision reasons, and evidence are hashed in the browser and sent to the contracts. The chain keeps only the hash. After six additional blocks, the app asks for a wallet login signature and saves the exact text if the transaction event and hash match. Stored text is available only to the project's client, freelancer, and arbitrator through authenticated API routes. Keep a copy until the page confirms the save; if the page closes early, use the original text and transaction hash in the recovery form without sending another contract transaction. The local hash verifier remains available for text shared outside the app.

The transaction clients import the deployed contract ABIs from `src/web3/abi/ProjectRegistry.json`, `src/web3/abi/EscrowCore.json`, and `src/web3/abi/DisputeManager.json`.
