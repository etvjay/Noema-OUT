# Create-processor report — `createCPU()` on X Layer, and why it's blocked

**Status: mechanism fully resolved and simulated end-to-end; blocked on funding, same
category of blocker as the Transistors-on-the-evaluation-processor route in
`phase2/publish/PUBLISH.md`.** Everything below reuses the prior session's read-only
`eth_call`/`eth_estimateGas`/`eth_getStorageAt`/`eth_getCode` work in this directory
(`probe-factory.mjs`, `probe-bem.mjs`, `decode-createcpu-tx.mjs`, `simulate-createcpu.mjs`,
`probe-new-processor.mjs`, `simulate-tapeout-darwin.mjs`, `scan-processors.mjs`, and their
`-result.json` siblings) — none of it is redone, only interpreted and written up. **No signing,
broadcast, deploy, or spend occurred.**

---

## 1. How `createCPU()` works, confirmed live

- **Signature:** `createCPU(string name, string symbol, string description, uint256 supplyCap,
  uint256 mintPrice) returns (address)`, selector `0x47f9b5fd` — confirmed by hashing 7 candidate
  signatures and matching the real on-chain call (`decode-createcpu-tx.mjs`), then ABI-decoding a
  real `createCPU` transaction (`0xe752fd38fd3a7bfb39578382ee8f87c511c481ece6fce53041eb349d90c5ca79`,
  block 77,363,383, args `("Darwin", "DRWN", "Darwin: crypto and stock index baskets whose rules
  are circuits", 1000000, 0)`), called on the processor factory
  `0x1f09DAeFA827f02CBb40967cc91b259763760761`.
- **What it deploys, per call:** one new ERC-721 processor contract (a `Circuits` beacon proxy,
  identical implementation family to every other processor, including the evaluation processor)
  and one new, **dedicated** ERC-1155 `Transistors` beacon proxy wired to it
  (`transistors()`/`transistorsContract()` on the new processor both return the new Transistors
  address; `circuits()` on the new Transistors contract returns the new processor address — all
  confirmed live for the real `Darwin` processor, `probe-new-processor.mjs`). The new processor is
  appended to the factory's registry (`cpuAt(nextIndex)`, `isCPU()` true) — confirmed `cpuAt(466) ==
  Darwin`, `isCPU(Darwin) == true`.
- **Payment: 0.1 BEM, exact.** The real `createCPU` transaction's receipt shows a BEM `Transfer`
  event for exactly `10,000,000` base units (BEM has 8 decimals, confirmed via `decimals()`) from
  the caller to the protocol wallet `0x571d447f4f24688ec35ccf07f1d6993655f6af15` —
  **`0.1 BEM`**, matching the factory's live `deployFee()` getter exactly
  (`probe-factory-result.json`). This requires the caller to have pre-approved the factory for at
  least that amount (standard ERC-20 `transferFrom`): a zero-value, zero-allowance simulated call
  reverts with a custom error (selector `0xfb8f41b2`, carrying the spender and the required amount,
  `simulate-createcpu-result.json`'s `createCpu_baseline`); the identical call succeeds once the
  caller's BEM balance **and** allowance to the factory are both overridden to cover it
  (`createCpu_withBemOverrides`, returning the new processor + Transistors addresses). Gas:
  **750,255** (estimated under the same overrides).
- **The new processor's own Transistors economics are fixed at creation time, by two different
  parties:** the creator chooses `supplyCap` and `mintPrice` (arguments 4 and 5 of `createCPU`);
  the protocol fixes `protocolFee()` at a single global constant for every processor created since
  the 2026-11-08 factory upgrade (`tapeout/docs/RESEARCH_LEDGER.md`'s trace of
  `initializeV2(address,address,uint256,uint256)`, which wrote factory storage slots 3/4 to
  `10,000,000` / `1,000,000`). Confirmed live on two independent, unrelated real processors created
  after that upgrade — `Darwin` (`protocolFee() == 1,000,000`) and `Chess Arena`
  (`protocolFee() == 1,000,000`, `scan-processors-result.json`) — so this is a protocol-wide
  constant, not something a creator sets: **`protocolFee` = `1,000,000` base units = `0.01 BEM`** on
  every processor, regardless of the creator's chosen `supplyCap`/`mintPrice`.

## 2. Minting our own Transistors (`mint(uint256 id, uint256 amount)`)

- Selector confirmed in the new Transistors implementation's bytecode
  (`0x1b2ef1ca`, `probe-new-processor-result.json`/`simulate-tapeout-darwin-result.json`'s
  `implMatchedSelectors`).
- **Cost = `protocolFee` (0.01 BEM, paid via a second BEM `transferFrom`, this time to the
  Transistors contract) + the creator's own `mintPrice` in native OKB `msg.value`.** A baseline
  `mint(0, 2)` call with no BEM allowance/balance override reverts with the same
  `0xfb8f41b2`-style custom error, requiring exactly `1,000,000` BEM base units
  (`simulate-createcpu-result.json`'s `darwinMint_baseline`); it succeeds once BEM allowance and
  balance to the Transistors contract are overridden (`darwinMint_withBemOverrides`, gas
  **111,846**). Setting our own `mintPrice = 0` at `createCPU` time (as instructed) means no
  additional native-OKB cost here beyond the fixed `0.01 BEM` `protocolFee`.
- **Not capped, unlike the evaluation processor's Transistors contract.** A fresh processor's
  Transistors contract starts at `minted() == 0` against whatever `supplyCap` the creator chose
  (`100,000` per the task's instruction) — there is no pre-existing exhaustion problem here, unlike
  the evaluation processor's shared Transistors contract, whose `supplyCap() == minted() ==
  100,000` is already fully minted (`phase2/publish/PUBLISH.md` §3, reconfirmed, unchanged).

## 3. `tapeout()` on our own processor — identical mechanics, confirmed

- Same beacon implementation family as the evaluation processor (`Circuits.sol`/`NetlistVM.sol`),
  same `TAPEOUT_FEE` constant (`1,300,000,000,000,000` wei = 0.0013 OKB, read live off the real
  `Darwin` processor and matching the value already resolved in
  `phase2/fee-resolution/FEE-RESOLUTION.md` exactly), same AND netlist
  (`0x0000000200000300000004000004`, `nIn=2, nOut=1`, from `phase2/and-circuit-netlist.json`).
- Simulated end-to-end on the real `Darwin` processor as a stand-in (its own storage layout is
  identical to what our processor would have): a baseline `tapeout()` call from the publishing
  wallet, with the real `TAPEOUT_FEE` as `msg.value` but no Transistors balance, reverts with the
  same `ERC1155InsufficientBalance`-style custom error identified in
  `phase2/token-chase/TOKEN-CHASE.md` (`simulate-tapeout-darwin-result.json`'s `tapeout_baseline`).
  Overriding the publishing wallet's balance of Darwin's own Transistors id 0 to `2` makes the call
  **succeed**, returning `circuitId = 10` (`Darwin`'s live `nextId()` at the time of the test) —
  gas **235,461**, the same order of magnitude as the evaluation-processor dry run in
  `phase2/publish/PUBLISH.md` §4.
- For our own `Noema` processor, this would be the **first** circuit ever taped out on it, so
  `nextId()` (currently `1` for any freshly created processor) is the expected `circuitId` — no
  race condition with other users' circuits landing first, unlike the shared evaluation processor.

## 4. Exact total cost, start to finish

| # | Call | Native cost | Gas (estimated) |
|---|---|---|---|
| 1 | `BEM.approve(factory, 10_000_000)` | — | ~46,000 (standard ERC-20 approve) |
| 2 | `factory.createCPU("Noema","NOEMA", description, 100000, 0)` | **0.1 BEM** | 750,255 |
| 3 | `BEM.approve(ourTransistors, 1_000_000)` | — | ~46,000 |
| 4 | `ourTransistors.mint(0, 2)` | **0.01 BEM** | 111,846 |
| 5 | `ourCPU.tapeout(ANDnetlist, 2, 1)` | **0.0013 OKB** (`TAPEOUT_FEE`, exact) | 235,461 |

**Total BEM needed: exactly `0.11 BEM`.** Total OKB needed: `0.0013` fee + gas for 5 transactions
(≈1,189,562 gas combined × ~0.02 gwei ≈ `0.0000238` OKB) ≈ `0.0013238` OKB — comfortably inside the
publishing wallet's existing `0.0025` OKB balance, **conditioned entirely on obtaining the 0.11 BEM**
(§6).

## 5. Does a circuit on our own processor count for TapeOut Accelerate? (checked, not assumed)

Read directly from `okx-tapeout-docs/01-tapeout-accelerate.md` (the official event page, fetched
2026-12-01), not inferred:

- **Entry requirement:** "Projects must build within the TapeOut ecosystem and either use TapeOut
  circuits, contracts, or onchain data on X Layer, or run on X Layer DeWEB."
- **Circuit-specific requirement:** "Circuit projects must submit the processor contract address
  and circuit ID."
- **FAQ, verbatim:** "Do I need to deploy my own processor? No. You may build using existing
  TapeOut processors, circuits and developer tools." — this says a new processor is **not
  required**, it does not say one is disallowed. "Must my project use X Layer? Yes. Your project
  must use TapeOut circuits, contracts or onchain data on X Layer and provide the relevant
  addresses."

**Conclusion: yes, it counts.** Nothing in the entry requirements, the FAQ, or TAP-10's definition
of a circuit (`(processor contract, circuit id)`, no restriction on who created the processor)
distinguishes a circuit on a newly created processor from one on an existing processor — both are
"TapeOut circuits... on X Layer" with a processor contract address and a circuit ID to submit. A
circuit on our own processor is exactly as eligible as one on the already-registered evaluation
processor; creating our own processor is a route to a valid submission, not a requirement, and not
a disqualifying detour.

## 6. What blocks this — chasing 0.11 BEM, every route checked

The publishing wallet (`0xD8E03769d8620af7a11f485C48FC076Fc15cbf46`) holds **0 BEM**. Every route
the task asked to check, using only on-chain reads and first-party sources:

| Route | Finding |
|---|---|
| **Airdrop** | No claim/airdrop function found. A full PUSH4-selector scan of BEM's bytecode (`probe-bem.mjs`, 24 candidate signatures) matched only `renounceOwnership()` and `transferOwnership(address)` — no `claim`, `airdrop`, `mint`, `buy`, `faucet`, or similar surface exists in the deployed contract at all (`probe-bem-result.json`'s `matchedSelectors`). |
| **Mining** | TAP-02 is the only first-party document mentioning anything mining-related ("Proof-of-Design mining"), and it is about proving circuit equivalence for review, not a token-reward mechanism — no BEM distribution is described anywhere in TAP-01, TAP-02, TAP-10, TAP-11, TAP-12, TAP-13, or TAP-21. No mining/reward mechanism for BEM exists in the read first-party corpus. |
| **Faucet** | Live-tried directly: a simulated `faucet()` call against BEM reverts (selector not even present in the bytecode — `probe-bem-result.json`'s `writeSimulations`). X Layer's own testnet faucet (`okx-tapeout-docs/09c-xlayer-getting-started.md`) dispenses OKB, not BEM, and this is X Layer **mainnet** (chain 196), not testnet, so a testnet faucet is inapplicable regardless. |
| **Cross-chain from BNB** | BEM exists on BNB Smart Chain at a different address (`0x5ce033B2bFCa3Af30b3e8C8457DeaF776A8b695a`, per TAP-11 §3.3) and `tapeout.net`'s legal notice mentions "a 1:1 BEM transfer between BNB Chain and X Layer" (`tapeout/docs/RESEARCH_LEDGER.md`), but (a) the publishing wallet holds 0 BEM on BNB either, so this would still need external funding first, just on a different chain, and (b) the task's scope explicitly restricts this wallet to X Layer only ("No other chain") — so this route is out of scope on its own terms even before considering funding. |
| **DEX** | No DEX pool for BEM is named in any first-party TapeOut document. Even if one existed, buying BEM with the wallet's OKB would not be an authorized spend: the task authorizes this wallet's OKB only for the `createCPU`/`tapeout` gas and the exact `TAPEOUT_FEE`, not for acquiring BEM by trade — so this route is excluded by the spending authorization itself, independent of whether a pool exists. |
| **Transfer from a holder** | The only route that actually works mechanically. The protocol wallet `0x571d447f4f24688ec35ccf07f1d6993655f6af15` (the same address `createCPU`'s BEM fee is paid **to**) and the deployer account hold large BEM balances (confirmed live in `phase2/create-processor/probe-bem-result.json`: deployer balance `417.64512395` BEM). A plain `transfer(0xD8E03769d8620af7a11f485C48FC076Fc15cbf46, 11_000_000)` (0.11 BEM, 8 decimals) from either would unblock this path immediately. **This requires a transfer from a party we do not control — recorded as Blocker 1 in `phase2/BLOCKERS.md`, not invented a way around.** |

**Conclusion: BEM is not obtainable by this wallet through any free or on-chain-permissionless
mechanism.** Every workable route requires either the user's funds (buying BEM) or a transfer from
an existing holder (the TapeOut team/deployer, or the user acting as an intermediary) — both are
explicitly the kind of step the task says to stop at and record as a blocker, not invent a route
around.

## 7. Comparison with the existing evaluation-processor route

This createCPU path and the evaluation-processor path in `phase2/publish/PUBLISH.md` are **two
independent ways to reach the same outcome** (a published, correct AND circuit, counted for
TapeOut Accelerate), and they are blocked on two different, non-overlapping assets:

| | Evaluation processor (`PUBLISH.md`) | Our own processor (this file) |
|---|---|---|
| Blocked on | 2 Transistors id 0 on the **already-minted-out** evaluation-processor Transistors contract (`0xbe0eeE42…`) — mint is closed (`supplyCap() == minted()`), so this can only come from a transfer | 0.11 BEM to self-mint 2 fresh Transistors on a **brand-new** Transistors contract with no cap problem |
| Who can unblock | A BEM/Transistors holder (deployer `0x571d447f…`) or the TapeOut team | Same deployer/protocol wallet (holds BEM too), or the user |
| Steps once funded | 1 transaction (`tapeout()`) | 5 transactions (2 approvals, `createCPU`, `mint`, `tapeout()`) |
| Extra risk | None beyond the single call | A brand-new processor needs its own `transistors()`/`circuits()` wiring verified post-creation (mechanically proven here via the live `Darwin`/`Chess Arena` precedents, not assumed) |

**Recommendation for Phase 3:** ask for whichever is easier for whoever unblocks it — either 2
Transistors directly on the evaluation processor (simpler, one transaction once received,
`ASK-TAPEOUT-TEAM.md`) or 0.11 BEM (five transactions, but a brand-new, uncapped processor with
room for every future Noema circuit, not just this one AND gate). Both are recorded as the same
blocker category (external funding) in `phase2/BLOCKERS.md`.

## 8. Evidence files reused in this report (not redone)

| File | Contents |
|---|---|
| `probe-factory.mjs` / `probe-factory-result.json` | Factory getters: `cpuCount`, `deployFee`, `protocolFee`, `MAX_*`, `bem()`, `owner`, `isSealed`; the real `createCPU` tx hash and calldata |
| `probe-bem.mjs` / `probe-bem-result.json` | BEM bytecode selector scan (24 guesses, only ownership functions matched), balances, failed mint/buy/claim/faucet simulations |
| `decode-createcpu-tx.mjs` / `decode-createcpu-tx-result.json` | Selector recovery, calldata decode, full receipt/logs of the real `createCPU` transaction |
| `simulate-createcpu.mjs` / `simulate-createcpu-result.json` | BEM balance/allowance storage-slot discovery; baseline-vs-override `createCPU` and `mint` simulations; gas estimates |
| `probe-new-processor.mjs` / `probe-new-processor-result.json` | Live reads of the real `Darwin` processor + its dedicated Transistors contract: wiring, economics, mint-cost sweep |
| `simulate-tapeout-darwin.mjs` / `simulate-tapeout-darwin-result.json` | Transistors balance storage-slot discovery; baseline-vs-override `tapeout()` simulation on `Darwin`; gas estimate; new-Transistors-implementation selector scan |
| `scan-processors.mjs` / `scan-processors-result.json` | Full factory scan (467 processors); `Chess Arena` cross-check confirming `protocolFee` is a protocol-wide constant, not creator-chosen |
| `estimate-approve-gas.mjs` | Gas estimates for the two BEM `approve()` calls (factory, our Transistors contract) |
