# User Manual

[中文版](../zh/user-manual.md) · Application: <https://escrow.wuziran.fun/>

## 1. Before starting

Use a mobile browser with MetaMask support, such as MetaMask's in-app browser. Select Ethereum Sepolia and keep test ETH for transaction fees. Financial actions require an on-chain confirmation; reading public project information does not require a private-content login.

The client, freelancer and arbitrator must use three different addresses within a project. After switching wallets, check the address at the top and your role in the project. Private text may require a new login signature.

Home shows global project statistics and recent activity. Projects lists and filters projects. Create opens the creation wizard. Activity shows verified event history. Refresh is the circular-arrow icon; it does not submit a payment transaction.

**Check visibility before typing.** The project name is public and allows up to 120 characters. Milestone descriptions are public on-chain and must each fit within 1–200 UTF-8 bytes. Some characters use multiple bytes. The optional project description allows up to 2,000 characters and is visible through the app only to participants.

Work statements, revision reasons and evidence allow up to 1,000 characters each. The server and primary RPC provider can access this text during saving. Keep passwords, private keys, confidential material and links containing access tokens out of these fields.

## 2. Create, accept and fund

1. As the client, open Create. Enter a project name, optional description, freelancer address, arbitrator address and future deadline. Check the addresses carefully; project participants cannot be changed after creation.
2. Continue to milestones. For the demo enter **Home page — 0.01 ETH** and **Product page — 0.01 ETH**. A project supports 1–10 milestones, each with a non-empty short description and positive amount.
3. Review the two milestones and total **0.02 ETH**, optionally estimate gas, then confirm creation in MetaMask. Wait for the receipt and the separate metadata-save result. Keep the text if saving is reported as unsuccessful.
4. The freelancer opens the project and accepts it. Acceptance does not transfer the project budget.
5. The client funds the accepted project before its deadline. The transaction deposits the exact full total, not just the first milestone. Confirm the project becomes FUNDED.

The client may cancel while the project is CREATED or ACCEPTED. Cancellation is unavailable after funding.

Before starting work, the freelancer should check that the project shows **FUNDED** and that the amount matches the agreement. Funding and first submission use the block timestamp. Leave time for wallet confirmation and inclusion in a block.

## 3. Deliver, revise and approve

The freelancer opens a PENDING milestone and submits a short work statement, such as `Home ready.`. A statement may include a link to the artifact. This application stores text; it is not a file-upload service. First submission must be before the project deadline.

The text hash goes on-chain. After mining, sign the wallet-login message if prompted so the original can be saved. Wait for **both transaction success and text-save confirmation**. A successful transaction alone does not mean the original is safely stored.

The client reads the current submission after unlocking private content. If needed, request the single allowed revision with a short reason, such as `Bigger button, please.`. The freelancer can resubmit, for example `Button updated.`; that authorized revision may be submitted after the original deadline. Earlier submissions remain distinguishable from the current one. A second revision request is not allowed.

Approving SUBMITTED work allocates that milestone's amount to freelancer credit. It does not directly transfer ETH to the freelancer's wallet. Other milestones can remain active.

For example, if the home page is approved while the product page remains under review, the freelancer can withdraw 0.01 ETH immediately. **Allocated** on Home already includes that amount before withdrawal. This figure covers all projects and includes refunds.

## 4. Withdraw and eligible refunds

Check **Your withdrawable credit** in project details. A credited client or freelancer can use the withdrawal action and confirm the transaction. Credits are project-specific and may combine several settled milestones. Transaction fees are separate from the credited amount.

After the project deadline, the client can refund a milestone that is still PENDING. Submitted work cannot be reclaimed merely because the deadline expired; review or dispute must be used. A refund also creates client credit, which requires a withdrawal.

COMPLETED means every milestone has been allocated to RELEASED, REFUNDED or SPLIT. It does not mean all work was accepted or every credit was withdrawn.

## 5. Disputes and evidence

1. Open the milestone's dispute action. The client can dispute SUBMITTED or REVISION_REQUESTED work. The freelancer can dispute a revision request immediately, but must wait seven days from the latest submission to dispute SUBMITTED work.
2. On the dispute page, each party may submit up to three evidence statements during the three-day evidence period. Each statement has its own transaction and original-text save. Use concise facts and relevant links.
3. The agreed arbitrator unlocks and reviews the available statements. After both sides have submitted at least one, or after the evidence deadline, the arbitrator can choose to pay the freelancer or refund the client. The whole milestone amount becomes the selected party's credit.
4. If still open seven days after the evidence deadline, either party can invoke timeout settlement. It splits the milestone equally into credits; an odd wei goes to the client. Nothing happens automatically at the deadline. An arbitrator can still rule before a timeout transaction succeeds; only the first successful settlement applies.
5. The credited party or parties withdraw from the project. The application has no appeal process or arbitrator replacement.

## 6. Private text, verification and recovery

**Connecting is not signing in.** Tap **Unlock with wallet** and sign the login message for the correct application origin. This sign-in is not a paid blockchain transaction. Only the project's client, freelancer and arbitrator can read private bodies through the API. Another signed-in account is not sufficient.

Hash values are shortened on screen. Use Copy for the full value; use Verify beside the relevant statement to compare its exact UTF-8 hash. Spaces, line breaks and characters matter. A match proves correspondence with the anchored text, not that the claim is true. Project titles and descriptions do not have this on-chain hash guarantee.

If a transaction succeeded but the original was not saved:

1. Keep its successful transaction hash and the exact original text.
2. Reconnect the author wallet and unlock the project.
3. Open **Save text from a past transaction**, paste the exact original and tx hash, and choose **Verify and save text**.
4. Check the save result and reload the page to confirm persistence. Do not repeat the contract transaction solely to save text.

Temporary failures already receive up to three save attempts. Leaving the page before saving can lose the in-memory draft; the blockchain hash cannot reconstruct the body. Originals stay in the application's database, which is excluded from Git and should be preserved and backed up by the operator.

## 7. History, refresh and common problems

Activity can be filtered by project and paginated. Open event details only when technical fields are needed. Home's recent activity is a short summary. List/dashboard data may reuse a ten-second snapshot; Activity checks for new events at most once per twenty seconds by default. Use Refresh to request current data, allowing for RPC/receipt availability.

| Situation | Action |
|---|---|
| Expected action absent | Check the connected address, network, project/milestone state and time condition |
| Wallet rejects or user cancels | Correct the reason and retry the intended action; verify whether a successful receipt already exists |
| Transaction succeeded, text missing | Use the original-text recovery process above |
| Balance unchanged after approval | Check withdrawable credit, then withdraw; approval is allocation |
| RPC unavailable / stale data | Retry Refresh after a short pause; the operator should run backend diagnostics |
| Private text denied | Sign in with a project participant, not another wallet; wrong-origin or expired sessions need a new login |
| Another redeployment has no old text | Confirm chain and contract addresses; old projects belong to their original deployment |

If the wallet confirms a transaction while the list still shows old data, check the receipt and refresh the project detail. A stale list alone is insufficient reason to send another payment.
