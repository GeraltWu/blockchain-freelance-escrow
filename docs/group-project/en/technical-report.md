# Freelance Escrow: A Mobile Milestone Payment DApp

**SC6106 Group Project — Technical Report**\
**17 December 2026**\
Wu Ziyuan    Sun Haoyang    Yang Mingyang\
Fang Xiaomin    Huang Kunlei    Cai Bingyi\
**Application:** <https://escrow.wuziran.fun/>\
**Source:** <https://github.com/GeraltWu/blockchain-freelance-escrow>

## Abstract

A client accepts a home page but contests the product page. Can the freelancer collect payment for the accepted work while the dispute is open? Freelance Escrow divides one deposit into independently settled milestones. The parties choose an arbitrator in advance. Three contracts on Ethereum Sepolia enforce settlement, a mobile interface uses MetaMask for signing, and a Flask service stores original text and event history in SQLite.

In a local contract scenario, the client deposited 300 wei. Approval made 100 wei withdrawable before the remaining 200 wei went to arbitration. Two further scenarios tested refunds for undelivered work and allocation after arbitrator inactivity. The evaluation measures when funds become available, who can claim them and how much remains unallocated. Actual payment times still depend on review, arbitration and network conditions.

## 1. Problem, evidence and stakeholders

### 1.1 Target problem

A small remote job often starts with an informal specification and a promise to pay after delivery. Paying everything upfront exposes the client to non-delivery; paying only afterwards exposes the freelancer to non-payment. A single payment at the end also makes it harder to distinguish an accepted part from a disputed part. Messages and files can describe the agreement, but do not themselves reserve funds or enforce settlement.

The target users are independent freelancers and small clients commissioning fixed-scope digital work, such as two mobile web pages. The project is a direct agreement and escrow tool; it does not match buyers with sellers, verify professional qualifications or evaluate the quality of the delivered work automatically.

### 1.2 Evidence and existing solutions

In June 2025, New York City’s Department of Consumer and Worker Protection secured over $45,000 in relief for 16 freelancers who reported late payments [1]. This case illustrates the cost of collecting fees after delivery. A single settlement cannot establish how often delays occur across the industry.

In its 2023 report, the World Bank estimated that 132.5 million people used online gig work as their main activity. Including secondary and marginal workers raised the upper estimate to 435 million [2]. These estimates describe the scale of online work. They leave open how many workers would choose cryptocurrency escrow.

Upwork’s fixed-price protection ties payment to milestones funded before work starts and provides a process for disputes [3]. Freelance Escrow also requires funding in advance. The client deposits the entire project budget at once, and both parties can inspect the conditions for releasing each portion on-chain.

The evaluation therefore asks a narrower question. Once a client accepts part of an order, how much can the freelancer collect without waiting for the remaining work to be approved?

### 1.3 Stakeholder analysis

| Stakeholder | Need and concern | Implemented response |
|---|---|---|
| Client | Reserve a budget, review separately, recover eligible funds | Exact project funding, milestone approval, one revision, dispute and expired-pending refund |
| Freelancer | See funded commitments and avoid indefinite review | Acceptance before funding, visible escrow, seven-day submitted-work dispute route, withdrawal credits |
| Arbitrator | Review both sides before settling | Agreed address, participant text access, bounded evidence, gated ruling |
| Application operator | Keep context available without custody of user keys | SQLite persistence, read-only RPC, application access control, cloud service |
| Reviewer or observer | Inspect the financial trail | Public status, transaction hashes and event history |

Client, freelancer and arbitrator must be different addresses within a project. An address may take different roles in different projects. Roles are derived from each contract project, rather than a global registration choice.

### 1.4 Why use blockchain?

A client and a freelancer may agree on payment conditions while being unwilling to give a platform operator control of the deposit. Contract state records the participants, amounts and settlement path, and the API cannot redirect escrow ETH by changing a database row. Signed transactions provide an attributable sequence of financial actions.

A centralized escrow service could implement the same business workflow with lower interaction overhead, account recovery and fiat payments. This DApp instead accepts wallet management, transaction fees, network latency and public metadata in exchange for inspectable rules and user-signed financial control. It still trusts an arbitrator for subjective quality decisions and an operator for original-text availability. Blockchain does not establish whether a work statement is true, or make this service independent of all intermediaries.

### 1.5 One order under three payment arrangements

Consider two pages priced at 0.01 ETH each. The client accepts the home page and contests the product page because it lacks a size selector. The parties disagree over whether that feature was included in the brief.

| Payment arrangement | When the home page is accepted | While the product page is disputed |
|---|---|---|
| Single payment on final acceptance | No separate amount falls due | Payment of the full 0.02 ETH awaits final acceptance |
| Direct payment in full upfront | The freelancer already holds 0.02 ETH | The client must seek repayment for the product page |
| Milestone escrow | The freelancer can withdraw 0.01 ETH | The contract holds the remaining 0.01 ETH pending a ruling or timeout settlement |

These outcomes follow from the stated payment terms. Separating the disputed amount requires the parties to price each item before work begins. They also need explicit acceptance criteria. A milestone labelled only “Product page” leaves the arbitrator to interpret whether a size selector was included. Recording that requirement in the milestone description gives both parties a reference for review.

## 2. Requirements and scope

| ID | Requirement | Implementation |
|---|---|---|
| F1 | Create a project with clear participants and deliverables | Registry creation; 1–10 milestones; positive amounts; future deadline |
| F2 | Reserve payment after the freelancer accepts | Core acceptance and exact-total funding |
| F3 | Review work incrementally | Submission, one revision, resubmission and approval per milestone |
| F4 | Resolve contested work | Evidence, arbitrator ruling and timeout split |
| F5 | Keep payment settlement attributable and withdrawable | Contract events, credits and separate withdrawal |
| F6 | Preserve useful off-chain context | Titles, descriptions and event-verified original text in SQLite |
| F7 | Make history understandable | Database-backed Activity, project filter, pagination and overview charts |
| N1 | Support mobile use | Compact header, bottom navigation, concise cards, shortened copyable hashes |
| N2 | Limit authority | Contract role/state checks and signed participant API sessions |
| N3 | Reduce repeated RPC work | Brief summary cache and on-demand persisted activity sync |
| N4 | Be reproducible and publicly deployable | Environment examples, deployment manifest, setup and test instructions |

### 2.1 Scenario acceptance criteria

For two independent deliveries, the first approval should make exactly the first quoted amount withdrawable. An expired, undelivered item should return its full value to the client. If the arbitrator is inactive, the parties' allocations must add up to the disputed principal and a later ruling must fail. Section 6 tests these criteria.

Scope excludes fiat payments, tokens, identity verification, file hosting, appeals, multiple revision rounds and background indexing infrastructure. Work is delivered as a short text statement, optionally including a link to an external artifact. The application does not upload or guarantee access to that artifact.

## 3. System architecture

![System architecture](../diagrams/architecture.svg)

*Figure 1. The wallet signs transactions while the backend reads contract state independently.*

The frontend uses React, Vite, Mantine and ethers.js. MetaMask supplies the signing account and transaction provider. The Flask API handles current contract reads, wallet authentication, off-chain metadata and private text. SQLite stores persistent context, verified public activity and short-lived public summaries. Ethereum Sepolia hosts the contracts.

The application runs on a self-managed cloud server. Nginx serves the frontend and proxies `/api` to Flask/Gunicorn, with SQLite storing off-chain data. Contracts are deployed to Sepolia through Remix. No separate indexer is required. The public application is <https://escrow.wuziran.fun/>.

### 3.1 Contract responsibilities and interaction

`ProjectRegistry` allocates project IDs and invokes `EscrowCore.registerProject`. `EscrowCore` holds ETH, project and milestone state, unresolved amounts and recipient credits. `DisputeManager` stores cases and evidence hashes, checks ruling conditions and calls Core settlement callbacks. Internal cross-contract entry points are restricted to the corresponding contract addresses.

![Contract interaction](../diagrams/contract-interaction.png)

*Figure 2. Creation, dispute settlement and withdrawals across three contracts.*

Registry and Manager are deployed first, then Core is constructed with both addresses. The deployer initializes Registry and Manager once with Core's address. Reciprocal address checks prevent silently wiring a contract to an incompatible peer. The current source pragmas accept compatible Solidity versions beginning at 0.8.20; recorded deployment artifacts use 0.8.34. The deployment guide distinguishes those artifacts from the optimized local-test compilation.

### 3.2 On-chain business transactions

Table 4 lists the 14 transaction types that project participants can initiate. The count excludes deployment, initialization, contract callbacks, read-only queries and login signatures.

Table 4. Transaction entry points, callers and outcomes

| Function | Contract | Caller | Conditions and effect |
|---|---|---|---|
| `createProject` | Registry | Client | Register three roles, a deadline and 1–10 milestones. |
| `acceptProject` | Core | Freelancer | Accept the project without moving funds. |
| `cancelUnfundedProject` | Core | Client | Cancel a created or accepted project before funding. |
| `fundEscrow` | Core | Client | Deposit the exact total by the deadline after acceptance. |
| `submitMilestone` | Core | Freelancer | Submit the first work hash by the deadline. |
| `requestRevision` | Core | Client | Request one revision per milestone and record the reason hash. |
| `resubmitMilestone` | Core | Freelancer | Submit revised work after a request, even after expiry. |
| `approveMilestone` | Core | Client | Approve submitted work and credit the freelancer. |
| `refundExpiredMilestone` | Core | Client | After expiry, reclaim a pending item as client credit. |
| `raiseDispute` | Core | Either party | Open a case. The freelancer waits seven days after submission unless a revision is pending. |
| `submitEvidence` | Manager | Either party | Record up to three evidence hashes per party within three days. |
| `resolveDispute` | Manager | Arbitrator | Award the full amount once both sides submit evidence or the evidence period ends. |
| `resolveTimedOutDispute` | Manager | Either party | Split an open case seven days after evidence closes. The client gets any odd wei. |
| `withdraw` | Core | Credit holder | Transfer the caller’s entire available project credit to their wallet. |

Registry, Core and Manager denote ProjectRegistry, EscrowCore and DisputeManager. Only fundEscrow deposits principal. Only withdraw transfers ETH out to a wallet. Either party means the client or freelancer.

### 3.3 Business lifecycle

![Business process](../diagrams/process-flow.png)

*Figure 3. A milestone's business path; milestones can proceed independently.*

A project moves from CREATED to ACCEPTED, FUNDED and finally COMPLETED. Before funding, the client may cancel. Funding requires the exact sum of all milestone amounts. For funding and first submission, the block timestamp must be at or before the project deadline. A client may request one revision per milestone; the corresponding resubmission may occur after the original deadline so an authorized revision does not become impossible.

Approval allocates the milestone amount to freelancer credit. An expired deadline alone does not allow the client to reclaim submitted work: only a still-PENDING milestone is eligible for the expired-milestone refund. SUBMITTED or REVISION_REQUESTED work follows review or dispute rules.

Either party may dispute a revision request immediately. For SUBMITTED work, the client may dispute immediately, while the freelancer must wait seven days from the latest submission. This gives the client review time while providing the freelancer a route out of prolonged silence.

Disputes have a three-day evidence period and at most three evidence statements per party. The arbitrator can rule after both parties have submitted evidence, or after the evidence deadline. A ruling credits the entire milestone to the selected party. If the case remains open seven days after the evidence deadline, either party may invoke a 50/50 timeout split; an odd wei goes to the client. This is approximately ten days from opening, and requires a transaction. An arbitrator may still rule until the first successful settlement; the contract prevents a second settlement.

A project is COMPLETED when every milestone is RELEASED, REFUNDED or SPLIT. Completion means financial allocation is finished, not that all work was accepted or all credits were withdrawn.

### 3.4 Security and accounting

EscrowCore follows the withdrawal pattern described in the Solidity documentation [4]. Approval, refund and arbitration allocate credit. When a recipient calls `withdraw(projectId)`, Core clears that credit and updates its accounts before transferring ETH. A reentrancy guard protects the transfer. A recipient who cannot receive ETH can still have a milestone settled.

The accounting invariant is:

```text
accountedWei = sum(project.unresolvedWei) + sum(all unwithdrawn project credits)
core ETH balance >= accountedWei
```

Funding increases accounted funds, allocation moves value between the two terms, and withdrawal decreases accounted funds. Forced ETH can make the raw balance larger, so equality is not a universal property. Normal direct transfers are rejected; unexpected excess ETH is not credited to a user by the business functions.

Access checks, positive amounts, bounded milestone/evidence counts, lifecycle guards and single-settlement rules constrain operations. Automated tests check rejection paths including incorrect roles, incorrect funding amounts, premature settlement and repeated withdrawal.

### 3.5 Security checks and test coverage

| Risk | Control | Test cases |
|---|---|---|
| An outsider accepts work or rules on a case | Check caller address and state | C02, C07 |
| An underfunded project proceeds | Reject 299 wei for a 300 wei agreement | C03 |
| Duplicate allocation or withdrawal | Reject settled cases and clear credit before transfer | C08, C13, C14 |
| Unrelated transaction presented as proof | Match the signer, sender, event and text hash. Check the case link for evidence | B05, B06 |

The IDs refer to the [testing report](testing-report.md). For example, C08 checks a second withdrawal after the first has completed. A malicious recipient calling back during transfer would require a separate test.

## 4. Data model and synchronization

![Active data model](../diagrams/data-model.png)

*Figure 4. Contract entities and SQLite tables. Dotted lines show how the application links records by deployment, project and event.*

### 4.1 Financial state and useful context

Contracts are authoritative for roles, project/milestone/case status and funds. `project_metadata` stores public titles and participant-only descriptions. `content_records` stores immutable work, revision-reason and evidence bodies associated with successful events. `activity_events` is a replayable public event history; `activity_cursor` tracks progress. `project_snapshot` stores a brief public project summary for lists and charts.

Off-chain project records use chain ID, Core address and project ID to avoid collisions after redeployment. Content also records its author, transaction hash, log index, milestone and optional case ID. Amounts cross the API as decimal wei strings; ETH presentation is separate from exact accounting.

### 4.2 Verifying and saving original text

The frontend hashes the exact UTF-8 text with Keccak-256, without trimming or Unicode normalization, and sends the hash through the relevant contract transaction. After a successful receipt, the authenticated author saves the original through the API. The backend verifies the sender, expected contract event, identifiers and matching hash before inserting the record. Hash matching detects a changed body; it does not prove the statement's correctness or provide encryption.

This is deliberately a two-step operation. A successful transaction does not guarantee a successful database write. Transient save failures are retried up to three total attempts, while deterministic authorization or hash failures are not blindly retried. The UI offers recovery using the original body and successful transaction hash without sending the financial transaction again. Unsaved text exists only in page memory; users must keep a copy until saving is confirmed. See the [save sequence](../diagrams/text-save.png).

Public titles and longer project descriptions are metadata, without an on-chain integrity commitment. Changes to those fields should not be described as cryptographically immutable agreements.

### 4.3 Authentication and privacy

Connecting a wallet exposes its address to the frontend; private access additionally requires a personal-sign challenge. The challenge includes origin, chain, nonce and expiry, with a five-minute challenge lifetime and one-hour wallet session. The API verifies the EOA signer and compares it with the current contract participants. Only the client may update project metadata; the client, freelancer and arbitrator may read the stored private bodies. Another logged-in wallet is insufficient.

Bodies are stored as plain text in the running environment's `backend/instance/escrow.db`, which is excluded from Git. The API restricts reads to project participants; operators with direct database-file access can still read the bodies. Original text requires persistent database storage and backups because it cannot be reconstructed from an on-chain hash.

Participant checks govern reads through the application. When saving work, revision reasons or evidence, the backend sends the UTF-8 bytes as hexadecimal to the primary RPC provider's `web3_sha3` method. The provider can recover the text. For sensitive projects, the backend could compute Keccak-256 locally and obtain only receipts and chain state from the provider.

### 4.4 Small-scale synchronization

Details and role checks read current contract state via RPC. Lists and overview charts reuse a ten-second SQLite snapshot. Refresh requests an update. During a concurrent refresh, the API can return a saved snapshot marked stale. Activity uses persisted verified events, checking for new events on demand at most once per twenty seconds unless refreshed. Scanning starts at the Registry deployment block in chunks of at most 1,000 blocks, splitting queries further when the provider requires it, and re-scans the trailing twelve blocks. Each completed chunk and cursor are committed together; interrupted catch-up retains progress and serves saved history.

This avoids repeated full-history reads and an always-running indexing worker. A separate historical RPC can be configured when the ordinary provider cannot serve suitable log ranges. Saved summaries/history may be returned with stale information on transient failures; a fresh deployment without cached data can still return HTTP 503. Receipt availability and provider limits can delay display. These intervals are application policies, not guaranteed response-time bounds. The design is proportionate to a small course dataset, with limited reorganization handling and no claim of production-grade eventual consistency.

### 4.5 API access and data sources

| Endpoint | Source and access |
|---|---|
| `GET /api/projects/{id}` | Public project and milestone state at one block, with the title from SQLite |
| `GET /api/transactions` | Public stored events with `readBlock` and `stale` indicating synchronization progress |
| `GET / PUT /api/projects/{id}/metadata` | Participants can read. Only the client can change the title and project description |
| `GET / POST /api/content` | Participants can read. Only the author matching the event can save the text |

Suppose a freelancer loses the connection after a successful submission. On a save retry, the API identifies the event by transaction hash and log index. If the record already exists, it returns that record. The freelancer can recover without creating another submission or signing another delivery transaction.

## 5. Mobile interface and usability

![Mobile interface wireframes](../diagrams/mobile-ui.svg)

*Figure 5. Mobile layouts for the overview, project details and dispute review.*

Bottom navigation exposes Home, Projects, Create and Activity. The dashboard summarizes global projects and fund allocation; it is not a personal profit chart. Projects supports filtering, pagination and a create shortcut in the empty state. The creation wizard separates participants and deadline, milestone input, and final review. The demo uses Home page and Product page at 0.01 ETH each.

Project details separate financial facts, participants, private context, milestone submissions and available actions. A current submission is distinct from a revision request and earlier versions. Long hashes stay on one line with a shortened display and full-value copying. Verification sits beside the relevant text. Main transactions use prominent actions, utilities use quieter styling, and destructive or dispute actions have distinct emphasis. Actions are visible without hover, which matters on touch screens.

Dates and picker labels are English with a 24-hour clock. Displayed times use the viewer's local timezone; contract comparisons use block timestamps. A read-block indicator and explicit refresh explain freshness, while compact cards and distinct sections reduce mobile reading effort.

## 6. Scenario evaluation and impact

### 6.1 How much can the freelancer collect before final acceptance?

Section 1.5 uses the equal prices in the demonstration. This test uses unequal prices so it can detect an implementation that simply divides the deposit in half. Such a bug would credit 150 wei on first approval instead of the agreed 100 wei.

Consider a fixed-price agreement with a single payment due on final acceptance. While the second item remains contested, no separate payment falls due for the first. This contractual assumption provides a baseline. The Ganache scenario assigns 100 and 200 wei to two items funded by one deposit. All figures below measure principal in wei and exclude network fees.

| Checkpoint | Freelancer credit | Unresolved | Observation |
|---|---:|---:|---|
| Deposit accepted | 0 | 300 | A 299 wei payment failed |
| First item approved after revision | 100 | 200 | First amount available |
| Arbitrator awards the second item to the freelancer | 300 | 0 | Both credits accumulate |
| Freelancer withdraws | 0 | 0 | Accounting clears and a second withdrawal fails |

After the first approval, 33.3% of principal (100/300) was withdrawable, compared with 0% under the assumed single-payment agreement. The gain depends on the first item's price. The test checked the intermediate credit and withdrew after arbitration. The mobile demonstration takes a different branch with two 0.01 ETH items and a ruling for the client on the second.

### 6.2 What happens when delivery or arbitration fails?

| Scenario | Method | Observed outcome |
|---|---|---|
| No delivery by expiry | Advance chain time, attempt first submission and request a refund | Late submission rejected and 500/500 wei credited to the client |
| Arbitrator inactive | A party invokes the split once eligible | Client 51 wei, freelancer 50 wei, unallocated 0/101 wei |
| Competing settlements | Retry the split and ruling after timeout settlement | Both rejected and the original allocation preserved |

The client can recover an undelivered item's price. Submission removes that refund route. The timeout rule gives parties a way to allocate funds without a responsive arbitrator. A fixed split cannot measure the work actually performed and may disadvantage the party that fulfilled more of the agreement.

### 6.3 Network cost of reading project details

A detail read selects a block, checks the project ID and retrieves the project, then fetches its milestones. Batching the ID check with project retrieval reduced the normal path from four HTTP round trips to three, a 25% reduction. Backend tests verify the request count and common block. Frontend tests show that two simultaneous identical reads share one request and a later refresh issues a new one.

Two direct runs of `python check_rpc.py --project 1` used the same Alchemy Sepolia hostname. The local run completed in 0.22 seconds. On the Hangzhou cloud host, the first two rounds took 2.91 and 9.66 seconds. The 12-second budget had expired before the third round could start, and the run ended after 12.58 seconds. These observations expose an availability risk. They cannot establish the cause or average latency, and fewer round trips do not guarantee a faster response. After the cloud deployment switched project reads to Chainstack, the operator observed shorter waits. Repeated measurements under comparable conditions would be needed to quantify the improvement.

The [testing report](testing-report.md) describes three contract scenarios, 38 backend tests and two frontend request tests. These scenarios quantify access to funds under specific rules. Measuring real collection times and mobile usability would require observing users performing comparable tasks and recording elapsed time, failed attempts and wallet confirmations.

### 6.4 What scales with the number of projects?

A detail read covers at most ten milestones. The list takes a different path. It refreshes the entire snapshot before filtering and pagination. With 100 projects, a full refresh would batch 100 project reads even if the first page displayed only ten. The ten-second cache reduces refresh frequency, while the work per refresh still grows with project count. If provider batch limits become a constraint, smaller batches are a first step. A larger deployment could refresh only projects affected by events.

### 6.5 What does a dispute cost the participants?

After submission, direct approval takes one transaction from the client. In the contested scenario, the client opens a case, each party submits one statement and the arbitrator rules. That requires four signed transactions across three wallets. Both paths exclude the original submission and subsequent withdrawal.

On Ganache, approval used 76,752 gas. Opening a dispute used 139,382 gas, the first evidence submission used 87,558 and the ruling used 84,906. The test records one receipt per function. Using the first evidence cost for both submissions gives an estimated 399,404 gas for the four calls, about 5.2 times the approval cost.

The extra transactions matter most for low-value work. Even the arbitrator needs ETH to submit a ruling. Each sender’s fee depends on gas used and the effective gas price [5]. The local build used Solidity 0.8.34 with optimization enabled for 200 runs and the Shanghai EVM. Sepolia uses different compiler settings, so these figures illustrate the trade-off rather than predict a live fee.

## 7. Deployment and practical constraints

### 7.1 Hosting and data retention

The [Smart Contract Deployment Details](smart-contract-deployment-details.md) record Remix, compiler settings, addresses and initialization. [Setup Instructions](setup-instructions.md) cover configuration, local startup, Nginx cloud hosting and SQLite. Frontend and backend use the same contract set; `HISTORY_FROM_BLOCK` establishes the event-scan starting point. The backend reads Sepolia through HTTPS RPC, while users send transactions through MetaMask.

SQLite is adequate for a small, single-application deployment with modest writes. The operator should persist and back it up, keep database files out of Git, and keep secrets outside the repository. Multi-host writes, high-volume indexing and private customer documents would require a revised operational design.

### 7.2 Limits on real-world adoption

Sepolia ETH has no intended commercial payment role in this prototype. A real service would need analysis of asset volatility, custody and dispute obligations, jurisdiction, data retention and user support before handling real value. Public addresses and events can expose working relationships even if bodies are access-controlled. An arbitrator can be biased; a timeout split bounds inactivity but does not establish a fair outcome in every dispute. Key loss and malicious external artifact links remain user risks. The project does not claim to solve those issues.

## 8. Conclusion

Milestone pricing determines how much money remains exposed to a disagreement. In the two-item scenario, approval of the first item left only 200 wei subject to the second decision. The client commits the entire budget upfront and the freelancer must still initiate withdrawal. This trade-off is most useful when both parties can agree on item prices, acceptance criteria and an arbitrator before work starts.

## References

[1] New York City Department of Consumer and Worker Protection. [DCWP Announces Settlement With BuzzFeed Over Late Payments to Freelancers](https://www.nyc.gov/site/dca/news/017-25/dcwp-settlement-buzzfeed-late-payments-freelancers). June 5, 2025.

[2] World Bank. [Working Without Borders: The Promise and Peril of Online Gig Work](https://thedocs.worldbank.org/en/doc/072814bbbb56aebd4db387154c3df3a5-0460012023/overview-english-working-without-boarders-online-gig-work). Overview, 2023.

[3] Upwork Help. [How Fixed-Price Payment Protection Works for Freelancers](https://support.upwork.com/hc/en-us/articles/211063748-How-Fixed-Price-Payment-Protection-works-for-freelancers-on-Upwork).

[4] Solidity documentation. [Common Patterns: Withdrawal from Contracts](https://docs.soliditylang.org/en/latest/common-patterns.html#withdrawal-from-contracts).

[5] Ethereum.org. [Ethereum Gas and Fees: Technical Overview](https://ethereum.org/en/developers/docs/gas/).
