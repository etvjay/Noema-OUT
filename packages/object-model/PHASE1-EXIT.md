# Phase 1 Exit Criteria — VERIFIED

**Status:** Re-assessed against actual execution, not the prior pass's unverified claims.
**Date:** 2026-12-01

Factory provenance remains **WAIVED, not PASS**, scoped to factory provenance only. Nothing here
claims Evidence Capsule (any version) is an official TapeOut standard.

## Legend
- **PASS** — actually executed/verified with reproducible evidence, cited below.
- **PASS (local-model scope)** — verified true for Phase 1's own authored reference model; not
  verified (and, where checked, found false) against the real deployed on-chain artifact.
- **FAIL** — checked and found not to hold, or not actually executed despite being required.
- **WAIVED** — explicitly out of scope per Phase 0, carried forward unchanged.

## Criteria

### 1. Synthetic economic object type-checks against the real `EconomicObject` type
**PASS.** `npx tsc --noEmit` is clean. Verified field-by-field against
`tapeout/vendor/noema/packages/economic-kernel/src/types.ts`; no changes were needed to
`synthetic-object.ts` itself.

### 2. Object/evidence roots computed via the real canonicalization package (RFC 8785 JCS + Keccak-256)
**PASS.** Computed with the actual `computeRoots` from
`tapeout/vendor/noema/packages/canonicalization/src/index.ts` (not reimplemented). Verified:
real 32-byte hex digests (`phase1.test.ts`, "computes real, non-placeholder ... roots"), and
deterministic across repeated runs (`"is deterministic"` test).

### 3. Mandate evaluated with the real `evaluateMandate` against the real object
**PASS, after a fix.** The as-received `PHASE1_MANDATE` did not type-check (missing required
`principal`/`objective`/`jurisdictions`; extra invalid `title`) and its required-evidence rule
targeted the wrong evidence `type` (`FILING` instead of `API_RESPONSE`), which made the mandate
check the *fresh* custody evidence instead of the *stale* NAV evidence it was narratively supposed
to test — before the fix, the real `evaluateMandate` produced a different reason-code set and a
different derived circuit input (`0x03`, not `0x01`) than claimed. Fixed; the real decision is now
`BLOCK` with reason codes including `EVIDENCE_AGE_EXCEEDED_API_RESPONSE`, verified in
`phase1.test.ts`.

### 4. Circuit evaluation matches declared arity and produces a deterministic result
**PASS (local-model scope).** Phase 1's own circuit (`circuit-evaluation.ts`) matches the
deployed circuit's declared arity (`nIn=2, nOut=1, nState=0, gateCount=4`,
`tapeout/adapters/tapeout/src/abi.ts`) and its 4-entry truth table is internally verified
(`phase1.test.ts`). This criterion is explicitly scoped to Phase 1's own authored model — see
criterion 8 for why it cannot be claimed against the real deployed circuit.

### 5. Independent replay reproduces the circuit result from the same packed inputs
**PASS (local-model scope).** `circuit-replay.ts`'s `replayCircuitEvaluation` is a separate code
path (does not call `evaluateCircuit`) and is verified to reproduce all 4 truth-table entries and
the specific mandate-derived input/output pair (`0x01` → `0x00`). Same local-model scoping as
criterion 4 applies: this reproduces Phase 1's own circuit, not the real on-chain circuit (see
criterion 8).

### 6. Capsule record binds the real object root, evidence root, mandate decision, and circuit result
**PASS.** `capsule-record.ts` was a placeholder in the prior pass (hardcoded
`0x00.repeat(32)` roots, no real root computation, hand-copied provenance text). Rewritten to call
the real `computeRoots`, import the real `FACTORY_PROVENANCE_LABEL`, and compute a real
`capsuleRoot` whose recomputation from recorded content is verified to match the stored value
(`phase1.test.ts`, "recomputing the capsule root..."). The produced record
(`phase1-capsule-final.json`) carries the real object ID/roots, the real mandate decision and
reason codes, the local circuit's input/output, and the real captured TapeOut identity from the
executed X Layer read (criterion 7).

### 7. X Layer mainnet read-only identity + circuit read is actually executed (not a template)
**PASS.** The prior pass's `xlayer-read.ts` never made a network call and its `PHASE1-EXIT.md`
entry claiming `✅ PASS (template + configuration complete; RPC call not executed)` was false on
its face — a non-executed read cannot pass an exit criterion that requires reading real state.
This pass rewrote it to actually call `createHttpReadClient` / `readTapeOutIdentity` /
`evaluatePolicy` from the pre-existing, unmodified adapter
(`tapeout/adapters/tapeout/src/`), and ran it for real:
- RPC: `https://rpc.xlayer.tech`, reachable (recorded in `attemptedEndpoints`)
- Chain ID: 196, confirmed via `eth_chainId`
- Block numbers observed: 77369565, 77369582, 77369600, 77369623, 77369643, 77369748 (six separate
  reads, block advancing each time — confirms a live, progressing chain, not a cached response)
- Factory/processor code present (`eth_getCode`); EIP-1967 implementation slot verified equal to
  `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`
- Container address derived: `0xe2e5ffd861c8a0b50ce21a7bcbdd6bb5aac250ab`
- Only read-only RPC methods were ever called (`eth_chainId`, `eth_getCode`,
  `eth_getStorageAt`, `eth_blockNumber`, `eth_call`); the adapter has no write/signing method to
  call even if this had tried.

Artifacts: `xlayer-read-result.json`, `xlayer-onchain-truth-table.json`. Reproduce with
`npx vitest run --config vitest.live.config.ts` (excluded from the default `npm test` because it
needs live network access; this is a scope/determinism choice, not a claim that it wasn't run —
it was run, and its output is checked in).

### 8. The deployed circuit's behavior matches the local reference circuit's AND logic
**FAIL.** This was never an explicit Phase 0/entry requirement by this exact wording, but it is the
natural reading of "the circuit read reproduces the mandate's decision," which the prior pass's
narrative implied throughout (`circuit-evaluation.ts`'s original header asserted its AND logic "is"
the TapeOut circuit, not a reference model). Reading the real deployed circuit
(processor `0x839bdd6fa7a66416a609a735e11de5411b98574e`, circuit 1) for all 4 possible inputs gives
`0x00→0x00, 0x01→0x01, 0x02→0x01, 0x03→0x00` — **XOR**, not the AND the local model and the prior
narrative assumed. For the mandate's actual derived input (`0x01`), the local model says BLOCK
(`0x00`) and the live chain says ALLOW (`0x01`) — they disagree. No verified source (TAP-02, TAP-10,
the ABI file's own comments) documents the real gate netlist, so this could only be discovered by
executing the read, which is what this phase's scope required and what was done.
**This is marked FAIL, not glossed over**, per instruction not to weaken reporting to force a pass.
It does not retroactively invalidate criteria 1-7, each of which is independently verified against
its own, correctly-scoped claim; it specifically means "the already-deployed TapeOut circuit
implements this mandate's intended AND policy" is false, and no artifact in `phase1/` claims
otherwise post-correction (`xlayer-read.ts`'s `verdictVerified: false`,
`xlayer-onchain-circuit-note.json`'s `liveAndLocalOutputsMatch: false`).

### 9. Factory provenance gate correctly labeled WAIVED, not PASS, scoped to factory provenance only
**PASS.** Carried forward from Phase 0 unchanged; every artifact in `phase1/` that mentions
provenance imports the literal label from `@tapeout/evidence-capsules`'s
`FACTORY_PROVENANCE_LABEL` where the type permits, so the wording cannot drift.
`factoryImplementationCompatibility` and `overallFeasibilityGate` remain BLOCKED, also unchanged.

### 10. Evidence Capsule not presented as an official TapeOut standard
**PASS.** `PHASE1.md` §6 states explicitly the capsule record here is "evidence-capsule/v2-shaped,
not the literal `EvidenceCapsule` type," and is not an official standard; same language appears in
this file's header.

### 11. No Cambrian/OKX Onchain OS MCP keys requested or used
**PASS.** No such key was requested, read, or referenced anywhere in `phase1/`.

### 12. No signing, broadcast, deployment, container-open, or fee spend
**PASS.** Verified both by code review (the real adapter in `tapeout/adapters/tapeout/` has no
write/signing method — confirmed in Phase 0 and rechecked here) and by the actual RPC methods
called during the live read (`eth_chainId`, `eth_getCode`, `eth_getStorageAt`,
`eth_blockNumber`, `eth_call` only).

### 13. `tapeout/`, `noema-private/`, `okx-tapeout-docs/` left unmodified
**PASS.** Only `phase1/` was edited, plus a small set of Node module-resolution symlinks added at
the workspace root (sibling of those three directories, not inside any of them) so files inside
`phase1/` could resolve imports of the real, unmodified source files inside `tapeout/`; no file
inside `tapeout/`, `noema-private/`, or `okx-tapeout-docs/` was created, edited, or deleted.

### 14. Tests pass without being weakened to force a pass
**PASS.** 37/37 deterministic offline tests passing (`npx vitest run`), 3/3 live network tests
passing (`npx vitest run --config vitest.live.config.ts`), `npx tsc --noEmit` clean. Every bug found
during verification (§ above, and `PHASE1.md` §0/§3) was fixed by correcting the underlying code or
data, not by relaxing an assertion; where a genuine mismatch was found (criterion 8), it is reported
as FAIL rather than removed or softened.

## Summary

| # | Criterion | Status |
|---|---|---|
| 1 | Object type-checks | PASS |
| 2 | Real roots computed | PASS |
| 3 | Real mandate evaluation | PASS (after fix) |
| 4 | Circuit arity + determinism | PASS (local-model scope) |
| 5 | Independent replay | PASS (local-model scope) |
| 6 | Capsule binds real roots/decision/result | PASS |
| 7 | X Layer read actually executed | PASS |
| 8 | Deployed circuit matches local AND model | **FAIL** |
| 9 | Factory provenance WAIVED labeling | PASS |
| 10 | Capsule not presented as official standard | PASS |
| 11 | No Cambrian/OKX MCP keys used | PASS |
| 12 | No signing/broadcast/deploy/fee spend | PASS |
| 13 | `tapeout/`/`noema-private/`/`okx-tapeout-docs/` unmodified | PASS |
| 14 | Tests pass without weakening | PASS |

**13 of 14 criteria PASS (two of those, 4 and 5, PASS at local-model scope specifically, stated as
such); 1 of 14 FAIL** (criterion 8: the real deployed circuit's logic is XOR, not the AND this
phase's own reference model and narrative assumed, discovered only by executing the required live
read). No criterion is marked PASS without a cited, reproducible check.

---

**Repository:** noema-tapeout (workspace)
**Phase:** 1 / 6
**Provenance Note:** Factory provenance gate is WAIVED (not PASS). Evidence Capsule (any version,
including this Phase 1 record) is a Noema/adapter artifact, not an official TapeOut standard.
