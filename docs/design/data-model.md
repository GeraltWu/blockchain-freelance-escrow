# 自由职业里程碑托管平台数据模型

本文件定义链上状态、资金不变量、事件镜像和链下文字。项目统一使用整数 `projectId`。

## 链上结构

`ProjectRegistry` 的 `nextProjectId` 从 1 开始，保存 `coreAddress`，创建时调用 `EscrowCore.registerProject`。`EscrowCore` 使用 `mapping(uint256 => Project)` 和 `mapping(uint256 => Milestone[])`。`DisputeManager` 的 `nextCaseId` 从 1 开始，保存 `mapping(uint256 => Case)` 和每案每人证据计数。链 ID 与合约地址一起构成外部系统的部署标识。

| 结构 | 字段 | 说明 |
|---|---|---|
| `Project` | `client`, `freelancer`, `arbitrator`, `deadline`, `totalWei`, `unresolvedWei`, `status`, `milestoneCount` | 地址创建后不可更改；金额单位 wei |
| `Milestone` | `description`, `amountWei`, `status`, `workHash`, `revisionReasonHash`, `revisionCount`, `lastSubmittedAt`, `resolvedAt` | 1 到 10 个；描述长度 1 到 200 UTF-8 字节；最多修订一次 |
| `Case` | `projectId`, `milestoneIndex`, `openedBy`, `openedAt`, `evidenceDeadline`, `status`, `payFreelancer` | 举证期固定 3 天；裁决不可修改 |
| `Credit` | `credits[projectId][recipient]` | 已结算但尚未提现的 ETH，只有 Client/Freelancer 有余额 |

建议直接按以下类型声明；实现可调整内部存储布局节省 Gas，但外部 getter 的字段和含义必须保持一致：

```solidity
enum ProjectStatus { CREATED, ACCEPTED, FUNDED, COMPLETED, CANCELLED }
enum MilestoneStatus { PENDING, SUBMITTED, REVISION_REQUESTED, DISPUTED, RELEASED, REFUNDED, SPLIT }
enum CaseStatus { OPEN, RESOLVED, TIMED_OUT }

struct Project {
    address client;
    address freelancer;
    address arbitrator;
    uint64 deadline;
    uint8 milestoneCount;
    ProjectStatus status;
    uint256 totalWei;
    uint256 unresolvedWei;
}

struct Milestone {
    string description;
    uint256 amountWei;
    MilestoneStatus status;
    bytes32 workHash;
    bytes32 revisionReasonHash;
    uint8 revisionCount;
    uint64 lastSubmittedAt;
    uint64 resolvedAt;
}

struct Case {
    uint256 projectId;
    uint8 milestoneIndex;
    address openedBy;
    uint64 openedAt;
    uint64 evidenceDeadline;
    CaseStatus status;
    bool payFreelancer; // 只在 RESOLVED 时有意义
}
```

Core 保存 `projects[projectId]`、`milestones[projectId][index]`、`credits[projectId][address]`、`caseForMilestone[projectId][index]`。Manager 保存 `cases[caseId]`、`evidenceHashes[caseId][address]`。`caseForMilestone` 初值 0；开案后写入返回的非零 ID，防止重复开案。Registry 的 ID 与 Core 的项目登记必须在同一交易内完成。

项目状态：`CREATED`、`ACCEPTED`、`FUNDED`、`COMPLETED`、`CANCELLED`。`CANCELLED` 只适用于未注资项目；所有阶段进入 `RELEASED`、`REFUNDED` 或 `SPLIT` 后项目成为 `COMPLETED`，即使还有待提现余额。阶段状态：`PENDING`、`SUBMITTED`、`REVISION_REQUESTED`、`DISPUTED`、`RELEASED`、`REFUNDED`、`SPLIT`。案件状态：`OPEN`、`RESOLVED`、`TIMED_OUT`。

## 允许的状态转移

| 当前状态 | 操作与调用者 | 条件 | 新状态及资金影响 |
|---|---|---|---|
| Project CREATED | `acceptProject` Freelancer | 未取消 | ACCEPTED；资金不变 |
| Project CREATED/ACCEPTED | `cancelUnfundedProject` Client | 尚未注资 | CANCELLED；资金不变 |
| Project ACCEPTED | `fundEscrow` Client | 当前时间不晚于项目截止；转入金额等于 `totalWei` | FUNDED；`unresolvedWei = totalWei` |
| Milestone PENDING | `submitMilestone` Freelancer | Project FUNDED；当前时间不晚于项目截止 | SUBMITTED；写入 `workHash` 和 `lastSubmittedAt` |
| Milestone SUBMITTED | `requestRevision` Client | `revisionCount == 0` | REVISION_REQUESTED；次数变为 1，记录原因哈希 |
| Milestone REVISION_REQUESTED | `resubmitMilestone` Freelancer | Project FUNDED | SUBMITTED；替换成果哈希与提交时间 |
| Milestone SUBMITTED | `approveMilestone` Client | Project FUNDED | RELEASED；`unresolvedWei -= amountWei`，给 Freelancer 同额 credit |
| Milestone SUBMITTED/REVISION_REQUESTED | `raiseDispute` Client | Project FUNDED | DISPUTED；Manager 开案，资金仍未结算 |
| Milestone SUBMITTED | `raiseDispute` Freelancer | 最后提交至少 7 天仍未处理 | DISPUTED；Manager 开案 |
| Milestone REVISION_REQUESTED | `raiseDispute` Freelancer | 不认可修订要求，可立即发起 | DISPUTED；Manager 开案 |
| Case OPEN | `submitEvidence` Client/Freelancer | 举证截止之前；本人该案少于三条 | OPEN；只增加证据哈希记录 |
| Case OPEN / Milestone DISPUTED | `resolveDispute` Arbitrator | 双方各至少提交一条证据，或举证截止后 | RESOLVED；阶段 RELEASED 或 REFUNDED；`unresolvedWei` 减额，给胜方同额 credit |
| Case OPEN / Milestone DISPUTED | `resolveTimedOutDispute` Client/Freelancer | 当前时间不早于举证截止后七天；仲裁人仍未裁决 | TIMED_OUT；阶段 SPLIT；金额对半转入双方 credit，奇数 wei 的余数给 Client |
| Milestone PENDING | `refundExpiredMilestone` Client | Project FUNDED；当前时间大于项目截止 | REFUNDED；`unresolvedWei` 减额，给 Client 同额 credit |
| 任意已结算阶段 | `withdraw(projectId)` 收款人 | 本人 credit 大于 0 | 清零本人该项目 credit 并转出；阶段状态不变 |

所有外部写入在权限、项目存在、状态和时间校验失败时回滚。`approveMilestone` 不直接付款。`withdraw` 先将 credit 清零，再进行 ETH 转账，并使用重入保护。每次阶段结算后检查是否全部为终态，若是则将项目设为 COMPLETED。对同一阶段重复结算必须失败；一个阶段最多开一个未解决案件，不支持上诉。

`EscrowCore` 为所有项目持有一个 ETH 余额。记账不变量为 `accountedWei = Σ 所有项目 unresolvedWei + Σ 所有项目与收款人 credit`；注资增加 `accountedWei`，提现减少，结算仅在 unresolved 与 credit 之间转移。`address(core).balance >= accountedWei`，可能有无法阻止的意外转入 ETH，但意外余额不属于任何项目，也不能由业务函数提取。测试应在每类操作后验证该不变量。

## 文字与哈希

阶段描述直接存链上。项目标题、项目较长说明、成果说明、修订原因和争议证据正文存数据库；链上写入后三类文字的哈希。统一编码规则为：前端把输入原文转换为 UTF-8 字节并计算 `keccak256`，不做 trim、换行替换或 Unicode 正规化；后端在对应交易成功后对原文重算哈希，并与链上事件核对，再保存不可修改的正文记录。界面限制标题 120 字符、项目说明 2000 字符、成果说明 1000 字符、修订原因 1000 字符、单条证据 1000 字符。

## 链下数据库表

| 表 | 最小字段 | 唯一性或索引 |
|---|---|---|
| `project_metadata` | `chain_id`, `core_address`, `project_id`, `title`, `description` | `(chain_id, core_address, project_id)` 主键；只保存链下展示字段 |
| `content_records` | `id`, `chain_id`, `core_address`, `project_id`, `case_id`, `milestone_index`, `kind`, `author_address`, `body`, `content_hash`, `tx_hash`, `block_number`, `log_index`, `created_at` | `(chain_id, tx_hash, log_index)` 唯一；按部署和项目索引 |
| `activity_events` | `id`, `chain_id`, `core_address`, `project_id`, `block_number`, `tx_hash`, `log_index`, `payload` | `(chain_id, core_address, tx_hash, log_index)` 唯一；按部署、项目和自增 ID 翻页 |
| `activity_cursor` | `chain_id`, `core_address`, `block_number`, `checked_at` | `(chain_id, core_address)` 主键；记录已扫描到的区块 |
| `project_snapshot` | `chain_id`, `core_address`, `read_block`, `checked_at`, `projects` | `(chain_id, core_address)` 主键；公开列表与图表共用的 10 秒快照 |

项目与阶段的权威状态仍在链上；公开项目摘要会短时存入 `project_snapshot`，详情和权限校验始终从 Registry、Core 当前读取。金额以 wei 十进制字符串返回，避免 JavaScript 浮点精度问题。`activity_events` 保存解码后的公开事件，首次从部署区块回填，以后按需增量补齐并重扫最近 12 个区块；事件和游标在同一数据库事务提交。链下记录通过 `(chain_id, core_address, project_id)` 对应链上项目，避免同一链重新部署后编号重复；读取或写入私有数据时，从 Core 取得 Client、Freelancer、Arbitrator 地址，再与钱包签名会话的地址比较。只有 Client 能修改标题和说明，三方可读私有说明与正文；正文作者还需通过交易发送者、事件和哈希校验。旧 `projects` 表中的标题和说明在 API 首次启动时复制到 `project_metadata`，并重命名为 `legacy_projects`；旧链上镜像表不再用于读取。
