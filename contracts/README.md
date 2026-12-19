# Smart contracts

The contract set is `ProjectRegistry.sol`, `EscrowCore.sol`, and `DisputeManager.sol`. The function table and state model are in [`../docs/design/`](../docs/design/README.md).

The course [Smart Contract Deployment Details](../docs/group-project/en/smart-contract-deployment-details.md) record the current Remix/Sepolia deployment. Application configuration and cloud hosting are covered separately in [Setup Instructions](../docs/group-project/en/setup-instructions.md).

All three files use `pragma solidity ^0.8.20`, so Remix compiler 0.8.34 can compile them. Use the same compiler version and optimization settings for all three deployments, and record those settings with the deployment addresses.

## Deployment order

1. Deploy `ProjectRegistry` and `DisputeManager` from the same deployment account.
2. Deploy `EscrowCore(registryAddress, managerAddress)`.
3. From the deployment account, call `ProjectRegistry.initialize(coreAddress)` and `DisputeManager.initialize(coreAddress)` once each.
4. Record the chain ID, three addresses, ABI versions, deployment block, and transaction hashes in one deployment manifest. Configure the frontend with the three addresses and the Flask API with the same addresses, the Registry deployment block (`HISTORY_FROM_BLOCK`), and a Sepolia RPC URL.

The timeout-settlement contract set is deployed on Sepolia; its addresses are kept in ignored local `.env` files. Its Registry was deployed at block `12320693`. Projects on the earlier contract set remain there and keep the old rules. Do not put private keys in this repository.

The checked-in `contracts/artifacts/` files contain the timeout version's ABIs. All three were compiled with Solidity `0.8.34`, optimizer disabled, and EVM target Osaka. The frontend ABIs contain the same fragments, including the timeout call and event.

On the new contracts, either party can call `resolveTimedOutDispute(caseId)` seven days after the three-day evidence period if no ruling has been executed. The arbitrator may still rule until a timeout transaction succeeds; the first successful settlement wins. The disputed milestone is split equally into withdrawable credits; if its wei amount is odd, the extra wei goes to the client. The case becomes `TIMED_OUT`, the milestone becomes `SPLIT`, and neither route can settle it again. Copy the newly compiled ABIs after deployment and update all three addresses plus `HISTORY_FROM_BLOCK` in the app configuration.

## Automated tests

From `contracts/`, run `npm install` once, then `npm test`. The test command compiles the three current `.sol` files with Solidity 0.8.34, starts an in-memory Ganache chain, deploys all three contracts, and simulates client, freelancer, arbitrator, and unauthorized wallets. It needs no Sepolia RPC or test ETH. The output includes a measured Gas table for the 14 business transaction types. See [Gas analysis](../docs/group-project/gas-analysis.md) for how to use it in the report.
