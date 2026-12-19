# SC6106 十分钟移动端英文演示稿

本稿按每笔交易平均等待 5 秒安排，全程约十分钟，包含讲述、输入、钱包确认、账户切换和等待。全程展示移动端应用与钱包，开头简述问题和方案，然后演示实际使用。

正文只保留英文口播，中文用于录制准备和简短操作提示，不朗读。每段话跟着对应操作说，不需要先读完再点击。页面没有成功时，先等待，等结果出来再说“完成了”。

【中文提示】给录制者看，不朗读。讲述围绕当前项目、交付和争议展开，以角色和具体内容为主语；账户与角色只在开头对应一次，后续编号仅用于中文操作提示。

## 时间假设

主线包含修改与重新提交，共 14 笔链上交易，预计累计等待 70 秒。角色切换共九次，同一角色的操作尽量集中完成。钱包登录签名不是链上交易，但它的操作时间也需要计入。

这里的 5 秒指确认交易后，页面更新到可以继续操作的平均等待。钱包打开、阅读和点击确认、原文保存、复制输入与账户切换都另留操作时间。实际录制仍应以彩排为准，不把 5 秒当成每笔保证。

十分钟大致分配为：约 70 秒交易等待，约两分钟不配口播的输入、切换与浏览，其余约七分钟用于边操作边讲。英文稿约 830 词，按每分钟约 120–130 词讲述；可在显示金额、原文、状态和历史时留出读屏停顿。口播可以覆盖部分交易等待，节省的时间用来展示结果。

如果某段比表格快，不必立即跳到下一段；可以让观众看清当前状态。Activity 只安排约 30 秒，省下的时间分给客户处理和自由职业者举证，留足钱包确认与文字保存时间。若稍慢，压缩重复浏览和输入。主线结束时间仍以 10:00 为目标，不额外增加一分钟。


## 钱包账户与角色

| 钱包账户 | 应用角色 | 本次操作 |
| --- | --- | --- |
| Account 1 | Client，客户 | 创建、充值、请求修改、批准、发起争议、举证和提取退款 |
| Account 2 | Freelancer，自由职业者 | 接单、交付、修改后重交、举证和提现 |
| Account 3 | Arbitrator，仲裁人 | 阅读双方证据并裁决 |

第一次连接钱包时说明账户与角色的对应关系。之后的口播只使用客户、自由职业者、仲裁人或对应英文称呼，不再报账户编号；具体切换账户看中文提示。创建表单中的 Freelancer address 填 Account 2 的完整地址，Arbitrator address 填 Account 3 的完整地址；不要把账户名称当成地址输入。

## 录制前准备

1. 手机竖屏，用钱包内置浏览器打开应用。准备 Account 1、Account 2、Account 3 三个不同地址，分别对应 Client、Freelancer、Arbitrator，站点能连接这些账户。
2. 三个账户准备交易费，Account 1 另准备 0.02 Sepolia ETH 托管金额。手机备忘录中保存两个参与方地址和下表文字。
3. 截止时间设为录制日之后至少三天。录制前确认 Home、Projects 和 Activity 可以正常加载。
4. 每次切换角色，先检查页面右上方地址，必要时点刷新。解锁或保存原文时，按提示完成钱包签名。
5. 彩排一遍，尤其熟悉账户切换、复制粘贴和返回应用的过程。下表时间包含这些操作。

## 演示资料

| 字段 | 内容 |
| --- | --- |
| Project name | Mobile Shop |
| Project description | Two mobile pages. |
| Client | Account 1，当前连接账户 |
| Freelancer address | Account 2 的完整地址 |
| Arbitrator address | Account 3 的完整地址 |
| Milestone 1 | Home page，0.01 ETH |
| Milestone 2 | Product page，0.01 ETH |
| Total | 0.02 ETH |
| 第一个成果 | Home ready. |
| 修改要求 | Bigger button, please. |
| 修改后成果 | Button updated. |
| 第二个成果 | Product ready. |
| 客户证据 | Size selector missing. |
| 自由职业者证据 | Not in agreed scope. |

第二项使用模拟争议。演示者依次扮演三方，退款是仲裁人在本次演示里作出的选择。

## 十分钟时间表

| 时间 | 操作 | 交易数 | 预计交易等待 |
| --- | --- | --- | --- |
| 00:00–00:40 | 开场 | 0 | 0 秒 |
| 00:40–01:00 | 账户角色说明 | 0 | 0 秒 |
| 01:00–02:25 | 创建项目 | 1 | 5 秒 |
| 02:25–03:10 | 接单和充值 | 2 | 10 秒 |
| 03:10–04:05 | 提交两个成果 | 2 | 10 秒 |
| 04:05–05:25 | 查看原文和请求修改 | 2 | 10 秒 |
| 05:25–06:45 | 批准第一项和争议第二项 | 3 | 15 秒 |
| 06:45–07:50 | 自由职业者提现和举证 | 2 | 10 秒 |
| 07:50–08:35 | 仲裁人裁决 | 1 | 5 秒 |
| 08:35–09:10 | 客户提取退款 | 1 | 5 秒 |
| 09:10–09:40 | 简单查看 Activity | 0 | 0 秒 |
| 09:40–10:00 | 结束 | 0 | 0 秒 |
| 合计 | 九次角色切换 | 14 | 70 秒 |

## 英文口播与操作提示

口播跟随当前画面，以项目进展和角色动作串联流程。开头说明账户对应关系，之后只称 client、freelancer 和 arbitrator；账户编号保留在中文切换提示中。中文提示简短穿插，可与英文同步操作，不朗读。交易结果仍需等页面确认后再说。

### 00:00–00:40 开场


【停留在 Home 页。】

This is Freelance Escrow, a mobile app for milestone payments between clients and freelancers.

Clients want to review the work before paying, while freelancers want to know the payment is available before delivery. Escrow connects these two sides by holding the funds until each milestone is settled.

The example here is a two-page shop design. The homepage will go through a revision and payment. The product page will involve a disagreement, evidence, and arbitration.

### 00:40–01:00 账户角色说明


【展示三个账户，选 Account 1，进入 Create。】

For this demo, Account 1 is the client, Account 2 is the freelancer, and Account 3 is the arbitrator.

The process starts with the client creating a project.

### 01:00–02:25 创建项目


【边填边讲：名称 Mobile Shop；描述 Two mobile pages.】

The project is called Mobile Shop, covering two mobile shop pages. The client enters the name and a short description here.

【Freelancer 填 Account 2 地址，Arbitrator 填 Account 3 地址；截止时间选三天后。】

This section sets the freelancer, the arbitrator, and the deadline. Selecting the arbitrator at this stage gives both sides a clear contact for resolving a disagreement.

【Continue；第一项 Home page，0.01 ETH。】

The homepage is the first milestone, priced at 0.01 ETH.

【Add milestone；第二项 Product page，0.01 ETH。】

The product page is the second, also at 0.01 ETH. Each page has its own payment, so one can be approved while the other is still under review.

【Continue 到 Review，边查看边讲。】

The total is 0.02 ETH. This review brings the participants, deadline, and payments together for a final check.

【Create on Sepolia → 钱包确认；等名称保存成功，Open project。】

The project is created and ready for the freelancer to accept.

### 02:25–03:10 接单和充值


【切到 Account 2，刷新并查看项目。】

The freelancer reviews the work, amounts, and deadline before accepting. Acceptance confirms that this is the project they are taking on.

【Accept project → 确认；等 ACCEPTED，切回 Account 1。】

Next, the client funds the project with 0.02 ETH. The funds go into escrow, giving the freelancer payment assurance while leaving the client a chance to review the delivery.

【Fund escrow → 确认；等 FUNDED。】

The project is now funded and ready for work submissions.

### 03:10–04:05 提交两个成果


【切到 Account 2；第一项 Submit work，输入 Home ready.】

Delivery starts with the homepage. The freelancer adds a short statement describing the work. A real submission can also include a link to the deliverable.

【提交并等保存；第二项 Submit work，输入 Product ready.】

The product page follows in the second milestone. Both pages can be submitted for review without waiting for the first payment. Submission itself does not release funds.

【提交并等保存；解锁并展示两项原文。】

Both milestones are submitted. The saved statements are available to the project participants, giving the client a record to review alongside the delivered work.

### 04:05–05:25 查看原文和请求修改


【切回 Account 1，解锁首页原文，点 Verify。】

The client opens the homepage statement for review. The verification tool checks this text against the submitted record.

【展示匹配，再改一个字符。】

The original matches. A one-character change produces a mismatch, making the difference visible.

【关闭核验；Request revision，输入 Bigger button, please.】

The homepage needs a small adjustment: a larger main button. The client sends a revision request so that change can be addressed before payment.

【提交并等保存；切到 Account 2，查看修改要求。】

The freelancer receives the request and submits an updated statement after making the change. Each milestone allows one revision request, keeping the review from becoming an endless series of changes.

【Resubmit work：Button updated. → 确认并等保存；展开 Earlier submissions。】

The updated statement appears first. The earlier submission remains available, so the client can follow what changed before deciding on payment.

### 05:25–06:45 批准第一项和争议第二项


【切回 Account 1，查看更新后的首页说明。】

The updated homepage meets the requested change, and the client approves its 0.01 ETH payment.

【Approve payment → 确认；等 RELEASED。】

That milestone is released, with the amount credited to the freelancer.

【滚到第二项 Product page。】

The product page has a different outcome. The client expected a size selector, but it is missing from the delivery. This becomes a disagreement about the agreed scope.

【Raise dispute → 确认；View dispute。】

A dispute is opened for this milestone. The 0.01 ETH stays in escrow during the case. The homepage payment remains settled and is not affected by this disagreement.

【Submit evidence；输入 Size selector missing.，边填边讲。】

The client adds a statement identifying the missing feature. This becomes the client's evidence for the arbitrator, with the freelancer able to submit a response.

【提交并等原文保存。】

### 06:45–07:50 自由职业者提现和举证


【切到 Account 2，返回项目详情。】

The freelancer has 0.01 ETH available from the approved homepage. The withdrawal collects that credited payment without affecting the disputed milestone.

【Withdraw credit → 确认；等 credit 归零。】

The available credit returns to zero. Attention now moves back to the product-page case.

【第二项 View dispute → Submit evidence；输入 Not in agreed scope.】

The freelancer's response is that the size selector was not part of the agreed scope. Submitting this statement gives the arbitrator both sides of the disagreement.

【提交并等保存，展示双方证据。】

Both parties have now submitted evidence. The arbitrator can proceed at this point, without waiting for the three-day evidence period to end.

### 07:50–08:35 仲裁人裁决


【切到 Account 3；Unlock text，查看双方原文。】

The arbitrator reviews the client's complaint alongside the freelancer's response. This decision is made by the person designated for this project.

The outcome demonstrated here is a refund to the client. Refund client assigns this milestone's 0.01 ETH back to the client.

【Refund client → 核对金额并确认；等 Resolved。】

The case is resolved. The refund is now available for the client to withdraw, and the milestone cannot be settled again.

### 08:35–09:10 客户提取退款


【切回 Account 1，返回项目并刷新。】

The client withdraws the 0.01 ETH refund from the resolved case.

【Withdraw credit → 确认；展示最终金额和两项状态。】

The final state shows zero credit and nothing unresolved. The homepage is released, and the product page is refunded. Completed means that both milestones have been settled, including the one that ended in a refund.

### 09:10–09:40 简单查看 Activity


【打开 Activity，必要时刷新，轻轻滚动一两条记录。】

Activity brings together the payments, dispute, and withdrawals from this project. Each record shows the event, time, and any relevant amount. This provides a shared history of how the project progressed and how its payments were settled.

### 09:40–10:00 结束


【停留在项目最终结果或 Activity 记录上。】

That completes the mobile demonstration. This walkthrough covers the main project flow, including payment and dispute resolution. It does not cover every feature of the application. Thank you.

## 等待与停顿

每笔交易确认后，预留约 5 秒看状态，不必每次重复解说。第一次可以说：

“The transaction is submitted and awaiting confirmation.”

交易已经确认、原文仍在保存时，可以说：

“The transaction is confirmed. Just waiting for the text to save.”

有声讲述和实际操作应同步。讲到金额，就停在金额上；讲到原文，就打开原文；讲到状态变化，等状态显示后再说。不要为了追上时间，在确认之前说交易已经成功。

## 实际操作提醒

- 两个里程碑可以先连续提交，不必等第一项结算。
- 本演示只请求一次修改。客户验收更新后的首页后再批准。
- 第二项由客户发起争议；双方各提交一条证据后，仲裁人可以立即裁决，不用等待三天。
- 切换账户后，私密原文可能需要重新解锁。每次提交都等到原文保存成功再切换。
- 项目在最后一个里程碑结算时就可能变成 COMPLETED，提现不是触发完成状态的条件。
- Activity 尚未显示新记录时，点右上方刷新，等待加载完成。
- Activity 只快速浏览一两条记录，不演示筛选和技术详情。某笔交易稍慢时，可缩短浏览停顿，最后仍留出简短结束语。
