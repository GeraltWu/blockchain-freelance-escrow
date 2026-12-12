# 自由职业里程碑托管平台接口规格

本文件是接口编码契约。链上业务函数共有 14 类；内部函数、部署初始化和只读调用不计入课程要求的交易类型。合约实现以 Solidity `^0.8.20` 为起点，固定编译器版本、优化设置并记录测试结果。

## 合约部署与公共类型

部署顺序：`ProjectRegistry`、`DisputeManager`、`EscrowCore(registryAddress, managerAddress)`，然后由部署地址各调用一次 `registry.initialize(coreAddress)` 和 `manager.initialize(coreAddress)`。初始化再次验证 Core 所存对方地址，只可执行一次。所有业务函数在初始化前拒绝调用。三个地址、ABI 和 Sepolia `chainId=11155111` 写入版本化部署清单，不放私钥；当前状态直读不需要部署区块。

索引为 `uint8 milestoneIndex`，项目和案件 ID 为 `uint256`，时间为 Unix 秒 `uint64`，金额为 wei `uint256`，文字摘要为 `bytes32`。项目 ID 和案件 ID 均从 1 开始。所有外部函数首先拒绝不存在的 ID。角色、状态和时间条件详见 [状态转移表](data-model.md#允许的状态转移)。

```solidity
interface IProjectRegistry {
    function createProject(
        address freelancer,
        address arbitrator,
        uint64 deadline,
        string[] calldata descriptions,
        uint256[] calldata amountsWei
    ) external returns (uint256 projectId);
    function nextProjectId() external view returns (uint256);
}

interface IEscrowCore {
    function acceptProject(uint256 projectId) external;
    function cancelUnfundedProject(uint256 projectId) external;
    function fundEscrow(uint256 projectId) external payable;
    function submitMilestone(uint256 projectId, uint8 milestoneIndex, bytes32 workHash) external;
    function requestRevision(uint256 projectId, uint8 milestoneIndex, bytes32 reasonHash) external;
    function resubmitMilestone(uint256 projectId, uint8 milestoneIndex, bytes32 workHash) external;
    function approveMilestone(uint256 projectId, uint8 milestoneIndex) external;
    function raiseDispute(uint256 projectId, uint8 milestoneIndex) external returns (uint256 caseId);
    function refundExpiredMilestone(uint256 projectId, uint8 milestoneIndex) external;
    function withdraw(uint256 projectId) external;
    function getProject(uint256 projectId) external view returns (Project memory);
    function getMilestone(uint256 projectId, uint8 milestoneIndex) external view returns (Milestone memory);
    function caseIdOf(uint256 projectId, uint8 milestoneIndex) external view returns (uint256);
    function creditOf(uint256 projectId, address user) external view returns (uint256);
}

interface IDisputeManager {
    function submitEvidence(uint256 caseId, bytes32 evidenceHash) external;
    function resolveDispute(uint256 caseId, bool payFreelancer) external;
    function resolveTimedOutDispute(uint256 caseId) external;
    function getCase(uint256 caseId) external view returns (Case memory);
    function evidenceCount(uint256 caseId, address user) external view returns (uint256);
}
```

`ProjectRegistry.createProject` 是唯一用户可调用的创建入口；它调用仅对 Registry 开放的 Core `registerProject(projectId, client, freelancer, arbitrator, deadline, descriptions, amountsWei)`。Core `raiseDispute` 调用仅对 Core 开放的 Manager `openCase(projectId, milestoneIndex, opener)`；Manager `resolveDispute` 调用 Core `applyRuling(projectId, milestoneIndex, payFreelancer)`；Manager `resolveTimedOutDispute` 调用 Core `applyTimeoutSplit(projectId, milestoneIndex)`。这些内部跨合约函数不可由普通钱包直接调用。调用任何一步失败，整笔交易回滚。

## 业务交易清单

| 类型 | 发起者 | 输入与关键失败条件 | 成功事件 |
|---|---|---|---|
| 1 `createProject` | Client | 三地址互异且非零；期限在未来；1 至 10 个非空描述；金额均大于零 | `ProjectCreated(projectId, client, freelancer, arbitrator, totalWei, deadline)` |
| 2 `acceptProject` | Freelancer | 项目 CREATED | `ProjectAccepted(projectId, freelancer)` |
| 3 `cancelUnfundedProject` | Client | CREATED 或 ACCEPTED，未注资 | `ProjectCancelled(projectId)` |
| 4 `fundEscrow` | Client | ACCEPTED，未过项目期限，`msg.value == totalWei` | `ProjectFunded(projectId, totalWei)` |
| 5 `submitMilestone` | Freelancer | FUNDED，阶段 PENDING，未过项目期限，非零哈希 | `MilestoneSubmitted(projectId, index, workHash, submittedAt)` |
| 6 `requestRevision` | Client | 阶段 SUBMITTED，尚未修订过，非零原因哈希 | `RevisionRequested(projectId, index, reasonHash)` |
| 7 `resubmitMilestone` | Freelancer | 阶段 REVISION_REQUESTED，非零新哈希 | `MilestoneResubmitted(projectId, index, workHash, submittedAt)` |
| 8 `approveMilestone` | Client | 阶段 SUBMITTED | `MilestoneApproved(projectId, index, amountWei)` |
| 9 `raiseDispute` | Client 或 Freelancer | 阶段 SUBMITTED 或 REVISION_REQUESTED；Freelancer 对 SUBMITTED 必须等最后提交满七天 | `DisputeOpened(caseId, projectId, index, opener, evidenceDeadline)` |
| 10 `submitEvidence` | Client 或 Freelancer | 案件 OPEN、举证期内、本人少于三条、非零哈希 | `EvidenceSubmitted(caseId, submitter, evidenceHash)` |
| 11 `resolveDispute` | Arbitrator | 案件 OPEN；双方各至少一条证据或举证期结束；指定仲裁者才可调用 | `DisputeResolved(caseId, projectId, index, payFreelancer, amountWei)` |
| 12 `refundExpiredMilestone` | Client | 项目已注资、超过期限、阶段仍为 PENDING | `MilestoneRefunded(projectId, index, amountWei)` |
| 13 `withdraw` | Client 或 Freelancer | 本项目本人 credit 大于零；先清零再转账 | `Withdrawal(projectId, recipient, amountWei)` |
| 14 `resolveTimedOutDispute` | Client 或 Freelancer | 案件 OPEN，当前时间不早于举证截止后七天 | `DisputeTimedOut(caseId, projectId, index, clientWei, freelancerWei)` |

实际共有 **14 类**业务交易；`resolveDispute` 的两种结果不拆算。超时结算将阶段金额平分，奇数 wei 的余数给 Client。部署时须用自动测试至少各执行一次，并输出交易哈希与 Gas 用量表。

事件由对应合约发出，参数类型与顺序固定如下。`projectId`、`caseId` 和 `milestoneIndex` 在适用事件中标记为 `indexed`，便于按交易回执核对；一个事件至多有三个 indexed 字段。

```solidity
// ProjectRegistry
event ProjectCreated(uint256 indexed projectId, address indexed client, address indexed freelancer, address arbitrator, uint256 totalWei, uint64 deadline);
// EscrowCore
event ProjectAccepted(uint256 indexed projectId, address indexed freelancer);
event ProjectCancelled(uint256 indexed projectId);
event ProjectFunded(uint256 indexed projectId, uint256 totalWei);
event MilestoneSubmitted(uint256 indexed projectId, uint8 indexed milestoneIndex, bytes32 workHash, uint64 submittedAt);
event RevisionRequested(uint256 indexed projectId, uint8 indexed milestoneIndex, bytes32 reasonHash);
event MilestoneResubmitted(uint256 indexed projectId, uint8 indexed milestoneIndex, bytes32 workHash, uint64 submittedAt);
event MilestoneApproved(uint256 indexed projectId, uint8 indexed milestoneIndex, uint256 amountWei);
event MilestoneRefunded(uint256 indexed projectId, uint8 indexed milestoneIndex, uint256 amountWei);
event Withdrawal(uint256 indexed projectId, address indexed recipient, uint256 amountWei);
// DisputeManager
event DisputeOpened(uint256 indexed caseId, uint256 indexed projectId, uint8 indexed milestoneIndex, address opener, uint64 evidenceDeadline);
event EvidenceSubmitted(uint256 indexed caseId, address indexed submitter, bytes32 evidenceHash);
event DisputeResolved(uint256 indexed caseId, uint256 indexed projectId, uint8 indexed milestoneIndex, bool payFreelancer, uint256 amountWei);
event DisputeTimedOut(uint256 indexed caseId, uint256 indexed projectId, uint8 indexed milestoneIndex, uint256 clientWei, uint256 freelancerWei);
```

合约测试按每行至少覆盖成功、错误角色、错误状态和重复调用；另测 `createProject` 的 0/11 个阶段、金额不匹配、超时边界（恰好截止秒与下一秒）、修订次数、双方提前举证裁决、只有一方举证时等待期限、提现失败回滚和恶意接收合约重入。每个资金动作后验证 `accountedWei` 与链上余额约束，并记录部署、创建、注资、审批、争议和提现的 Gas 差异。

## 后端登录

后端提供 `GET /api/auth/challenge?address=0x...`，返回 `{ "message": "...", "expires": 123 }`。服务器生成不可预测 nonce，5 分钟过期；消息包含站点域名、URI、Sepolia chain ID、签发和过期时间。前端用钱包 `signMessage` 签名后，调用 `POST /api/auth/verify`，请求 `{ "signature": "0x..." }`。后端用 RPC 的 Ethereum 哈希和 `ecrecover` 预编译恢复 EOA 地址，只接受与挑战地址相同的签名，并建立 1 小时的签名 cookie 会话。`POST /api/auth/logout` 清除会话；`GET /api/auth/me` 返回当前地址。钱包断开或切换地址时前端调用 logout。首期仅支持 EOA；合约钱包需单独实现 ERC-1271。

需登录接口使用同域、HttpOnly、SameSite=Lax cookie；HTTPS 部署将 `COOKIE_SECURE=1`。后端从签名会话恢复地址，再按项目三方地址授权，不能相信请求体中的 `authorAddress`。消息格式参考 [ERC-4361](https://eips.ethereum.org/EIPS/eip-4361)。登录不需要额外数据库表，也不参与链上状态同步。

## REST 路由与请求响应

所有路径以 `/api` 为前缀。地址输入校验为 20 字节十六进制；金额以 wei 十进制字符串返回；时间为 UTC ISO 8601。项目与阶段状态在每次请求时从合约读取，不接受客户端填写资金状态。数据库只保存链下元数据和正文。

| 方法与路径 | 权限 | 请求与返回 |
|---|---|---|
| `GET /projects?address=&role=&status=&page=1&pageSize=10&refresh=1` | 公开摘要 | `{items,total,page,pageSize,readBlock,source,stale,summary}`；10 秒内复用数据库公开快照，过期后同一区块读取 Core 项目状态并更新快照，再合并数据库标题；`refresh=1` 强制读取链上，默认每页 10 条 |
| `GET /projects/{projectId}` | 公开摘要 | 当前项目和阶段状态、`readBlock`；本人 credit 由前端直接读 Core |
| `GET /projects/{projectId}/metadata` | 项目三方登录 | 私有项目说明与公开标题 |
| `PUT /projects/{projectId}/metadata` | Client 登录 | `{title,description}`；标题 ≤120 字符，说明 ≤2000；链上项目存在后方可保存；重复 PUT 覆盖展示字段 |
| `POST /content` | 项目当事方登录 | `{projectId,kind,milestoneIndex,caseId?,body,txHash}`；交易成功后核对事件及原文哈希，保存不可修改记录 |
| `GET /content?projectId=` | 项目三方登录 | 该项目已核对的正文、哈希、交易哈希与区块 |
| `GET /transactions?projectId=&beforeId=&pageSize=20&refresh=1` | 公开 | 返回 `{items,nextBeforeId,readBlock,checkedAt,stale,source:"database"}`；从数据库按事件 ID 倒序翻页，默认 20 条、最多 50 条。首次请求从部署区块分段回填，之后每 20 秒最多补齐一次新增区块；`refresh=1` 立即检查。RPC 暂不可用时返回已保存历史并标记 `stale`，首次回填失败则返回 503 |
| `GET /projects/{projectId}/events?beforeId=&pageSize=20&refresh=1` | 公开 | 同上，只返回该项目事件；举证事件通过链上案件 ID 对应项目 |
| `GET /analytics/summary?refresh=1` | 公开 | 与公开项目列表共用 10 秒快照，返回项目状态数量、已注资总额、未结算额、已分配额、`readBlock`、`source`、`stale`；不从当前状态推断历史事件数量 |
| `GET /health` | 公开 | 数据库、RPC 状态、链 ID、读取区块和链上项目数 |

`POST /content` 的 `kind` 为 `WORK`、`REVISION_REASON` 或 `EVIDENCE`。正文最多 1000 字符，前后端均对原始 UTF-8 字节计算 keccak256，不做 trim、换行替换或 Unicode 正规化。前端先发相应链上交易，收到成功回执后立即调用接口；后端核对 receipt 的成功状态、发送者、Core 或 Manager 的具体事件、项目/阶段/案件 ID 与正文哈希，才写入一条不可修改的 `content_records`。没有待锚定队列。原文只向项目三方的签名会话返回；交易成功但正文保存失败时，用户可以用同一交易哈希和原文重试。

元数据和文字接口先从 Core 当前状态读取项目与三方地址；`(chainId, coreAddress, projectId)` 对应数据库链下记录。钱包签名会话的地址必须与链上角色匹配，不能相信浏览器自报的身份。新建交易成功后即可保存标题和说明；若 API RPC 暂未看到交易区块，前端短时重试。计划中的争议率、退款率、结算时长和 Gas 指标须另行读取历史事件，不能从当前状态推断历史发生次数。

`GET /projects/{projectId}` 最小响应示例：

```json
{
  "projectId": 7,
  "chainId": 11155111,
  "client": "0x...",
  "freelancer": "0x...",
  "arbitrator": "0x...",
  "status": "FUNDED",
  "totalWei": "1000000000000000000",
  "unresolvedWei": "500000000000000000",
  "milestones": [{"index": 0, "description": "Design", "amountWei": "500000000000000000", "status": "RELEASED"}],
  "readBlock": 123456,
  "source": "chain"
}
```

当前私有接口的错误形式为 `{ "error": { "message": "..." } }`。校验失败用 400、未登录 401、无权 403、资源不存在 404、交易尚未成功用 409、RPC 暂不可用用 503。链上状态由 API 的合约只读调用决定；正文写入只核对已成功上链的交易，不改变资金状态。统一错误码仍是后续工作。
