# Blockers — Phase 2, overnight run (2026-12-01)

Everything in this file requires the user, the TapeOut team, or another third party to act. Every
other task in scope has been finished or is explicitly unblockable and recorded here instead of
worked around. Full technical detail for each is in the linked report; this file states only what
is blocked, the exact ask, who can unblock it, and what continued without it.

---

## Blocker 1 — 0.11 BEM needed to create our own Noema processor (`createCPU`)

**What's blocked:** Creating a dedicated "Noema" processor via `createCPU("Noema", "NOEMA",
"Noema Economic Objects evaluated by deterministic TapeOut circuits", 100000, 0)`, which needs a
`0.1 BEM` deploy fee, plus `0.01 BEM` to mint 2 Transistors on the new processor's own (uncapped)
Transistors contract. Total: **exactly 0.11 BEM.**

**Exact amount / address / call:**
- Destination: publishing wallet `0xD8E03769d8620af7a11f485C48FC076Fc15cbf46` (X Layer, chain 196)
- Amount: `11,000,000` BEM base units (8 decimals) = `0.11 BEM`
- BEM token contract: `0x60e62efa9405d6873c5deabd4e6cc91c25363952`
- Call a holder would make: `transfer(0xD8E03769d8620af7a11f485C48FC076Fc15cbf46, 11000000)`

**Who can unblock it:** The user (by sending 0.11 BEM, or by buying it — BEM is not a token this
wallet is authorized to purchase on its own), or the TapeOut team / BEM holder (the deployer
`0x571d447f4f24688ec35ccf07f1d6993655f6af15` holds 417.6 BEM, confirmed live). Every free/onchain
route (airdrop, mining, faucet, cross-chain-from-BNB, DEX) was checked and found not to exist or
not to be authorized — see `phase2/create-processor/CREATE-PROCESSOR.md` §6 for the full,
route-by-route evidence.

**What continued without it:** The entire `createCPU` mechanism, exact costs, and a full
simulated dry run (on real, already-deployed processors used as stand-ins) were completed and
written up in `phase2/create-processor/CREATE-PROCESSOR.md`. Nothing about this path is
unverified — only the funding step is missing.

---

## Blocker 2 — 2 Transistors id 0 needed to publish on the evaluation processor (fallback route)

**What's blocked:** Publishing the AND circuit via `tapeout()` directly on the already-deployed
evaluation processor `0x839bdd6fa7a66416a609a735e11de5411b98574e`, which needs 2 of its Transistors
contract's id-0 tokens. Minting new ones is impossible: that contract's `supplyCap() ==
minted() == 100,000` (fully minted out), confirmed live.

**Exact amount / address / call:**
- Destination: publishing wallet `0xD8E03769d8620af7a11f485C48FC076Fc15cbf46` (X Layer, chain 196)
- Amount: exactly 2 of token id `0`
- Transistors contract (ERC-1155): `0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D`
- Call a holder would make:
  `safeTransferFrom(<holder>, 0xD8E03769d8620af7a11f485C48FC076Fc15cbf46, 0, 2, 0x)`
  (simulated OK, ~66,118 gas, paid by the sender)

**Who can unblock it:** The TapeOut team, or the deployer `0x571d447f4f24688ec35ccf07f1d6993655f6af15`
(holds 99,989 of id 0, confirmed live), or the user if they hold any. The draft ask is ready to send
verbatim: `phase2/publish/ASK-TAPEOUT-TEAM.md`.

**What continued without it:** The entire fee mechanism (`TAPEOUT_FEE` = 0.0013 OKB exact), the
transistor-burn mechanism (ERC-1155, id 0, amount = top-level gate count), the dedicated publishing
wallet, and a full end-to-end simulated dry run (succeeds, returns circuitId 107 as of the last
check) are all done and recorded in `phase2/fee-resolution/FEE-RESOLUTION.md`,
`phase2/token-chase/TOKEN-CHASE.md`, and `phase2/publish/PUBLISH.md`. The wallet already holds
enough OKB (0.0025) for the fee and gas. Sending `tapeout()` the moment either Blocker 1 or
Blocker 2 clears is a single prepared, simulated, ready-to-sign transaction.

**Note:** Blockers 1 and 2 are two independent routes to the same outcome (a published, correct
Noema AND circuit). Only one needs to clear. Whichever is easier for whoever can act (a plain BEM
transfer, or a plain Transistors transfer) unblocks publishing; the other can then be dropped.

---

## Blocker 3 — Factory / processor not sealed (informational, not actionable by anyone right now)

**What's blocked:** Nothing in this phase directly, but it is a standing caveat on every circuit
published on any TapeOut processor, including a future Noema one. TAP-02 §3 note and TAP-10's Seal
Status both state the processor factory is **not sealed** on any chain as of the last read
(`isSealed() == 0`), so a stored netlist's *evaluation* could in principle change if the circuit
implementation behind the beacon is upgraded (TAP-02 §3's own "[Open: until the factory is sealed]"
caveat).

**Exact amount / address / call:** None — this is not something money or a signature from this
phase's actors can fix. It requires the TapeOut protocol owner to seal the factory
(`0x1f09DAeFA827f02CBb40967cc91b259763760761` on X Layer, owner `0xb3d85b42a045c1a88d800cad0f55d2566a4d3138`).

**Who can unblock it:** The TapeOut protocol owner/multisig only. Not the user, not this phase.

**What continued without it:** This is already handled the way Phase 2 and Phase 0 planned for:
Factory provenance stays labeled **WAIVED, not PASS** in every artifact that touches it
(`phase2/PHASE2.md`, `tapeout/qa/tapeout-integrity.json`), and no claim in this phase asserts the
published circuit's behavior is immutable. No further action is possible or needed from this run.

---

## Summary: what Phase 3 can start on right now, with no blockers

1. **Capsule v3** (planned since Phase 0 §3): bind whichever circuit eventually gets published
   (via Blocker 1 or Blocker 2, whichever clears first) into an Evidence Capsule, continuing to
   state factory provenance as WAIVED not PASS.
2. **The Accelerate submission draft**: the product description, target users, revenue model, and
   "why TapeOut" sections can be written now — they do not depend on which blocker clears, since
   both routes end at the same circuit behavior (AND, matching the mandate) and the same kind of
   submission (processor contract address + circuit ID). Only the two addresses in the submission
   form differ depending on which route is used.
3. **`createCPU`-path tooling**: if Blocker 1 clears, the 5-transaction sequence in
   `phase2/create-processor/CREATE-PROCESSOR.md` §4 is fully specified and gas-estimated — it can
   be scripted and signed immediately, no further research needed.
4. **Evaluation-processor path tooling**: if Blocker 2 clears, the single `tapeout()` transaction
   in `phase2/publish/PUBLISH.md` §4 is fully specified, simulated, and ready to sign immediately.

Nothing else in the task's scope was skipped; every step not listed above as blocked was completed
this session.

---

## Update 2026-12-07 ~05:52 WAT — Jason's correction verified: "we can deploy/mint our own transistors and hold some"

**Verdict: CORRECT as mechanism, with a cost clarification. It does not clear B1 or B2 — it IS B1,
and it opens a cheaper third route.**

Live re-read, X Layer chain 196, `rpc.xlayer.tech`, block **77,849,973** (2026-12-07T04:50:08Z),
plus a mint simulation at block 77,850,021. No signing, broadcast, or spend; all `eth_call` only.

### What was verified live

1. **`createCPU` deploys a fresh Transistors contract per processor.** Factory
   `0x1f09DAeFA827f02CBb40967cc91b259763760761`: `deployFee() == 10,000,000` base units
   (**0.1 BEM**), `protocolFee() == 1,000,000` base units (**0.01 BEM**), `cpuCount() == 495`
   (was 467 on 2026-12-01 — 28 new processors since), `isSealed() == 0` still. A fresh
   processor's Transistors starts at `minted() == 0` against the creator-chosen `supplyCap`
   (Darwin precedent, live: supplyCap 1,000,000, minted 20,350, mintPrice 0).
2. **`mint` is open to any caller — no access control.** `mint(0, 2)` from the publishing wallet
   on Darwin's Transistors `0x70154796718422206e153ddc1913a2e597384b59` reverts ONLY with custom
   error `0xfb8f41b2`, requiring exactly `1,000,000` BEM base units (0.01 BEM) via
   `transferFrom` to the Transistors contract — no owner/creator/allowlist revert. With BEM
   balance + allowance overridden (stateDiff simulation, 2026-12-01 and re-checked), the same
   call succeeds. Minted tokens land in the minter's balance ("hold some"): Darwin's creator
   `0x0b1867f2f78adbc77d6efedb58d7a46533d5484c` holds **9,800** id-0 of 20,350 minted
   (block 77,850,044); the evaluation-processor deployer holds **78,792** of 100,000
   (down from 99,989 at block 77,374,023 — ~21k distributed since 2026-12-01).
3. **The evaluation processor's Transistors is a different contract and is still capped out.**
   `0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D`: `minted() == supplyCap() == 100,000`;
   `mint(0, 2)` reverts `"supply cap"` live. Our own Transistors cannot be burned by the
   evaluation processor's `tapeout()` — it burns its own contract's id 0 only.

### Cost, precisely

| Route | BEM needed | OKB needed | What it buys |
|---|---|---|---|
| **B1 — own processor** (`createCPU` + `mint(0,2)` + `tapeout`) | **0.11 BEM** (0.1 deploy + 0.01 protocolFee) | 0.0013 fee + gas | Fresh Noema processor + its own uncapped Transistors; circuitId 1 (first on that processor) |
| **B2 — evaluation processor** (transfer 2 id-0 + `tapeout`) | 0 | 0.0013 fee + gas | Circuit on the shared processor; expected circuitId 107 (do not assume) |
| **B3 (new) — mint on an existing processor, e.g. Darwin** (`mint(0,2)` + `tapeout`) | **0.01 BEM** (protocolFee only, mintPrice 0) | 0.0013 fee + gas | 2 Darwin Transistors held by us, then a circuit on Darwin; `nextId()` is **14** now (was 10 on 2026-12-01), so expected circuitId 14 (do not assume) |

### What this does and does not clear

- **B1: NOT cleared.** The deploy/mint-our-own mechanism IS B1 — it still needs 0.11 BEM from
  a holder (wallet BEM is still 0, re-read live). Jason's correction is about the mechanism
  being available to us, not about the funding being available.
- **B2: NOT cleared.** Our own Transistors are a different contract from the evaluation
  processor's capped-out one; they cannot satisfy its burn.
- **B3 is a new, cheaper ask:** 0.01 BEM instead of 0.11 BEM, if Jason would rather ask a holder
  for 0.01 BEM and publish on Darwin (a real TapeOut processor on X Layer; entry requires only
  processor address + circuit ID, per `CREATE-PROCESSOR.md` §5). It still needs a holder
  transfer — 0.01 BEM is not obtainable permissionless by this wallet (same §6 routes).
  Recorded as a third route, not as a cleared blocker.

Side note: the evaluation contract's `protocolFee()` reads `660,000,000,000,000`
(0.00066 OKB) while Darwin's reads `1,000,000` BEM base units — different contract versions
measure the fee in different units; irrelevant while the eval contract is capped out, and the
0.01 BEM figure for our own / Darwin mint is the live BEM-denominated one.
