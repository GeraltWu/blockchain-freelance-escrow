# Testing Report

[中文版](../zh/testing-report.md) · SC6106 · 17 December 2026

## 1. Test summary

Testing covers creation, acceptance, funding, delivery, revision, approval, disputes, refunds and withdrawals, together with backend reads, text permissions and history. All executed automated tests pass, as do frontend static checks and the production build.

| Area | Method | Result |
|---|---|---|
| Smart contracts | Node.js test runner, Solidity compiler and Ganache local chain | All 3 integration scenarios pass |
| Backend | Python unittest and Flask test client | All 38 tests pass |
| Frontend requests | Node.js test runner | 2 passed |
| Frontend static checks | ESLint | Pass |
| Frontend production build | Vite | Pass |

Each row below groups related assertions. The two frontend tests exercise request handling. Device interaction is covered separately in the manual guide.

## 2. Smart contract test cases

The following cases are included in the three integration scenarios, covering fourteen business transaction types and key rejection paths.

| ID | Test case | Expected outcome | Result |
|---|---|---|---|
| C01 | Create a project with multiple milestones | Creation succeeds and supports acceptance and funding | Pass |
| C02 | Assigned freelancer and another address attempt acceptance | Freelancer succeeds; other address is rejected | Pass |
| C03 | Fund with incorrect and exact totals | Incorrect value rejected; exact value escrowed | Pass |
| C04 | Submit work, request a revision and resubmit | All three operations complete and review can continue | Pass |
| C05 | Approve a milestone | 100 of 300 wei credited to the freelancer | Pass |
| C06 | Open a dispute, submit both parties' evidence and rule | Award to freelancer raises total credit to 300 wei | Pass |
| C07 | Rule before evidence conditions or from another address | Operation rejected | Pass |
| C08 | Withdraw, then attempt withdrawal again | First succeeds; repeated withdrawal rejected | Pass |
| C09 | Cancel an unfunded project and attempt acceptance | Cancellation succeeds; later acceptance rejected | Pass |
| C10 | First submission after expiry and pending-work refund | Late submission rejected; client credited and able to withdraw | Pass |
| C11 | Invoke timeout too early or as an outsider | Operation rejected | Pass |
| C12 | Split an odd amount after arbitrator timeout | 101 wei becomes client 51 / freelancer 50; both can withdraw | Pass |
| C13 | Settle or rule again after timeout settlement | Operation rejected; case and milestone remain terminal | Pass |
| C14 | Check accounting after financial operations | Contract balance matches accountedWei in test scenarios; zero after final withdrawal | Pass |

## 3. Backend and frontend test cases

| ID | Test case | Expected outcome | Result |
|---|---|---|---|
| B01 | Decode contract data and read one consistent block | Correct project, milestone and block data | Pass |
| B02 | Filter/paginate projects and summarize overview | Correct project results and aggregates | Pass |
| B03 | Invalid input and unknown project | Appropriate error response | Pass |
| B04 | Wallet login and metadata permissions | Participant access enforced; client can edit metadata | Pass |
| B05 | Match body to transaction, role and hash | Valid original accepted; mismatched data rejected | Pass |
| B06 | Link evidence to case, project and milestone | Only correctly linked evidence accepted | Pass |
| B07 | Isolate different contract deployments | Metadata from another deployment is excluded | Pass |
| B08 | Decode events, history cursor and timeout amounts | Correct transaction history and amounts | Pass |
| B09 | Reuse cache and handle transient RPC failure | Summary reused; saved data returned during temporary failure | Pass |
| B10 | RPC rate limits, certificate checks and error logging | Retries follow policy; certificate validation retained; sensitive endpoint details hidden | Pass |
| B11 | History catch-up after a long idle period | Read chunks of at most 1,000 blocks and split provider-limited queries | Pass |
| B12 | History RPC errors or invalid data | Saved history remains readable and is marked stale | Pass |
| B13 | Retry after interrupted history catch-up | Completed chunks/cursor retained; resume without duplicate records | Pass |
| B14 | Batched project detail | Three RPC rounds at one block, with missing IDs distinguished from provider errors | Pass |
| B15 | Exhausted read budget | Socket timeout respects remaining time and no further request starts | Pass |
| B16 | Concurrent list refresh | Serve a saved snapshot when available and avoid duplicate slow reads on a cold start | Pass |
| B17 | Timing and slow requests | Server-Timing returned and query contents omitted from logs | Pass |
| F01 | Concurrent reads of the same project | Share one request and allow a new read after completion | Pass |
| F02 | Initial request fails | Clear the failed request and allow a successful retry | Pass |
| F03 | Frontend static checks | ESLint completes successfully | Pass |
| F04 | Frontend production build | Production assets generated successfully | Pass |

Backend automation uses mocked RPC and an isolated test database. Detailed manual steps are in the [mobile functional test guide](../manual-test-guide.md).

## 4. How automated contract testing works

The suite is in [`contracts/tests/escrow.test.mjs`](../../../contracts/tests/escrow.test.mjs). It compiles the three Solidity files with `solc`, deploys Registry, Core and Manager to an in-memory Ganache chain, and uses ethers.js to simulate the client, freelancer, arbitrator and an unrelated account.

The three scenarios cover the complete business workflow, cancellation/expired refunds, and arbitrator timeout settlement. Tests send transactions, wait for receipts and assert state, credits, accounting and rejected operations. Time-dependent cases advance the local chain clock, avoiding real multi-day waits.

From `contracts/`, run:

```bash
npm install
npm test
```

These tests are independent of the Remix/Sepolia deployment and need no RPC endpoint, wallet private key or test ETH. Local compilation uses Solidity 0.8.34, optimizer 200 runs and Shanghai EVM. Output includes gas measurements for fourteen business transaction types as local reference; Sepolia uses different settings, as explained in [gas analysis](../gas-analysis.md).

From `backend/`, run:

```bash
python -m unittest discover -s tests -v
```

From `frontend/`, run:

```bash
npm test
npm run lint
npm run build
```

## 5. Command-line results

### 5.1 Contract tests and gas usage

All three integration scenarios passed on Ganache. The table shows gas usage for 14 transaction types on the local chain.

![Contract tests and gas usage](../diagrams/contract-test.png)

### 5.2 Backend tests

All 38 tests passed in 0.399 seconds. The output shows the final RPC and cache checks alongside the suite summary.

![Backend tests](../diagrams/backend-test.png)

### 5.3 Frontend production build

Vite completed the build in 6.97 seconds. The minified main JavaScript bundle was 784.68 kB, triggering a size warning above 500 kB.

![Frontend production build](../diagrams/frontend-build.png)

### 5.4 Frontend request tests

Both tests passed. They cover sharing concurrent reads and retrying a failed request.

![Frontend request tests](../diagrams/frontend-test.png)
