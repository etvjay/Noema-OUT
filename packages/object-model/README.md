# Phase 1 — Noema on TapeOut: First Vertical Slice — VERIFIED DELIVERABLES

**Status:** Verified and corrected. A prior (Haiku) pass wrote the files under `packages/object-model/` listed in
§11; this document replaces its claims with what was actually checked, run, and observed.
**Date:** 2026-12-01
**Scope:** One synthetic asset, one mandate, one circuit, one capsule record, one real X Layer
mainnet read (executed, not a template).

Factory provenance is **WAIVED, not PASS**, scoped to factory provenance only
(`0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`). Evidence Capsule (at any version, including the
record this file describes) is a **Noema/adapter artifact, not an official TapeOut standard**. No
signing, broadcast, deployment, container open, or fee spend occurred anywhere in this phase.

## 0. What verification found and changed

The prior pass's code did not type-check against the real `@noema/economic-kernel`,
`@noema/noema-core`, `@tapeout/evidence-capsules`, or `tapeout/adapters/tapeout` sources, had never
been run, and its X Layer section was a template that was never executed while still being marked
`PASS` in `PHASE1-EXIT.md`. This pass:

1. Set up a real, runnable TypeScript project under `packages/object-model/` (package.json, tsconfig.json with
   path aliases to the real sources, vitest) so the code could actually be type-checked and run,
   without modifying `tapeout/`, `noema-private/`, or `okx-tapeout-docs/`.
2. Fixed import paths and type mismatches against the real sources (§1).
3. Found and fixed a real logic bug: the mandate's required-evidence rule targeted the wrong
   evidence `type`, so the "stale NAV" scenario did not actually block for the reason the
   narrative claimed (§3).
4. Executed a real, live, read-only call against X Layer mainnet (chain 196) and discovered the
   deployed circuit's actual behavior differs from what the prior pass assumed (§7) — exactly the
   kind of fact that only an executed read, not a template, can surface.
5. Rewrote the capsule record to compute real object/evidence/capsule roots instead of
   placeholders, and to carry the real captured TapeOut identity (§6).
6. Corrected every PASS claim in `PHASE1-EXIT.md` that the evidence does not actually support.

## 1. Synthetic Object

### Identity
- **Object ID:** `obj:phase1-custody-bond-2026`
- **Type:** BOND / CUSTODIED_COLLATERAL
- **Version:** 1
- **Status:** `PARTIALLY_RESOLVED`

Type-checked against the real `EconomicObject` interface in
`tapeout/vendor/noema/packages/economic-kernel/src/types.ts` (the same type `@noema/economic-kernel`
resolves to in the real `tapeout/` pnpm workspace). File: `packages/object-model/synthetic-object.ts`. This file
needed no changes beyond what was already there — every claim/evidence/exception field and enum
value it uses (`ClaimState`, `EvidenceType`, `EvidenceAuthority`, `EconomicObjectState`,
`ExceptionSeverity`/`Status`) is a real value from `CLAIM_STATES` / `EVIDENCE_TYPES` /
`EVIDENCE_AUTHORITIES` / `ECONOMIC_OBJECT_STATES` in that file.

### Claims (3) and Evidence (3)

| Claim | Property | State | Evidence | Evidence type | Age | Freshness |
|---|---|---|---|---|---|---|
| `claim:phase1-custody-verified` | `collateral.custodied` | VERIFIED | `ev:phase1-custody-filing` | **FILING** | 1 day | FRESH |
| `claim:phase1-nav-stale` | `nav.published` | OBSERVED | `ev:phase1-nav-legacy` | **API_RESPONSE** | 60 days | STALE |
| `claim:phase1-rating-inferred` | `risk.assessment` | INFERRED | `ev:phase1-ai-analysis` | DOCUMENT | 12 hours | FRESH |

One exception: `exc:phase1-nav-stale` (`EVIDENCE_STALE`, `WARNING`, `OPEN`).

## 2. Object Roots (RFC 8785 JCS + Keccak-256) — actually computed

Computed live via the real, vendored `@noema/canonicalization` package
(`tapeout/vendor/noema/packages/canonicalization/src/index.ts`, `computeRoots`), not left as
placeholders:

```json
{
  "objectId": "obj:phase1-custody-bond-2026",
  "version": 1,
  "objectRoot": "0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd",
  "evidenceRoot": "0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a",
  "domain": "noema:economic-object:v1",
  "hashingVersion": "noema-hashing-v1"
}
```

Verified: `vitest run` confirms these are real 32-byte hex digests (`/^0x[0-9a-f]{64}$/`), not the
prior pass's `0x[32-byte Keccak-256 hash]` / `0x00.repeat(32)` placeholders, and that the same
object produces the same roots on every run (determinism test in `phase1.test.ts`).

## 3. Mandate Evaluation — corrected

### What was wrong, and the fix

The prior pass's `Mandate` object (`PHASE1_MANDATE`) was missing three **required** fields
(`principal`, `objective`, `jurisdictions`) and carried one field (`title`) the real `Mandate`
interface does not have — it did not type-check. More importantly, its
`requiredEvidence: [{ type: "FILING", maxAgeMs: 7 days }]` rule does not test the stale NAV
evidence at all: `evaluateMandate`'s required-evidence check
(`tapeout/vendor/noema/packages/noema-core/src/mandate.ts`, step 7) filters `object.evidence` by
**exact type match**, and the NAV evidence's real `type` is `API_RESPONSE`, not `FILING` — only the
*custody* evidence (fresh, 1 day old) is type `FILING`. Running the real `evaluateMandate` with the
unfixed mandate showed this directly: the "required evidence" check **passed** (using the fresh
custody evidence), `EVIDENCE_AGE_EXCEEDED_FILING` never appeared in the reason codes, and the
derived circuit input came out `0x03` instead of the narrated `0x01`.

**Fix:** `PHASE1_MANDATE.requiredEvidence` now targets `type: "API_RESPONSE"`, which matches the NAV
evidence item and makes the freshness check actually test what the narrative always intended.

Also fixed: the import `@noema/noema-core/mandate` does not exist — the real package
(`tapeout/vendor/noema/packages/noema-core/package.json`) only exports `"."` and `"./evidence"`,
with `mandate.ts` re-exported from the package root (`export * from "./mandate.js"` in
`noema-core/src/index.ts`). Changed to `import { evaluateMandate, POLICY_ENGINE_VERSION } from "@noema/noema-core"`.
The hand-built `VerificationReceipt` was also missing the required `createdAt` field.

### Mandate
- **ID:** `mandate:phase1-custody-eligible`, version 1
- Allowed asset classes: `["BOND"]`; required claim `collateral.custodied` = VERIFIED; required
  evidence `API_RESPONSE`, max age 7 days; expires 2027-01-01.

### Real decision, from the real `evaluateMandate`

```
decision: "BLOCK"
reasonCodes: [
  "MANDATE_ACTIVE", "VERIFICATION_FAILED", "OBJECT_PARTIALLY_RESOLVED",
  "NOT_PROHIBITED", "ASSET_CLASS_ALLOWED",
  "REQUIRED_CLAIM_COLLATERAL.CUSTODIED_SATISFIED", "EVIDENCE_AGE_EXCEEDED_API_RESPONSE"
]
```

Decision is `BLOCK` for **three independent reasons**: the hand-authored verification receipt's
`overallStatus: "FAIL"` (→ `VERIFICATION_FAILED`), the object's own `PARTIALLY_RESOLVED` status
(→ `OBJECT_PARTIALLY_RESOLVED`, an `UNRESOLVED` policy check), and the stale NAV evidence exceeding
the 7-day requirement (→ `EVIDENCE_AGE_EXCEEDED_API_RESPONSE`). Verified by
`phase1.test.ts > Mandate Evaluation > should evaluate mandate and produce BLOCK decision`.

Derived circuit inputs: `custodyVerified = true` (the `collateral.custodied` required-claim check
passes), `navEvidenceFresh = false` (the `API_RESPONSE` required-evidence check fails) → packed
input `0x01`.

## 4. Policy Circuit — Phase 1's own authored model, scope now stated precisely

**This is Phase 1's own, locally-defined 2-input/1-output circuit, not a claim about what the
already-deployed on-chain circuit computes.** It matches the deployed evaluation circuit's *arity*
only (`nIn=2, nOut=1, nState=0, gateCount=4` — `tapeout/adapters/tapeout/src/abi.ts`,
`EVALUATION_CIRCUIT`); its actual gate logic is Phase 1's invention, built to demonstrate the
mandate-decision → packed-input → circuit-output → independent-replay pipeline end to end.

- **Logic:** `ALLOW (0x01)` iff `custodyVerified AND navEvidenceFresh`; `BLOCK (0x00)` otherwise.
- **Truth table** (all 4 entries verified in `phase1.test.ts`):

| Input | custody | navFresh | Output | Decision |
|---|---|---|---|---|
| 0x00 | false | false | 0x00 | BLOCK |
| 0x01 | true  | false | 0x00 | BLOCK |
| 0x02 | false | true  | 0x00 | BLOCK |
| 0x03 | true  | true  | 0x01 | ALLOW |

For the mandate's derived input `0x01`: circuit output `0x00` (BLOCK) — **matches** the real
mandate decision (`BLOCK`) for this one object/mandate pair.

§7 reports what the real, already-deployed on-chain circuit was found to compute, which is
different from this table.

## 5. Independent Replay — verified, for Phase 1's own circuit

`circuit-replay.ts`'s `replayCircuitEvaluation` re-implements the 2-bit parse and AND logic without
calling `evaluateCircuit`. Verified (`phase1.test.ts`, "Circuit Replay" suite, 6 tests, all passing):
every one of the 4 truth-table entries replays to the same output via the independent code path,
and `fullCircuitReplay()`'s `allConsistent` is `true`.

**Replay match: YES**, for Phase 1's own authored circuit model (§4). This is not a replay of the
real on-chain circuit's internal gates (that netlist is not published anywhere verified) — see §7
for why that distinction matters here.

## 6. Capsule Record (evidence-capsule/v2-shaped, not the literal `EvidenceCapsule` type)

`packages/object-model/capsule-record.ts`'s `createPhase1Capsule` now:
- Computes real `objectRoot`/`evidenceRoot` via `@noema/canonicalization`'s `computeRoots` (§2),
  not placeholders.
- Imports `FACTORY_PROVENANCE_LABEL` from the real `@tapeout/evidence-capsules` package instead of
  duplicating its literal text by hand.
- Computes a real `capsuleRoot` by hashing the full record (`hashCanonical`, domain
  `phase1:capsule-record:v1`) — recomputing it from the recorded content reproduces the same root
  (`phase1.test.ts`).
- Carries a `tapeout.readState: "LIVE_READ" | "BLOCKED"` field so the capsule itself states whether
  its TapeOut identity came from an executed read or not.

This is explicitly **not** the literal `@tapeout/evidence-capsules` `EvidenceCapsule` schema (that
type binds a single criterion list computed by Noema's verifier via `buildEvidenceCapsule`, not a
general mandate decision) — it is shaped the same way, which `docs/PHASE1-ENTRY.md` step 5
explicitly allows ("acceptable for this to still look like evidence-capsule/v2").

The final, real capsule (built from the actual live X Layer read, §7) is persisted at
`packages/object-model/phase1-capsule-final.json`:

```json
{
  "schemaVersion": "evidence-capsule/v2",
  "object": {
    "id": "obj:phase1-custody-bond-2026",
    "version": 1,
    "objectRoot": "0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd",
    "evidenceRoot": "0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a"
  },
  "mandate": { "id": "mandate:phase1-custody-eligible", "version": 1, "decision": "BLOCK", "...": "see §3" },
  "circuit": { "input": "0x01", "output": "0x00", "verdict": { "equivalentOutput": 1 }, "replayVerified": true },
  "tapeout": {
    "chainId": 196,
    "processorAddress": "0x839bdd6fa7a66416a609a735e11de5411b98574e",
    "circuitId": "1",
    "containerAddress": "0xe2e5ffd861c8a0b50ce21a7bcbdd6bb5aac250ab",
    "readState": "LIVE_READ"
  },
  "provenance": {
    "subject": "X Layer TapeOut factory implementation",
    "implementation": "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a",
    "state": "WAIVED", "verified": false, "scope": "factory provenance only"
  },
  "capsuleRoot": "0x34e63f94f231724c12980926548d8c87a8069acf426e4a161ca1a08ffb5d0f1a"
}
```

(Full record in `packages/object-model/phase1-capsule-final.json`.) The `circuit.verdict.equivalentOutput: 1`
field is **this capsule's own declaration**, not a verified fact — see §7 for why that caveat is
load-bearing here, not boilerplate.

## 7. X Layer Read — EXECUTED, not a template, with a genuine finding

### It was actually run

`packages/object-model/xlayer-read.ts` reuses the existing, unmodified read-only adapter pattern
(`createHttpReadClient`, `readTapeOutIdentity`, `evaluatePolicy` from `tapeout/adapters/tapeout/`).
`packages/object-model/xlayer-live-read.test.ts` (run via `npx vitest run --config vitest.live.config.ts`, kept out
of the default offline `npm test` because it needs live network access) executed it for real:

- **Chain ID:** 196 (confirmed: `eth_chainId -> 0xc4`)
- **RPC used:** `https://rpc.xlayer.tech` (the primary endpoint in `docs/PHASE0.md` §1.3 — it
  answered on this run; `xlayer-read.ts`'s file header records that an earlier `curl` probe from
  this same sandbox saw that host's TLS handshake complete and then time out, so the code always
  re-probes and records every attempt rather than assuming either outcome)
- **Block number:** `77369565` (the mandate-input read) through `77369748` (the capsule-assembly
  read) — four reads a few seconds apart, block advancing each time, confirming this hit a live,
  progressing chain, not a cached or fake response
- **Factory/processor code:** present (`eth_getCode` non-empty for both, via `readTapeOutIdentity`);
  EIP-1967 implementation slot verified to equal the pinned `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`
- **Container address derived:** `0xe2e5ffd861c8a0b50ce21a7bcbdd6bb5aac250ab`
- **Eval result for the mandate's derived input `0x01`:** output `0x01`

Raw results: `packages/object-model/xlayer-read-result.json` (single read) and
`packages/object-model/xlayer-onchain-truth-table.json` (all 4 inputs).

### The genuine finding: the deployed circuit's real behavior differs from what was assumed

Reading all four possible 2-bit inputs against the real, already-deployed evaluation circuit
(processor `0x839bdd6fa7a66416a609a735e11de5411b98574e`, circuit 1) gave:

| Input | Real on-chain output |
|---|---|
| 0x00 | 0x00 |
| 0x01 | 0x01 |
| 0x02 | 0x01 |
| 0x03 | 0x00 |

That is **XOR** of the two input bits, not the **AND** Phase 1's own local circuit model (§4)
assumes. No verified source (TAP-02, TAP-10, or the adapter's own ABI comments) documents this
circuit's gate netlist beyond its arity, so there was no way to know this without executing the
live read — which is exactly why `docs/PHASE1-ENTRY.md` step 6 requires it rather than a
template. `packages/object-model/xlayer-onchain-circuit-note.json` records the comparison directly:
`localCircuitOutput: "0x00"`, `liveReadOutput: "0x01"`, `liveAndLocalOutputsMatch: false`.

This does not invalidate the already-verified pieces (§3's real mandate decision, §4/§5's local
circuit and its replay, §2/§6's real hashes) — it means one specific claim the prior pass implied
("the deployed TapeOut circuit implements this mandate's AND logic") was never actually verified
and, now that it has been checked, is false. The capsule's `verdict.equivalentOutput` field is
accordingly labeled a **declaration, not a verified fact** (`xlayer-read.ts`'s `verdictVerified: false`
on every read result), matching the pre-existing adapter's own stance that an undeclared verdict
means "no claim of equivalence" (`tapeout/adapters/tapeout/src/evaluation.ts`,
`VERDICT_UNDECLARED`).

### What this means for "the X Layer read reproduces the mandate decision"

It does not, for the reason above, and this document does not claim that it does. What is true and
verified: the read was executed for real, against the real deployed factory and circuit, on real
chain 196, with real block numbers and a real container address — not a template, not a simulation.

## 8. Factory Provenance Gate Status

Unchanged from `docs/PHASE0.md` §1.5: **WAIVED, not PASS**, scoped to
`factoryImplementationSourceVerification` and `factoryInitializerNumericSemantics` for
`0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a` only. `factoryImplementationCompatibility` and
`overallFeasibilityGate` stay `BLOCKED`. Every artifact in `packages/object-model/` carries this label verbatim
(imported from `@tapeout/evidence-capsules`'s `FACTORY_PROVENANCE_LABEL` where structurally
possible, so it cannot drift from the one source of truth).

## 9. What Was NOT Done (by scope, unchanged from Phase 0/entry)

- No Cambrian API or OKX Onchain OS/MCP keys requested or used.
- No signing, broadcasting, deploying, container opening, or fee spending — confirmed both by code
  review (the adapter has no write method) and by the actual executed reads only ever calling
  `eth_chainId`, `eth_getCode`, `eth_getStorageAt`, `eth_blockNumber`, and `eth_call`.
- No presentation of `evidence-capsule/v2` or this Phase 1 record as an official TapeOut standard.
- No Capsule v3 design (Phase 3 scope) and no multi-circuit REF composition (also Phase 3+ scope).
- Nothing under `tapeout/`, `noema-private/`, or `okx-tapeout-docs/` was modified. `packages/object-model/` gained
  its own `package.json`/`tsconfig.json`/`vitest.config.ts` purely to make the existing `.ts` files
  type-checkable and runnable against the real sources; a small set of Node module-resolution
  symlinks for shared dependencies (`@noema/*`, `@tapeout/*`, `viem`, `zod`, `canonicalize`) was
  added at the workspace root (`/noema-tapeout/node_modules/`, a sibling of
  `tapeout/`, `noema-private/`, and `packages/object-model/`, not inside any of them) because Node's module
  resolution walks up from the *importing file's own directory*, and those packages' source files
  live inside `tapeout/`; nothing inside `tapeout/` or `noema-private/` was written to or edited.

## 10. Code Files

| File | Purpose | Verified |
|---|---|---|
| `synthetic-object.ts` | `PHASE1_SYNTHETIC_OBJECT`, `PHASE1_NOW_MS` | Type-checks against real `EconomicObject`; unchanged |
| `mandate-evaluation.ts` | Mandate, verification receipt, `evaluateMandate` call, circuit-input derivation | Fixed (see §3) |
| `circuit-evaluation.ts` | Phase 1's own 2-bit circuit model | Scope note added (see §4) |
| `circuit-replay.ts` | Independent replay of that model | Scope note added (see §5) |
| `capsule-record.ts` | `createPhase1Capsule`, real root computation | Rewritten (see §6) |
| `xlayer-read.ts` | Real, executable X Layer read (`executeXLayerRead`) | Rewritten from template to execution (see §7) |
| `phase1.test.ts` | 37 deterministic, offline unit/integration tests | All passing |
| `xlayer-live-read.test.ts` | 3 live, network-dependent tests; run explicitly | All passing (this run) |
| `tsconfig.json`, `package.json`, `vitest.config.ts`, `vitest.live.config.ts` | Make the above type-check and run | New, added this pass |

## 11. How to reproduce

```bash
cd phase1
npm install          # already run; installs typescript, vitest, viem, zod, canonicalize
npx tsc --noEmit      # typecheck: passes, 0 errors
npx vitest run        # 37 deterministic tests: all passing
npx vitest run --config vitest.live.config.ts   # 3 live X Layer reads: all passing (needs network)
```

## 12. Summary Table

| Item | Status | Value/Location |
|---|---|---|
| Synthetic Object ID | Real, type-checked | `obj:phase1-custody-bond-2026` |
| Object Root | Real, computed | `0xac50d76f...482d1fd` |
| Evidence Root | Real, computed | `0x53bfc2a6...abbe9d2a` |
| Mandate Decision | Real, from `evaluateMandate` | `BLOCK` (3 independent reasons, §3) |
| Local Circuit Input/Output | Real (Phase 1's own circuit) | `0x01` → `0x00` (BLOCK) |
| Replay Match | YES, verified | 37/37 tests passing, incl. 6 replay tests |
| Capsule Record | Real roots + real identity | `phase1-capsule-final.json`, `capsuleRoot` recomputation verified |
| X Layer Read | **EXECUTED**, chain 196, block 77369565-77369748 | `xlayer-read-result.json`, `xlayer-onchain-truth-table.json` |
| Real on-chain circuit behavior | XOR, differs from local AND model | `xlayer-onchain-circuit-note.json` (`liveAndLocalOutputsMatch: false`) |
| Factory Provenance | WAIVED, not PASS | implementation `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a` |

---

**Repository:** noema-tapeout (workspace)
**Phase:** 1 / 6
**Provenance Note:** Factory provenance gate is WAIVED (not PASS); see PHASE0.md §1.5 and
`tapeout/qa/tapeout-integrity.json`. Evidence Capsule (any version, including this Phase 1 record)
is a Noema/adapter artifact, not an official TapeOut standard.
