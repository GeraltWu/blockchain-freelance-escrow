# 智能合约部署明细

[English](../en/smart-contract-deployment-details.md) · Smart Contract Deployment Details

本项目通过 Remix IDE 编译智能合约，使用 MetaMask 连接 Ethereum Sepolia 完成部署。本文记录当前合约的编译设置、地址、构造参数、初始化关系和 ABI；应用启动与 Nginx 配置见[项目配置与启动说明](setup-instructions.md)。

## 1. 部署环境与编译设置

| 项目 | 设置 |
|---|---|
| 部署工具 | Remix IDE |
| 钱包连接 | Remix 的 Injected Provider，连接 MetaMask |
| 网络 | Ethereum Sepolia |
| Chain ID | `11155111` |
| 编译器 | Solidity `0.8.34` |
| 优化器 | 关闭 |
| EVM 目标 | Osaka |
| 合约源码 | [`contracts/`](../../../contracts/) 中的三个 Solidity 文件 |

三个合约采用相同编译设置。这里记录的是 Sepolia 部署配置；本地自动化测试使用的优化设置和 EVM 目标见[测试报告](testing-report.md)。

## 2. 已部署合约

| 合约 | Sepolia 地址 | 职责 |
|---|---|---|
| ProjectRegistry | [`0x796287a06265069D0a74E4118415E76167d7eA4E`](https://sepolia.etherscan.io/address/0x796287a06265069D0a74E4118415E76167d7eA4E) | 项目编号与创建入口 |
| EscrowCore | [`0x34eCd905d84099b32673Fa136cEB33316B11ab7e`](https://sepolia.etherscan.io/address/0x34eCd905d84099b32673Fa136cEB33316B11ab7e) | 项目、里程碑、资金托管与提现 |
| DisputeManager | [`0x1969683B77BAe806692ca3633e4f66Cb43acd3ED`](https://sepolia.etherscan.io/address/0x1969683B77BAe806692ca3633e4f66Cb43acd3ED) | 证据、仲裁与超时处理 |

ProjectRegistry 部署区块为 **12320693**，后端将其作为历史事件扫描起点。当前项目状态通过 RPC 直接读取，不需要扫描历史区块。

## 3. 部署顺序与初始化

部署与初始化采用以下顺序：

| 顺序 | 操作 | 参数 |
|---|---|---|
| 1 | 部署 `ProjectRegistry` | 无构造参数 |
| 2 | 部署 `DisputeManager` | 无构造参数 |
| 3 | 部署 `EscrowCore` | `registryAddress` 为上述 Registry 地址，`managerAddress` 为上述 Manager 地址 |
| 4 | 调用 `ProjectRegistry.initialize(coreAddress)` | 上述 Core 地址 |
| 5 | 调用 `DisputeManager.initialize(coreAddress)` | 上述 Core 地址 |

Registry 和 Manager 的初始化由各自部署账户执行，且只允许一次。初始化检查 Core 中保存的对应合约地址，使三个合约建立一致的调用关系：

```text
ProjectRegistry.core()    → EscrowCore
DisputeManager.core()     → EscrowCore
EscrowCore.registry()     → ProjectRegistry
EscrowCore.manager()      → DisputeManager
```

因此用户从 Registry 创建项目，由 Core 管理资金，争议交给 Manager，再由 Manager 回调 Core 结算。

## 4. ABI 与应用连接

部署使用的合约产物位于 [`contracts/artifacts/`](../../../contracts/artifacts/)，前端 ABI 位于 [`frontend/src/web3/abi/`](../../../frontend/src/web3/abi/)，分别对应三个合约。

后端通过 `REGISTRY_ADDRESS`、`CORE_ADDRESS`、`MANAGER_ADDRESS` 连接这套部署，前端使用对应的 `VITE_` 地址。`HISTORY_FROM_BLOCK=12320693` 用于历史事件读取；完整环境变量说明见[启动说明](setup-instructions.md)。

中英文文档共用[合约部署清单 JSON](../smart-contract-deployment.json)。
