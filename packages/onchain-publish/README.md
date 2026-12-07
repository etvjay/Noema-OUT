# Phase 2 — Noema on TapeOut: test both circuit paths, keep the best

**Status:** Both paths built, tested, and compared. Path A (publish our own AND circuit) is kept,
currently blocked at the write gate pending explicit user approval. Path B (adapt to the deployed
XOR circuit) is tested and rejected, with a brute-force proof that no legitimate encoding closes
the gap.

Factory provenance remains **WAIVED, not PASS**, scoped to factory provenance only
(`0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`). Evidence Capsule (any version) is a Noema/adapter
artifact, not an official TapeOut standard. Cambrian API and OKX Onchain OS/MCP keys remain
deferred — not requested, not used anywhere in this phase. **No signing, broadcast, deployment,
container opening, or fee spend occurred anywhere in this phase.**

This file does not modify `tapeout/`, `noema-private/`, or `okx-tapeout-docs/`. All code lands
under `packages/onchain-publish/`.

---

## 0. What Phase 1 left open

Phase 1 found that the already-deployed evaluation circuit (processor
`0x839bdd6fa7a66416a609a735e11de5411b98574e`, circuit 1, chain 196) computes **XOR** of its two
input bits, not the **AND** that Phase 1's own reference model and the mandate's narrative
assumed. For the mandate's real derived input (`0x01`: custody verified, NAV evidence stale), the
real `evaluateMandate` call produces `BLOCK`, and the live circuit's output for `0x01` is `0x01`.
Phase 2's job is to resolve this by testing two independent paths and keeping the better one.

---

## 1. Path A — publish our own AND circuit

### 1.1 Research: how publication works (TAP-02 + the adapter's publication code only)

- **What a circuit is** (TAP-02 §1): a pair `(processor contract, circuit id)`. Circuit ids start
  at 1 within each processor contract. A processor contract is an ERC-721 contract created by the
  processor factory; it stores netlists and evaluates them.
- **How a circuit is published**: TAP-02 §6 specifies
  `tapeout(bytes netlist, uint32 nIn, uint32 nOut) payable returns (uint256 id)`
  (selector `0x7bd3ac1d`), called **on a processor contract** (not the factory). In order, it:
  1. requires `msg.value` to equal the implementation's `TAPEOUT_FEE` exactly (revert `tapeout fee`
     otherwise — this is checked **first**);
  2. checks TAP-02 §3 well-formedness (reverts with the specific reason in TAP-02's table);
  3. burns the caller's **top-level** NAND + LATCH count (not REF'd gates, which aren't burned
     again) in "transistor tokens" — an ERC-20-shaped balance requirement TAP-02 does not name or
     specify further;
  4. mints the circuit NFT to the caller with the next sequential id.
- **What this requires that Phase 2 does not have or does not do**: a funded, **signing** wallet
  (this phase signs nothing); the exact `TAPEOUT_FEE` value on **X Layer** (TAP-02 states this fee
  only for BNB Smart Chain, 0.0002 BNB, and says in its own Deployments section that it has **"not
  compared [Base/X Layer] with the text, and has not read their source"** — so the X Layer fee
  value, and whether `tapeout`/`beat` behave identically there, are open, unverified facts, unlike
  `circuitInfo`/`netlist`/`eval`/`step`, which the read-only adapter already uses and Phase 1
  already verified live on X Layer); a "transistor token" balance sized to the netlist's gate count
  (acquisition mechanism undocumented in any source read for this phase); and an existing
  processor contract to publish into (no code anywhere creates a new one — the plan here uses one
  of the already-registered processors, which TAP-02's own interface permits: `tapeout` has no
  owner check beyond the fee and well-formedness).
- The adapter's own `publication.ts`/`publication-verify.ts` do **not** implement any of this: they
  publish an **evidence capsule file** to the `SiteRegistry` (`putFile`/`appendChunk`), a
  completely different write path from circuit `tapeout()`. No first-party code in this repository
  calls `tapeout` or `beat` anywhere. This gap is exactly why Path A had to be built from the TAP-02
  text directly (`packages/onchain-publish/tap02-netlist.ts`, `packages/onchain-publish/publish-dry-run.ts`).

### 1.2 The AND circuit, built locally (`packages/onchain-publish/tap02-netlist.ts`)

Two NAND gates implement AND using the classic construction `AND(a,b) = NAND(NAND(a,b),
NAND(a,b))` (since `NAND(x,x) = NOT x`):

```
signal 0 = const 0
signal 1 = const 1
signal 2 = input 0 (custodyVerified)
signal 3 = input 1 (navEvidenceFresh)
signal 4 = NAND(2,3) = NOT(custody AND nav)
signal 5 = NAND(4,4) = custody AND nav          <- the single output
```

`nIn=2, nOut=1, nState=0, gateCount=2`. Netlist bytes (TAP-02 §2, 14 bytes total):

```
0x00000002000003 00000004000004
```

(`packages/onchain-publish/and-circuit-netlist.json` has the full spec, hex, `circuitInfo`-shaped arity, and the
well-formedness result.)

**Well-formedness** (TAP-02 §3, conditions 1-5 and 8; condition 6/REF does not apply, this circuit
has no REF): `packages/onchain-publish/tap02-netlist.ts`'s `checkWellFormed` confirms **PASS, 0 reasons** —
`S = 6` total signals, both NAND gates reference only earlier signals (condition 4, backward
references only).

**Local evaluation** (TAP-02 §4 one-beat semantics, implemented directly from the spec text) and
an **independent replay** (`packages/onchain-publish/and-circuit-replay.ts`, which re-implements the two-NAND
construction from raw bits without importing the evaluator) agree on the full truth table:

| Input | custody | navFresh | Output | Decision |
|---|---|---|---|---|
| `0x00` | false | false | `0x00` | BLOCK |
| `0x01` | true | false | `0x00` | BLOCK |
| `0x02` | false | true | `0x00` | BLOCK |
| `0x03` | true | true | `0x01` | ALLOW |

This exactly matches the real mandate's own truth table (§2.2 below) — unsurprising, since this
circuit is a direct NAND realization of the same AND logic Phase 1 (and the real `evaluateMandate`,
once genuinely re-derived in §2.2) already show governs this mandate/object pair.

### 1.3 Live, read-only dry-run (executed, not simulated offline only)

`packages/onchain-publish/publish-dry-run.ts` performs a single `eth_call` (value `0x0`, no signing, no
broadcast, no fee spent) to the already-registered evaluation processor
(`0x839bdd6fa7a66416a609a735e11de5411b98574e`) calling `tapeout(netlist, 2, 1)` with the AND
netlist above. Per TAP-02 §6's own text, a zero-value simulated `tapeout` call should revert at the
fee check before reaching anything else. Run live on X Layer mainnet (chain 196,
`https://rpc.xlayer.tech`), captured in `packages/onchain-publish/xlayer-live-result.json`:

```json
{
  "state": "REVERTED_AS_EXPECTED",
  "rpcError": {
    "code": 3,
    "message": "execution reverted: tapeout fee",
    "data": "0x08c379a0...746170656f757420666565..." // ABI-encoded Error("tapeout fee")
  }
}
```

**Genuine new finding**: the revert reason is the **exact literal string `"tapeout fee"`** TAP-02
§3's table specifies for BNB Smart Chain — on X Layer, which TAP-02 explicitly says it has not
verified. This is real evidence (not an assumption) that X Layer's processor contract's `tapeout`
function exists at the documented selector and enforces the fee check first, exactly as specified,
narrowing — but not closing — the gap TAP-02 itself leaves open for Base/X Layer. It does **not**
confirm the actual `TAPEOUT_FEE` value on X Layer, whether the AND netlist would pass the §3 checks
once the fee is paid, or what a "transistor token" balance requirement looks like there — none of
that is reachable without a real, funded, signing wallet actually paying the fee.

### 1.4 What a real publish would require, stated precisely

To go from here to an actual on-chain circuit:

1. A funded wallet, holding OKB (X Layer's gas token) and whatever token `TAPEOUT_FEE` is
   denominated in (unverified whether that's OKB, a wrapped token, or something else on X Layer).
2. The exact `TAPEOUT_FEE` amount on X Layer — not specified by TAP-02, not read from source in
   this phase (out of scope: this phase's research was TAP-02 + the adapter's publication code
   only, per the task).
3. Enough "transistor tokens" to burn 2 (this netlist's top-level gate count).
4. A signed `tapeout(netlist, 2, 1)` transaction sent to a chosen processor contract.
5. After it lands: a fresh `readTapeOutIdentity`-style verification of the new `(processor,
   circuitId)` pair and `eval` calls across all 4 inputs, replayed independently, before trusting
   the published circuit's behavior.

**None of this was done.** No signing key exists in this environment, no fee value is known, and
the task explicitly withholds approval for any write. This is the "valid Phase 2 result" the task
anticipated: a fully prepared, dry-run-verified netlist and an exact statement of what blocks
going live.

---

## 2. Path B — adapt to the deployed XOR circuit

### 2.1 Re-deriving the mandate's real truth table (not assumed — executed)

Phase 1 only ever ran the real `evaluateMandate` for one combination (`0x01`: custody verified, NAV
stale). `packages/onchain-publish/mandate-variants.ts` builds the other 3 combinations honestly: each variant changes
only the custody claim's state and the NAV evidence's age, and **recomputes** (does not hand-wave)
the object's own `status` and the verification receipt's `overallStatus` to what a real verifier
would actually find for that combination — an object with fresh NAV evidence and no other open
issue is `RESOLVED` with verification `PASS`; one with stale NAV evidence stays
`PARTIALLY_RESOLVED` with verification `FAIL`, exactly as Phase 1's real object already is. The
real, unmodified `evaluateMandate` (`tapeout/vendor/noema/packages/noema-core/src/mandate.ts`) is
called directly — nothing about its logic is reimplemented or approximated.

Real decision, all 4 cases (`packages/onchain-publish/mandate-truth-table.json`, full reason codes there):

| Input | custody | navFresh | Decision | Why |
|---|---|---|---|---|
| `0x00` | false | false | **BLOCK** | `VERIFICATION_FAILED`, `CLAIM_STATE_MISMATCH_COLLATERAL.CUSTODIED`, `EVIDENCE_AGE_EXCEEDED_API_RESPONSE` |
| `0x01` | true | false | **BLOCK** | `VERIFICATION_FAILED`, `EVIDENCE_AGE_EXCEEDED_API_RESPONSE` (matches Phase 1's real, executed case) |
| `0x02` | false | true | **BLOCK** | `CLAIM_STATE_MISMATCH_COLLATERAL.CUSTODIED` (custody claim not VERIFIED) |
| `0x03` | true | true | **ALLOW** | every check passes |

This table is AND-shaped: `ALLOW` iff both `custodyVerified` and `navEvidenceFresh` are true;
`BLOCK` in the other 3 cases. (This also means Phase 1's own local AND reference model happened to
match the real mandate's logic for these two derived booleans — a fact never confirmed in Phase 1,
since Phase 1 only ever executed one of the four cases against the real `evaluateMandate`.)

### 2.2 Live-confirmed deployed circuit truth table

Re-read live in Phase 2 (`packages/onchain-publish/xlayer-live-read.test.ts`, `packages/onchain-publish/xlayer-live-result.json`,
chain 196, RPC `https://rpc.xlayer.tech`), reusing the unmodified adapter
(`createHttpReadClient`, `readTapeOutIdentity`, `evaluatePolicy`), confirming Phase 1's finding
still holds (combinational circuit, no state, so this is expected to be stable):

| Input | Live output |
|---|---|
| `0x00` | `0x00` |
| `0x01` | `0x01` |
| `0x02` | `0x01` |
| `0x03` | `0x00` |

This is XOR of the two input bits.

### 2.3 Can any legitimate re-encoding make these match?

`packages/onchain-publish/xor-remap-proof.ts` brute-forces every **legitimate literal encoding**: each circuit input
bit is an independent literal of exactly one mandate fact (`custodyVerified` or
`navEvidenceFresh`, each possibly negated, in either bit position), and the single output bit is
read either directly (`1 = ALLOW`) or inverted (`1 = BLOCK`). That is `2 (position) × 2 × 2
(negations) × 2 (output interpretation) = 16` encodings — covering every re-mapping of "which
mandate facts go to which input bit" the task describes.

**Result** (`packages/onchain-publish/xor-remap-proof-result.json`, also asserted in `phase2.test.ts`):
**no encoding reaches 4/4.** The best achievable is **3 of 4**, and every one of the 8 best-scoring
encodings fails on exactly the same case: `custodyVerified = false, navEvidenceFresh = false`
(mandate wants `BLOCK`; every one of those encodings reads it as `ALLOW`).

**Why, provably, not just empirically**: XOR is a **balanced** function of 2 inputs (exactly 2 of
its 4 rows are 1: `01`, `10`). The mandate's real truth table over these two booleans is
**AND-shaped** (exactly 1 of 4 rows is `ALLOW`: `11`). Swapping which bit holds which fact, or
negating a literal before it reaches the circuit, is a **bijection** on the 4-point input domain —
it only permutes which row produces which circuit output, so it preserves the circuit function's
balance (still 2-of-4 ones). Inverting the single output bit swaps the function's zero-count and
one-count globally, but `4 − 2 = 2`, so it stays 2-of-4. No composition of these reversible
operations can turn a "2 of 4 rows true" function into a "1 of 4 rows true" function — the gap is
structural, not a matter of trying harder encodings. The brute force confirms this by exhausting
all 16 rather than relying on the argument alone.

**A degenerate "encoding" could reach 4/4, and is explicitly rejected.** If the circuit input sent
for a given `(custody, nav)` pair is chosen by first computing what decision that pair "should" get
and then picking whichever circuit input happens to produce that XOR output, 4/4 is trivially
achievable (XOR's output set `{0, 1}` is non-empty either way). This is excluded because it embeds
the answer in the *choice* of circuit input rather than deriving it from the circuit — the on-chain
read would be decorative, not verifying, and a second party could not replay the decision from the
circuit alone (they would need to already know the mandate's own answer to pick the right input).
Excluding it is the substantive claim this phase tests, not an incidental restriction.

**Also**: this deployed circuit's arity is fixed at `nIn=2, nOut=1` (confirmed by `circuitInfo` in
every live read, here and in Phase 1) — "adding a third input" to make room for extra information
is not available for this already-published circuit; doing that would mean publishing a *new*
circuit, which is Path A, not an adaptation of the deployed one.

**Conclusion: Path B fails.** No legitimate encoding reproduces the mandate's decision for all 4
cases against the deployed XOR circuit. This is reported as a proven negative result, not
softened or hidden.

---

## 3. Comparison and scoreboard

| Criterion | Path A (publish AND) | Path B (adapt to XOR) |
|---|---|---|
| **1. Correctness** — matches mandate for all 4 cases | **Yes, locally** (§1.2 table matches §2.1 exactly). **Not yet on chain** — nothing is published. | **No.** Proven: best possible is 3/4, always failing `custody=false, nav=false` (§2.3). |
| **2. Verifiability** — can a second party replay independently | Yes for the local model (independent replay, `and-circuit-replay.ts`, matches the TAP-02 §4 evaluator for all 4 inputs). Once published, a second party could read `netlist(id)` and `eval` directly, same as the existing adapter does for the deployed circuit today. | Yes for the *read* (same adapter, reusable), but the thing being read can never be made to equal the mandate's answer — replay would just reconfirm the mismatch. |
| **3. Honesty** — claimed vs. actual | Stated precisely: a well-formed, locally-verified AND netlist; a dry-run confirmed the publish function exists and reverts exactly as specified; nothing claims a circuit exists on chain. | Stated precisely: a provable negative result with a truth table and a parity argument, not a forced fit. |
| **4. Cost / risk** — writes, fees, signing, gate, time | **Blocked at the write gate.** Needs a signer, an unverified exact fee amount, and an undocumented token balance — all absent, and explicitly not authorized. Dry run cost **zero** (read-only). | **Zero** cost — read-only throughout, and the live circuit is unaffected either way. Lower risk, but it does not solve the problem. |
| **5. Demo legibility** — can a judge see why it passes/blocks | High, once published: a judge can read the netlist, see two NAND gates implement AND, and match it to the mandate's own AND-shaped logic — the clearest possible "why this blocks" story. | Also legible, but the honest story becomes "we proved the deployed circuit cannot express this mandate," which is a valid and interesting finding, not a working demo. |

## 4. Chosen path

**Path A is kept.** It is the only path that can ever make the on-chain circuit's output equal the
mandate's own decision — Path B is mathematically proven incapable of this for all 4 cases, not
merely unverified. Path A's local circuit is complete, well-formed, and independently replayed; its
live dry run confirms the real X Layer processor contract exposes the documented `tapeout`
function and enforces the fee check first, exactly as TAP-02 describes (a fact TAP-02 itself had
not verified for this chain). It remains **unpublished**: publishing requires a signed transaction,
a known fee amount, and a token balance this phase does not have and is not authorized to spend.

**Path B is kept in the record as tested-and-rejected**, with its truth table and brute-force proof
(`packages/onchain-publish/xor-remap-proof-result.json`) as the evidence: the deployed XOR circuit cannot be made to
match this mandate's AND-shaped decision under any legitimate re-encoding.

## 5. What Phase 3 should build on

1. **Resolve the two open facts Path A needs before any write can even be considered**: the real
   `TAPEOUT_FEE` value on X Layer (not specified in TAP-02; would need first-party source reading,
   out of this phase's TAP-02-and-adapter-only scope), and the "transistor token" balance mechanism
   (contract address, how it is acquired, how much the AND circuit's gate count requires).
2. **If and when the user explicitly approves a write**: sign and send
   `tapeout(AND_netlist, 2, 1)` to a chosen registered processor from a funded wallet; verify the
   new `(processor, circuitId)` with `readTapeOutIdentity`; run `eval` across all 4 inputs; replay
   independently; and only then bind the result into a capsule.
3. Keep Capsule v3 scoped as Phase 3 already planned (Phase 0 §3) — not built here — and keep
   stating, in every future artifact, that factory provenance is WAIVED not PASS, and that any
   Evidence Capsule version is a Noema/adapter artifact, not an official TapeOut standard.
4. Cambrian API / OKX Onchain OS keys remain deferred; nothing in Phase 2 created a need for them.
