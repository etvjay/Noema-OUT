# Phase 2 Exit Criteria

**Status:** Both paths tested; Path A kept (prepared, blocked at the write gate); Path B
tested-and-rejected with proof. Factory provenance remains **WAIVED, not PASS**. Evidence Capsule
(any version) remains a Noema/adapter artifact, not an official TapeOut standard. No signing,
broadcast, deployment, container opening, or fee spend occurred.

## Legend

- **PASS** — executed/verified with reproducible evidence, cited below.
- **FAIL** — checked and found not to hold (reported as such, not hidden or softened).
- **BLOCKED** — required environment/approval/dependency is unavailable; never claimed as PASS.
- **N/A** — explicitly out of scope per the task.

## Criteria

### 1. Path A: research how circuit publication works, from TAP-02 and the adapter's publication code only
**PASS.** TAP-02 §6 (`tapeout(bytes,uint32,uint32)`, fee-first-then-well-formedness-then-burn-
then-mint) read directly; confirmed the adapter's own `publication.ts`/`publication-verify.ts`
implement a *different* write path (capsule-file publication to `SiteRegistry`), not circuit
`tapeout()` — no code anywhere calls `tapeout`/`beat`. See `PHASE2.md` §1.1.

### 2. Path A: build the AND circuit as a TAP-02 netlist, verify locally
**PASS.** `phase2/tap02-netlist.ts`: well-formed (0 reasons, `phase2/and-circuit-netlist.json`),
encodes to the exact TAP-02 §2 byte layout (tested in `phase2.test.ts`), evaluates via a TAP-02 §4
one-beat evaluator implemented from the spec text, matches the real mandate's own truth table
(§1.2/§2.1 of `PHASE2.md`). 12/12 offline tests pass (`npx vitest run`).

### 3. Path A: independent replay (Phase 1 replay pattern)
**PASS.** `phase2/and-circuit-replay.ts` re-implements the two-NAND construction from raw bits
without importing the evaluator; matches the evaluator's output for all 4 inputs
(`phase2.test.ts`, "the independent replay reproduces the evaluator's output").

### 4. Path A: read-only / dry-run publication check only, no signing/broadcast/fee spend
**PASS.** `phase2/publish-dry-run.ts` performed one live `eth_call` (value `0x0`) against the
real X Layer processor contract, executed and recorded in `phase2/xlayer-live-result.json`:
reverted with `"execution reverted: tapeout fee"` — the exact TAP-02 §3 revert string, on a chain
TAP-02 itself says it has not verified. No wallet, private key, signing, or fee spend was used.
What a real publish would require, and what blocks it (unverified X Layer fee value, undocumented
transistor-token balance, no signer, no approval), is stated exactly in `PHASE2.md` §1.4. **This
satisfies the task's own fallback**: "If publication requires a write, record exactly what write,
what signer, what fee, and what gate blocks it, and stop there. That is a valid Phase 2 result."

### 5. Path B: re-derive the mandate-to-circuit encoding against the real evaluateMandate
**PASS.** `phase2/mandate-variants.ts` runs the real, unmodified `evaluateMandate` for all 4
combinations of `(custodyVerified, navEvidenceFresh)`, not just Phase 1's one executed case;
results and full reason codes in `phase2/mandate-truth-table.json`. Table is AND-shaped: `ALLOW`
only at `(true, true)`.

### 6. Path B: test against real mandate cases, locally and live against X Layer
**PASS.** Local: §5 above. Live: `phase2/xlayer-live-read.test.ts` re-read all 4 inputs of the
deployed evaluation circuit live on X Layer mainnet (chain 196), confirming Phase 1's XOR finding
still holds (`phase2/xlayer-live-result.json`).

### 7. Path B: prove with the truth table if no encoding works; do not force a fit
**PASS (result: no encoding works).** `phase2/xor-remap-proof.ts` brute-forces all 16 legitimate
literal encodings (2 bit-position assignments × 2 × 2 negations × 2 output interpretations) against
the real mandate table and the live XOR table. Best achievable: 3 of 4, never 4 of 4
(`phase2/xor-remap-proof-result.json`, asserted in `phase2.test.ts`). A structural (parity) reason
is given alongside the brute-force result, and a degenerate "encoding" that could trivially reach
4/4 by embedding the answer in the input choice is explicitly identified and rejected as not a
legitimate encoding. See `PHASE2.md` §2.3.

### 8. Compare both paths on the same 5 criteria with evidence
**PASS.** `PHASE2.md` §3 scoreboard: correctness, verifiability, honesty, cost/risk, demo
legibility, each with a cited reason.

### 9. Keep the best path, state clearly which and why; keep the other as tested-and-rejected/deferred
**PASS.** `PHASE2.md` §4: Path A kept (the only path that can ever match the mandate on chain, by
proof of Path B's impossibility), currently unpublished and blocked at the write gate. Path B kept
in the record as tested-and-rejected, with its proof artifact.

### 10. No Cambrian API / OKX Onchain OS / MCP keys requested or used
**PASS.** None requested, read, or referenced anywhere in `phase2/`.

### 11. No signing, broadcast, deployment, container-open, or fee spend
**PASS.** Verified both by code review (`phase2/publish-dry-run.ts`'s only network call is a raw
`eth_call` with `value: "0x0"`, no private key anywhere in this phase) and by the actual RPC
methods used across all of `phase2/` (`eth_chainId`, `eth_getCode`, `eth_getStorageAt`,
`eth_call`, `eth_blockNumber` only, via the unmodified adapter plus one additional raw `eth_call`
for the dry run).

### 12. Evidence Capsule / v2 / v3 not presented as an official TapeOut standard
**PASS.** No capsule schema is introduced in this phase at all (Phase 2 is circuit-only per the
task); every reference to "capsule" in `PHASE2.md` is about Phase 3's future binding step, phrased
as future work, not a present claim.

### 13. Factory provenance correctly labeled WAIVED, not PASS
**PASS.** Stated at the top of `PHASE2.md` and in this file; unchanged from Phase 0/1.

### 14. `tapeout/`, `noema-private/`, `okx-tapeout-docs/` left unmodified
**PASS.** Only `phase2/` was created/edited this phase (plus the pre-existing, unmodified root
`node_modules/` symlinks to vendored packages, already present from Phase 1, reused unchanged).

### 15. Tests pass without being weakened to force a pass
**PASS.** `npx tsc --noEmit`: clean. `npx vitest run`: 12/12 passing
(`phase2.test.ts`, offline/deterministic). `npx vitest run --config vitest.live.config.ts`: 1/1
passing (`xlayer-live-read.test.ts`, live network). Every assertion in `phase2.test.ts`'s
"Path B" suite proves the **negative** result (no exact match exists) rather than being adjusted to
claim otherwise.

## Summary

| # | Criterion | Status |
|---|---|---|
| 1 | Path A publication research (TAP-02 + adapter only) | PASS |
| 2 | Path A AND netlist built + verified locally | PASS |
| 3 | Path A independent replay | PASS |
| 4 | Path A read-only dry-run, no write | PASS |
| 5 | Path B real mandate truth table (all 4 cases) | PASS |
| 6 | Path B tested locally + live | PASS |
| 7 | Path B proof (no encoding works) | PASS (result: FAIL for Path B itself) |
| 8 | Comparison scoreboard | PASS |
| 9 | Best path kept, other recorded as rejected | PASS |
| 10 | No Cambrian/OKX MCP keys used | PASS |
| 11 | No signing/broadcast/deploy/fee spend | PASS |
| 12 | No capsule presented as official standard | PASS |
| 13 | Factory provenance WAIVED labeling | PASS |
| 14 | `tapeout/`/`noema-private/`/`okx-tapeout-docs/` unmodified | PASS |
| 15 | Tests pass without weakening | PASS |

**15 of 15 process criteria PASS.** Path B's own substantive result is a proven **FAIL** (it cannot
reproduce the mandate), which is the correct, honest outcome per the task's instruction not to
force a fit — it is not counted as a process failure, since proving it is exactly what criterion 7
required.
