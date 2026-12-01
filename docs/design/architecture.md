# 自由职业里程碑托管平台架构设计

## 版本与范围

本文是当前应用的实现规格。合约由 `ProjectRegistry.sol`、`EscrowCore.sol` 和 `DisputeManager.sol` 组成，并已部署到 Sepolia。API 按请求直接从 RPC 读取项目与阶段状态；数据库只保存项目标题、私有说明和经交易事件哈希核对的正文，不运行索引器。课程要求书见 [项目目录](../group-project/README.md)。

业务主线为客户创建与注资、自由职业者提交、客户审批、争议和退款。支持接受项目、一次修订、链上举证哈希、提现和钱包签名登录。三个合约各有实际职责；项目统一由一个 `EscrowCore` 托管，使用整数项目 ID。界面使用 React、Mantine、ethers，以手机端为主要运行环境；后端使用 Flask，生产数据库计划采用 PostgreSQL，本地使用 SQLite。前后端使用同一组 API，项目列表默认分页 10 条并返回精简摘要，进入详情页时再取完整数据；页面按路由加载代码。项目总数很小时，列表每次按 `nextProjectId` 枚举项目并在同一区块调用 Core；项目增长后再考虑缓存或索引。具体窄屏、钱包和触控验收见 [界面规格](ui-design.md#移动端优先约束)。

## 组件与信任边界

```mermaid
flowchart LR
  W[三类用户与 MetaMask] --> F[React 前端]
  F -->|SIWE 登录 元数据 证据 查询| A[Flask API]
  F -->|签名交易| R[ProjectRegistry]
  F -->|签名交易| E[EscrowCore]
  F -->|签名交易| D[DisputeManager]
  R -->|创建项目| E
  E -->|开案| D
  D -->|执行裁决| E
  A -->|按请求读取项目数| R
  A -->|按请求读取项目与阶段| E
  A -->|核对回执与正文哈希| D
  P[(PostgreSQL 或本地 SQLite)]
  A --> P
  A --> F
```

- `ProjectRegistry` 分配 `projectId`，校验创建参数并调用 Core 登记项目；只保存 Core 地址和项目计数。它不保管 ETH。
- `EscrowCore` 保存参与方、阶段、ETH、可提现余额及资金状态。只有 Registry 可在 Core 创建项目；只有对应 DisputeManager 可回写裁决。
- `DisputeManager` 保存案件、证据哈希、期限和裁决。只有 Core 可开案；只有项目指定仲裁者可裁决。
- 前端私钥始终留在钱包。后端验证登录签名，保存链下文字并直接核对链上交易回执，不能宣称浏览器传来的交易哈希已成功。钱包登录采用带 nonce、域名、链 ID 和时间字段的 [ERC-4361](https://eips.ethereum.org/EIPS/eip-4361) 格式消息；后端通过 RPC 的 Ethereum 哈希与 `ecrecover` 验证 EOA，使用短时签名 cookie 会话。

部署顺序固定为 Registry、DisputeManager、EscrowCore，最后由部署地址对前两个合约各执行一次 `initialize(coreAddress)`。两次初始化只能成功一次，且 Core 构造参数中登记的 Registry、Manager 必须与它们相符。初始化和部署不是课程业务交易类型。测试环境记录三个地址、chain ID、源码版本与 ABI；前端和后端使用一致的合约地址。直接读取当前状态不需要部署区块号。

## 产品规则

项目有 Client、Freelancer、Arbitrator 三个地址，互不相同。同一钱包在不同项目可有不同角色。创建时写入所有阶段描述、金额、项目截止时间和仲裁者地址；描述上链后不可改。标题与较长说明只在数据库展示，不作为资金条件。创建后 Freelancer 接受，Client 才能全额注资。所有阶段金额大于零，总金额等于各阶段之和，阶段数限制为 1 到 10。

阶段提交可以被 Client 批准、要求修订或争议。每个阶段最多请求一次修订。若 Freelancer 不重交，Client 或 Freelancer 可发起争议；不自动判退。提交后七天没有审批，Freelancer 可发起争议。案件双方各提交至少一条证据后可提前裁决，否则须等待三天举证期结束。项目截止后，Client 只能直接退款从未提交且仍为 `PENDING` 的阶段。仲裁者裁决把争议阶段金额记入 Freelancer 或 Client 的可提现余额；提现是单独交易。仲裁者离线时资金可能停留在争议状态，这是现阶段的实际限制，创建项目时须展示风险，不暗设单方可提走资金的后门。

证据限定为每方每案件最多三条、每条最多 1000 个字符的文字陈述。原文存数据库，链上只存其 `keccak256(UTF-8 原文字节)`；数据库中的哈希必须与链上事件匹配。课程演示不上传文件，也不引入对象存储或 IPFS。证据原文仅项目三方可读。公开链上的地址、时间和哈希无法删除，上传前须提示用户避免输入敏感信息。

## 交易与数据读取

1. 钱包发送合约交易并得到 `txHash`；前端显示“已广播”，不立即改变最终状态。
2. 等待回执。若 `status=0`，显示链上失败；若成功，项目详情立即读取该交易区块的 Core 状态。API 列表和详情每次读取一个 RPC 区块高度，再在该高度读取 Registry 与 Core，避免同次响应混用不同区块。
3. 项目名和私有说明按 `(chainId, coreAddress, projectId)` 存数据库。新建交易成功后，Client 通过钱包签名会话保存；读取权限通过 Core `getProject` 返回的三方地址判断，不能由前端自行声明角色。
4. 成果、修订原因和证据的原文在交易后等待 6 个后续区块，再由 API 核对发送者、成功回执、事件和正文哈希后保存。列表不扫描历史日志，也不维护链上状态快照；手动刷新重新读取 RPC，RPC 不可用时明确报错。

部署时只需前端、Flask API、持久数据库和 Sepolia RPC；不需要常驻索引进程。生产可使用 PostgreSQL，本地开发使用 SQLite。链上资金状态由 RPC 当前读提供，链下标题、说明和正文由数据库提供。项目数增大时，按角色筛选需要读取所有项目，届时再增加短期缓存或专门索引服务。

## 开发与验收顺序

| 顺序 | 交付物 | 完成条件 |
|---|---|---|
| 1 | [数据模型](data-model.md)和 [合约接口](api-spec.md) | 团队确认状态表、签名和测试样例；冻结合约规则 |
| 2 | 三份合约和自动化测试 | 13 类业务写入交易、三合约调用、资金守恒与权限测试通过 |
| 3 | 后端登录、链上直读、元数据和证据 | API 契约测试、钱包权限和交易回执核对通过 |
| 4 | [界面](ui-design.md) | 三角色任务、移动端、钱包拒签和 RPC 错误流程可用 |
| 5 | 云部署与报告 | 公网演示、部署地址、Gas 表、实际用户测试和贡献记录齐全 |

在 `main` 下按合约、API、UI 分功能分支提交 PR。报告中的问题严重度、成本节约和用户满意度必须来自实际收集的证据，不把设计假设写成已验证结果。安全实现可参考 [Solidity 的 Checks Effects Interactions 指南](https://docs.soliditylang.org/en/v0.8.29/security-considerations.html)和 [OpenZeppelin ReentrancyGuard](https://docs.openzeppelin.com/contracts/5.x/api/utils)。
