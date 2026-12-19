# Smart Contract Deployment Details

[中文版](../zh/smart-contract-deployment-details.md)

The contracts are compiled in Remix IDE and deployed to Ethereum Sepolia through MetaMask. This document records compilation settings, addresses, constructor parameters, initialization and ABIs. Application startup and Nginx configuration are in [Setup Instructions](setup-instructions.md).

## 1. Deployment environment and compilation

| Item | Setting |
|---|---|
| Deployment tool | Remix IDE |
| Wallet connection | Remix Injected Provider connected to MetaMask |
| Network | Ethereum Sepolia |
| Chain ID | `11155111` |
| Compiler | Solidity `0.8.34` |
| Optimizer | Disabled |
| EVM target | Osaka |
| Source | Three Solidity files in [`contracts/`](../../../contracts/) |

All three contracts use the same settings. These are Sepolia deployment settings; local automated-test optimization and EVM settings are described in the [testing report](testing-report.md).

## 2. Deployed contracts

| Contract | Sepolia address | Responsibility |
|---|---|---|
| ProjectRegistry | [`0x796287a06265069D0a74E4118415E76167d7eA4E`](https://sepolia.etherscan.io/address/0x796287a06265069D0a74E4118415E76167d7eA4E) | Project IDs and creation entry point |
| EscrowCore | [`0x34eCd905d84099b32673Fa136cEB33316B11ab7e`](https://sepolia.etherscan.io/address/0x34eCd905d84099b32673Fa136cEB33316B11ab7e) | Projects, milestones, escrow and withdrawals |
| DisputeManager | [`0x1969683B77BAe806692ca3633e4f66Cb43acd3ED`](https://sepolia.etherscan.io/address/0x1969683B77BAe806692ca3633e4f66Cb43acd3ED) | Evidence, arbitration and timeout handling |

ProjectRegistry was deployed at block **12320693**, which is the backend's history starting block. Current project state is read directly through RPC without scanning historical blocks.

## 3. Deployment order and initialization

Deployment and initialization follow this sequence:

| Order | Operation | Arguments |
|---|---|---|
| 1 | Deploy `ProjectRegistry` | No constructor arguments |
| 2 | Deploy `DisputeManager` | No constructor arguments |
| 3 | Deploy `EscrowCore` | `registryAddress` and `managerAddress` are the Registry and Manager addresses above |
| 4 | Call `ProjectRegistry.initialize(coreAddress)` | The Core address above |
| 5 | Call `DisputeManager.initialize(coreAddress)` | The Core address above |

Registry and Manager initialization can each be performed once by their deployer. Each checks the corresponding address held by Core, establishing consistent links:

```text
ProjectRegistry.core()    → EscrowCore
DisputeManager.core()     → EscrowCore
EscrowCore.registry()     → ProjectRegistry
EscrowCore.manager()      → DisputeManager
```

Users create projects through Registry, Core manages escrow, and Manager handles disputes and calls Core back for settlement.

## 4. ABIs and application integration

Deployment artifacts are in [`contracts/artifacts/`](../../../contracts/artifacts/). Frontend ABIs are in [`frontend/src/web3/abi/`](../../../frontend/src/web3/abi/), with one ABI for each contract.

The backend connects through `REGISTRY_ADDRESS`, `CORE_ADDRESS` and `MANAGER_ADDRESS`; the frontend uses matching `VITE_` address variables. `HISTORY_FROM_BLOCK=12320693` configures event history. Full environment-variable instructions are in [Setup Instructions](setup-instructions.md).

Both language versions share the [contract deployment JSON](../smart-contract-deployment.json).
