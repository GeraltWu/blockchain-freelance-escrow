# Smart contracts

The contract set is `ProjectRegistry.sol`, `EscrowCore.sol`, and `DisputeManager.sol`. The function table and state model are in [`../docs/design/`](../docs/design/README.md).

All three files use `pragma solidity ^0.8.20`, so Remix compiler 0.8.34 can compile them. Use the same compiler version and optimization settings for all three deployments, and record those settings with the deployment addresses.

## Deployment order

1. Deploy `ProjectRegistry` and `DisputeManager` from the same deployment account.
2. Deploy `EscrowCore(registryAddress, managerAddress)`.
3. From the deployment account, call `ProjectRegistry.initialize(coreAddress)` and `DisputeManager.initialize(coreAddress)` once each.
4. Record the chain ID, three addresses, ABI versions, deployment block, and transaction hashes in one deployment manifest. Configure the frontend with the registry and core addresses, and the backend indexer with all three addresses, deployment block, and Sepolia RPC URL.

These contracts have not been deployed. No private key belongs in this repository.
