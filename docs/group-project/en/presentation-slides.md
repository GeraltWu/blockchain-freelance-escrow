# Presentation Slides (Markdown)

[中文版](../zh/presentation-slides.md) · SC6106 · Freelance Escrow

## Slide 1 — Freelance Escrow

**Mobile milestone payments with an explicit dispute path**

- Client reserves payment; freelancer delivers in parts.
- Each milestone has a visible financial outcome.
- Ethereum Sepolia · React · Flask · SQLite.

Application: <https://escrow.wuziran.fun/>\
Team: Wu Ziyuan, Sun Haoyang, Yang Mingyang, Fang Xiaomin, Huang Kunlei, Cai Bingyi.

Speaker cue: Introduce the fixed-scope freelance scenario and the financial problem, then state what the prototype makes possible.

## Slide 2 — The client accepts one page and contests the other

- A single payment on final acceptance keeps the home page unpaid.
- Paying in full upfront leaves the client exposed if the product page never arrives.
- Can the accepted item be paid while the second remains under review?

Speaker cue: A [2025 New York City settlement](https://www.nyc.gov/site/dca/news/017-25/dcwp-settlement-buzzfeed-late-payments-freelancers) secured over $45,000 in relief for 16 freelancers over late payment. Use the case to introduce the risk of waiting for payment.

## Slide 3 — One deposit, two independent outcomes

The parties agree on two pages and choose an arbitrator. After acceptance, the client deposits **0.02 ETH**.

| Deliverable | Review | Available to withdraw |
|---|---|---|
| Home page | Approved after one revision | Freelancer · 0.01 ETH |
| Product page | Arbitrator awards a refund after evidence | Client · 0.01 ETH |

Speaker cue: Only half the deposit remains at stake in the product page dispute. The freelancer can withdraw the approved amount before arbitration finishes.

## Slide 4 — Who can move the deposit?

![System architecture](../diagrams/architecture.svg)

- Users confirm transactions in MetaMask and keep their keys in the wallet.
- Three contracts handle registration, escrow and dispute resolution.
- The backend reads contract state. A database edit cannot redirect funds.

Speaker cue: Trace two paths through the diagram. Approval sends a wallet transaction to the contract. Opening the project list sends a read request to the API.

## Slide 5 — What happens if the parties disagree?

| Timing | Available action |
|---|---|
| First three days of a dispute | Each party can submit up to three evidence statements |
| Both sides have submitted evidence or the period has ended | The arbitrator can award the full amount to one side |
| Seven days after evidence closes, if still open | Either party can request an equal split |

The first successful settlement determines the allocation. Recipients withdraw separately.

Speaker cue: A timeout requires a transaction. For 101 wei, the client receives 51 and the freelancer 50. If the arbitrator settles first, the split can no longer execute.

## Slide 6 — What if the transaction succeeds but saving fails?

1. The submission transaction records a hash on-chain.
2. The author signs in. The backend checks the receipt, sender and text hash.
3. The author can retry with the exact text and transaction hash without sending another transaction.

Speaker cue: A hash can confirm a match but cannot reconstruct missing text. Keep a copy until the application confirms that it saved the original.

## Slide 7 — How much becomes available after one approval?

| Local contract scenario | Financial result |
|---|---|
| First item approved | 100/300 wei available, 200 wei pending |
| First delivery missed | Client recovers all 500 wei |
| A party invokes timeout settlement | Client 51 wei, freelancer 50 wei |

All 3 contract scenarios, 38 backend tests and 2 frontend request tests passed.

Speaker cue: The demo uses equal prices. The test uses 100 and 200 wei so an incorrect equal split would be easy to spot. Approval makes exactly one third available.

## Slide 8 — When milestone escrow fits

- Both parties can agree on item prices, acceptance criteria and an arbitrator upfront.
- The client reserves the whole budget and the freelancer can withdraw in stages.
- Arbitration requires judgement. An equal split may poorly reflect work performed.
- RPC latency can delay status updates. Original text needs an operator backup.

Speaker cue: Close by asking whether both parties can commit to the budget, review terms and dispute process before work starts.

[Freelance Escrow](https://escrow.wuziran.fun/) · [GitHub](https://github.com/GeraltWu/blockchain-freelance-escrow)
