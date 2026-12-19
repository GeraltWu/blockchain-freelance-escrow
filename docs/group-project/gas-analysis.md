# Gas measurement and scope

The interface has an **Estimate gas** button before project creation and in transaction forms or confirmation dialogs. It calls the wallet provider's `estimateGas` for the exact contract method and arguments, then multiplies the gas units by the current fee quote. This is an estimate only: the wallet confirms the final fee, and the actual `gasUsed` is known after mining.

Run the contract tests from `contracts/` with `npm test`. They print a Markdown table of measured `gasUsed` for all 14 business transaction types on a local Ganache chain. The suite records one receipt per method. The measurements reflect local execution with Solidity 0.8.34, optimization enabled at 200 runs and Shanghai EVM. The Sepolia deployment uses the same compiler with optimization disabled and Osaka EVM. A deployed transaction's receipt supplies its own gas usage.

## Interpreting the measurements

The local timeout case used 116,986 gas for `resolveTimedOutDispute`. The arbitrated case used 84,906 gas for `resolveDispute`. These observations cover the settlement calls alone. A full dispute also involves opening a case, any evidence submissions and subsequent withdrawals. The timeout case credited two recipients, while the arbitrated case credited one. The scenarios differ in contract state as well as execution path.

Work, revision reasons and evidence use fixed-size hashes. Milestones are capped at ten per project. These choices limit storage and iteration per project. Measuring savings would require a comparable implementation using the same inputs and compiler configuration.
