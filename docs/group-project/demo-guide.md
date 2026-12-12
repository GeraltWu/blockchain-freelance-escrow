# SC6106 十分钟移动端演示口播

本稿按每笔交易平均等待 5 秒安排，全程约十分钟，包含讲述、输入、钱包确认、账户切换和等待。全程展示移动端应用与钱包，开头简述问题和方案，然后演示实际使用。

中英文为同一套流程的两个版本，录制时选一种讲。每段话跟着对应操作说，不需要先读完再点击。页面没有成功时，先等待，等结果出来再说“完成了”。

## 时间假设

主线包含修改与重新提交，共 14 笔链上交易，预计累计等待 70 秒。角色切换共九次，同一角色的操作尽量集中完成。钱包登录签名不是链上交易，但它的操作时间也需要计入。

这里的 5 秒指确认交易后，页面更新到可以继续操作的平均等待。钱包打开、阅读和点击确认、原文保存、复制输入与账户切换都另留操作时间。实际录制仍应以彩排为准，不把 5 秒当成每笔保证。

十分钟大致分配为：约 70 秒交易等待，约两分钟不配口播的输入、切换与浏览，其余约七分钟用于边操作边讲。英文稿约 870 词，按每分钟约 120–130 词讲述；中文不必逐句按英文语速对应，可在显示金额、原文、状态和历史时留出读屏停顿。口播可以覆盖部分交易等待，节省的时间用来展示结果。

如果某段比表格快，不必立即跳到下一段；可以让观众看清当前状态。若稍慢，压缩重复浏览、输入和返回首页的时间，保留 Activity 的基本展示。主线结束时间仍以 10:00 为目标，不额外增加一分钟。


## 钱包账户与角色

| 钱包账户 | 应用角色 | 本次操作 |
| --- | --- | --- |
| Account 1 | Client，客户 | 创建、充值、请求修改、批准、发起争议、举证和提取退款 |
| Account 2 | Freelancer，自由职业者 | 接单、交付、修改后重交、举证和提现 |
| Account 3 | Arbitrator，仲裁人 | 阅读双方证据并裁决 |

第一次连接钱包时，在口播中解释这三个账户。之后每次切换直接说“换到 Account 2，自由职业者”即可，不用重复介绍全部角色。创建表单中的 Freelancer address 填 Account 2 的完整地址，Arbitrator address 填 Account 3 的完整地址；不要把账户名称当成地址输入。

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
| 00:40–01:15 | 连接钱包和导航 | 0 | 0 秒 |
| 01:15–02:25 | 创建项目 | 1 | 5 秒 |
| 02:25–03:10 | 接单和充值 | 2 | 10 秒 |
| 03:10–04:05 | 提交两个成果 | 2 | 10 秒 |
| 04:05–05:25 | 查看原文和请求修改 | 2 | 10 秒 |
| 05:25–06:25 | 批准第一项和争议第二项 | 3 | 15 秒 |
| 06:25–07:20 | 自由职业者提现和举证 | 2 | 10 秒 |
| 07:20–08:05 | 仲裁人裁决 | 1 | 5 秒 |
| 08:05–08:40 | 客户提取退款 | 1 | 5 秒 |
| 08:40–09:40 | Activity 记录、筛选、详情与首页 | 0 | 0 秒 |
| 09:40–10:00 | 结束 | 0 | 0 秒 |
| 合计 | 九次角色切换 | 14 | 70 秒 |

## 中英文口播与操作

### 00:00–00:40 开场

操作：停留在手机 Home 页，稍向下滚动，让观众看到项目概览。介绍完再回到顶部。

中文：

大家好，这是我们的 Freelance Escrow。它主要解决一个很常见的问题：接单的人担心做完收不到钱，客户也担心付了钱，拿不到说好的成果。

我们的做法是，客户先把钱存进托管，再按里程碑验收、付款。如果有分歧，双方可以提交证据，让约定的仲裁人处理。

下面我用一个项目，演示客户、自由职业者和仲裁人各自怎么操作。

English:

Hi everyone. This is our Freelance Escrow app. The problem is simple. Freelancers worry about finishing the work and not getting paid. Clients worry about paying and not getting what they agreed on.

Our app holds the payment in escrow. The client then reviews and pays for each milestone. If they disagree, both sides can submit evidence to an agreed arbitrator.

I'll walk through one project and show what each person does.

### 00:40–01:15 账户说明与连接钱包

操作：在手机钱包中展示三个账户名称，选中 Account 1 并连接应用，确认 Sepolia。展示网页右上方地址和底部导航，然后点 Create。

中文：

先说明一下，今天用三个账户：Account 1 是客户，Account 2 是自由职业者，Account 3 是仲裁人。后面我会在它们之间切换。

先连接 Account 1。这里是 Sepolia 测试网络，用的都是测试币。右上方能核对当前地址，下面是四个主要入口。我们先点 Create。

English:

I'll use three accounts. Account 1 is the client, Account 2 is the freelancer, and Account 3 is the arbitrator. I'll switch between them during the demo.

Let's connect Account 1. We're on Sepolia, using test ETH. The address is here at the top, and the main pages are at the bottom. Let's tap Create.

### 01:15–02:25 创建项目

操作：填写项目名、私密描述、两个参与方地址与截止时间。添加两个各 0.01 ETH 的里程碑，进入 Review project，确认创建，等待项目和名称保存成功，打开详情。

中文：

项目叫 Mobile Shop，也就是一个手机商城页面设计。

这里填自由职业者和仲裁人的地址，再选一个未来的截止时间。客户就是当前这个账户，三个角色使用不同地址。

我们把工作分成两项：第一项是首页，第二项是商品页。每项 0.01 ETH，总共 0.02 ETH。

到这里再检查一遍。没问题，就点创建，在钱包里确认。

等它处理一下……好了，打开项目。现在能看到两项工作，不过资金还没有存进来。

English:

I'll call this Mobile Shop. It's a small project with two mobile pages.

Here I enter the freelancer's address, the arbitrator's address, and a future deadline. The connected wallet is the client. All three use different addresses.

The first milestone is the homepage. The second is the product page. Each costs 0.01 ETH, so the total is 0.02.

Let's review that and confirm in the wallet.

Give it a moment. Okay, the project is ready. We can open it and see both milestones. No money has been deposited yet.

### 02:25–03:10 接单和充值

操作：第 1 次切换到 Account 2（Freelancer），刷新并 Accept project。第 2 次切回 Account 1（Client），刷新，Fund escrow 并确认。每笔预留约 5 秒，状态更新后展示 FUNDED 和 Unresolved。

中文：

现在换到 Account 2，也就是自由职业者。核对一下地址，然后接受项目。

接单成功，再换回 Account 1，客户。这里已经可以充值了，把刚才约定的 0.02 ETH 存进去。

确认后等几秒。现在状态是 FUNDED，未结算金额是 0.02 ETH。钱已经在托管里，还没有付给自由职业者。

English:

Now I'll switch to Account 2, the freelancer. I'll check the address, then accept the project.

Once that's done, I'll go back to Account 1, the client. We can now fund it with the agreed 0.02 ETH.

I'll confirm and give it a few seconds.

It now says funded, with 0.02 ETH unresolved. The money is in escrow. It hasn't been paid to the freelancer yet.

### 03:10–04:05 提交两个成果

操作：第 3 次切到 Account 2（Freelancer）。对两个里程碑依次点击 Submit work，粘贴对应说明并确认；每次都等待 Original text saved。展示两个 SUBMITTED 状态。

中文：

接下来换到 Account 2，提交成果。

先提交首页。我在这里写一下交付了什么，也可以放成果链接。点提交，在钱包确认，再等文字保存成功。

商品页也是一样。把说明放进来，再提交。

两项可以分别提交，不用等第一项付款，才交第二项。现在两项都变成 SUBMITTED，接下来让客户查看。

English:

Back to Account 2. Let's submit the work.

I'll start with the homepage. This statement describes what was delivered. It can also include a link to the actual work. I'll submit it, confirm in the wallet, and wait for the text to save.

Now the product page. Same steps: add the statement and submit.

We don't have to wait for the first payment before submitting the second milestone. Both now say submitted. Let's see what the client thinks.

### 04:05–05:25 查看原文和请求修改

操作：第 4 次切到 Account 1（Client），刷新，Unlock with wallet 并签名。查看首页原文；点哈希旁的 Verify，在弹窗展示匹配。Request revision，填写按钮修改要求并提交。第 5 次切到 Account 2（Freelancer），查看修改原文，Resubmit work 并等到保存成功。旧交付在 Earlier submissions 中展开查看。

中文：

换回 Account 1，点这里解锁，就能看到交付说明。按提示签个名就可以。

这里还可以核对原文。弹窗里已经带入原文，能看到它和提交记录是匹配的。

首页基本可以，不过客户希望手机端的主按钮再大一点。我们点 Request revision，把要求写清楚，再提交。

现在显示需要修改。换到 Account 2，就能看到客户的要求。

假设按钮已经调整好了，我提交更新后的说明。等一下……现在又回到 SUBMITTED，可以重新验收了。

English:

I'll switch back to Account 1 and unlock the original statement. There's a wallet signature to confirm.

We can also check the text here. The saved statement is already filled in, and we can see that it matches the submitted record.

The homepage is mostly fine, but the client wants a larger button on mobile. I'll request a revision, explain the change, and submit it.

Now it says revision requested. Let's switch to Account 2 and read that request.

Let's say the button has been updated. I'll submit the new statement. Once that's saved, the milestone is submitted again and ready for another review.

### 05:25–06:25 批准第一项和争议第二项

操作：第 6 次切回 Account 1（Client），刷新、解锁并查看更新后的首页说明。Approve payment 并确认。对商品页 Raise dispute，进入 View dispute。保持 Account 1，在 Your evidence 点 Submit evidence，弹窗输入客户证据，再点 Submit evidence hash，等待保存。

中文：

换回 Account 1，客户再来看一下。首页的修改已经完成，这一项我们就批准付款。

再看商品页。这次模拟一个分歧：客户认为约定里应该有尺码选择，但交付的页面没有。

这里不批准，而是发起争议。确认后，打开案件，就能看到这次争议的金额和证据期限。

客户先写自己的理由：尺码选择是约定内容，但没有交付。提交之后，再让另一方说明。

English:

Back to Account 1. The client checks the updated homepage. The change is done, so I'll approve this milestone.

Now the product page. Let's say the client expected a size selector, but the delivered page doesn't have one.

Instead of approving it, I'll raise a dispute. After confirmation, we can open the case and see the amount and evidence deadline.

The client adds their side of the story: the size selector was part of the agreement but wasn't delivered. I'll submit that. Next, we'll hear from the freelancer.

### 06:25–07:20 自由职业者提现和举证

操作：第 7 次切到 Account 2（Freelancer），先回项目详情并刷新。查看 0.01 ETH credit，Withdraw credit 并确认。再进入第二项争议，点 Submit evidence，在弹窗输入自由职业者证据并提交，等待保存。

中文：

现在换到 Account 2。先回项目看一下，第一项批准后，这里有 0.01 ETH 可以提现。

点提现，钱包确认。等它完成，余额就归零了。

再回到争议。自由职业者的说法是，尺码选择不在双方原来确认的范围里。我把这个解释提交上去。

现在双方都有证据了，可以请仲裁人处理，不用在这里等到证据期限结束。

English:

Now I'm on Account 2. First, let's go back to the project. The first milestone was approved, so there's 0.01 ETH available to withdraw.

I'll withdraw it and confirm. Once that's done, the credit goes back to zero.

Back to the dispute. The freelancer says the size selector wasn't in the approved scope. I'll submit that response.

Both sides have now provided evidence. The arbitrator can decide without waiting for the evidence deadline.

### 07:20–08:05 仲裁人裁决

操作：第 8 次切到 Account 3（Arbitrator），刷新，点 Evidence 右侧的 Unlock text。查看双方原文，选择 Refund client，核对确认提示并提交。展示 Resolved。

中文：

接下来换到 Account 3，仲裁人。解锁后，能看到双方各自怎么说。

客户认为少了约定功能，自由职业者认为不在原来的范围里。

这次我们演示退款给客户。点 Refund client，再确认这个决定。

好了，案件变成 Resolved。第二项已经结算，退款现在由客户提取。

English:

Next, I'll switch to Account 3, the arbitrator. After unlocking the evidence, I can read both statements.

The client says an agreed feature is missing. The freelancer says it was outside the scope.

For this demo, I'll choose a refund to the client. I'll select Refund client and confirm the decision.

The case now says resolved. The second milestone is settled, and the client can withdraw the refund.

### 08:05–08:40 客户提取退款

操作：第 9 次切回 Account 1（Client），返回项目并刷新。展示 0.01 ETH credit，Withdraw credit 并确认。停留在 COMPLETED、Unresolved 为零和两个里程碑结果上。

中文：

最后换回 Account 1，把这笔 0.01 ETH 的退款提出来。

再看一下结果：第一项付给了自由职业者，第二项退给客户。未结算金额已经是零。

项目显示 COMPLETED，意思是两项都处理完了，不是说两项成果都验收通过。

English:

Finally, back to Account 1. I'll withdraw the 0.01 ETH refund.

Let's check the result. The first milestone paid the freelancer. The second refunded the client. Nothing remains unresolved.

The project says completed. That means both milestones are settled, not that both pieces of work were accepted.

### 08:40–09:40 Activity 与首页

操作与镜头节奏：

| 时间 | 手机操作 |
| --- | --- |
| 08:40–08:50 | 点底部 Activity，再点右上刷新，展示全局交易和事件记录 |
| 08:50–09:10 | 在 Project number 输入本项目编号，点 Apply；浏览充值、修改、付款和争议记录 |
| 09:10–09:25 | 展开一条付款或提现记录的 Event details，展示金额、合约、区块和交易 hash；点复制图标复制完整 hash |
| 09:25–09:40 | 点 Clear 恢复全局记录，再回 Home 刷新，停留在概览和最近活动 |

中文：

下面看一下 Activity。刚才的充值、修改、付款，还有争议，都有记录。

输入项目编号，点 Apply，就只看这个项目。比如充值是 0.02 ETH，单个里程碑的付款或退款是 0.01 ETH。

点开详情，就能看到对应交易的信息。哈希不用全部展开，这里可以直接复制完整的。

点 Clear，就回到全部记录。最后回首页刷新，能看到更新后的概览和最近活动。

English:

Let's take a quick look at Activity. Here's the funding, the revision, the payment, and the dispute.

Enter the project number and tap Apply to show just this project. The deposit is 0.02 ETH. Each milestone payment or refund is 0.01.

Open a record to see the transaction details. The hash is shortened, but this button copies the full value.

Clear brings back all records. Then we'll go Home and refresh the overview and recent activity.

### 09:40–10:00 结束

操作：回到刚完成的项目，稍作停留，让观众看见 RELEASED 和 REFUNDED 两种结果，再结束录制。

中文：

这就是我们的移动端演示。一个项目里，我们走了正常付款，也走了争议退款。

客户、自由职业者和仲裁人都能在这里完成自己的操作，再回看对应记录。谢谢大家。

English:

That's our mobile demo. In one project, we've shown both a normal payment and a disputed refund.

The client, freelancer, and arbitrator can each complete their part in the app and review the records afterwards. Thanks for watching.

## 等待与停顿

每笔交易确认后，预留约 5 秒看状态，不必每次重复解说。第一次可以说：

中文：“提交了，我们等它确认一下。”

English: “It's submitted. Let's give it a moment.”

交易已经确认、原文仍在保存时，可以说：

中文：“交易好了，再等一下文字保存。”

English: “The transaction is confirmed. Just waiting for the text to save.”

有声讲述和实际操作应同步。讲到金额，就停在金额上；讲到原文，就打开原文；讲到状态变化，等状态显示后再说。不要为了追上时间，在确认之前说交易已经成功。

## 实际操作提醒

- 两个里程碑可以先连续提交，不必等第一项结算。
- 本演示只请求一次修改。客户验收更新后的首页后再批准。
- 第二项由客户发起争议；双方各提交一条证据后，仲裁人可以立即裁决，不用等待三天。
- 切换账户后，私密原文可能需要重新解锁。每次提交都等到原文保存成功再切换。
- 项目在最后一个里程碑结算时就可能变成 COMPLETED，提现不是触发完成状态的条件。
- Activity 尚未显示新记录时，点右上方刷新，等待加载完成。
- 某笔交易超过预期时，先借用历史浏览段的时间。优先省略重复浏览和返回首页，尽量保留至少 40 秒的 Activity 记录、项目筛选与一条详情展示。
