# Phase 3: Noema on TapeOut, Evidence Capsule v3

**Label: proposed Noema artifact. NOT an official TapeOut standard.**

**Factory provenance: WAIVED, not PASS.** Scope: factory provenance only. This capsule does not verify the factory.

**Demo case: synthetic.** `obj:phase1-custody-bond-2026` is a synthetic Phase 1 object, not a real bond.

**No chain writes.** Nothing was signed, broadcast, deployed, opened in a container, or paid for. The Phase 3 build makes no network calls. Chain facts come from recorded Phase 1 and Phase 2 files, and tests check each one against its source file. `packages/onchain-publish/publish/wallet.key` was not opened. No Cambrian or OKX Onchain OS keys were used (deferred).

## Summary

- Built capsule v3 for `obj:phase1-custody-bond-2026`: `packages/capsule-replay/phase3-capsule.json`.
- Mandate decision: BLOCK, with the same seven reason codes as the Phase 1 record.
- Local AND circuit (2 NAND gates): mandate input `0x01` gives output `0x00` (BLOCK).
- Independent replay: 24 of 24 checks PASS (CLI exit 0).
- Tamper tests: flipped evidence, flipped eval output, and flipped root each make replay FAIL (CLI exit 1). Vitest tamper suite: 9 tests, all passing. One of them changes or deletes every field of the capsule and requires replay to FAIL each time.
- `npx tsc --noEmit`: exit 0. `npx vitest run`: 43 of 43 passing.
- The deployed circuit 1 on the X Layer evaluation processor behaves as XOR. It is shown as recorded live data, labelled not ours. It is not our circuit.
- The tapeout dry run (circuitId 107) is a state-overridden simulation. Nothing was published.

## What was built

| Path | Purpose |
| --- | --- |
| `src/constants.ts` | Labels, provenance, chain constants, as-of time |
| `src/subject.ts` | Subject object (a copy of the Phase 1 object), mandate, verification receipt builder |
| `src/hashing.ts` | Roots through the vendored `@noema/canonicalization`; capsule seal |
| `src/netlist.ts` | NAND netlist encoder (TAP-02 record format), one-beat evaluator, LSB-first bit packing |
| `src/policy.ts` | Wrapper around the vendored `evaluateMandate`; mandate input derivation and encoding |
| `src/evidence.ts` | Evidence section with visible claim states |
| `src/observations.ts` | Recorded LIVE and SIMULATED observations, each with its source file |
| `src/types.ts` | Capsule types |
| `src/capsule.ts` | Builder (`buildCapsule`, `sealCapsule`) |
| `src/exchange.ts` | JSON export, and import with an envelope check (zod). Hashes are checked by replay. |
| `replay/canonical.ts` | RFC 8785 JCS through the `canonicalize` package; Keccak-256 through `viem` |
| `replay/roots.ts` | Re-derives the object root, evidence root, and evidence section |
| `replay/netlist.ts` | Decodes raw NAND bytes and evaluates them |
| `replay/mandate.ts` | Re-implements the seven mandate rules and the decision rule |
| `replay/verify.ts` | Runs the checks and reports PASS or FAIL per check |
| `cli/build-capsule.ts` | Builds the capsule, writes it, and self-checks the written file |
| `cli/replay-capsule.ts` | Replays a capsule file. Optional pins: `--expect-object-root`, `--expect-capsule-root` |
| `tests/` | 43 tests: capsule, netlist, observations, replay, tamper |
| `phase3-capsule.json` | The example capsule |
| `PHASE3-EXIT.md` | Exit checklist with evidence |

Independence of the verifier: `replay/` does not import `src/`, `@noema/canonicalization`, or `@noema/noema-core`. It imports only the `canonicalize` and `viem` packages, plus type-only imports from `@noema/economic-kernel`. It re-implements the roots, the seven mandate rules, the NAND decoder, and the seal.

Limits of that independence: the builder and the verifier share the `canonicalize` and `viem` packages. The replay reads its raw inputs (subject, verification receipt, mandate) from the capsule itself. An altered input is caught only by a pinned root (see Tamper results).

## Capsule schema (v3)

`schemaVersion` is `evidence-capsule/v3-noema-proposed`. `status` is `PROPOSED_NOEMA_ARTIFACT_NOT_TAPEOUT_STANDARD`.

| Section | Contents |
| --- | --- |
| `provenance` | `WAIVED`, `verified: false`, scope "factory provenance only" |
| `demo` | `synthetic: true`, with the synthetic-case text |
| `subject` | Object id and version, `objectRoot`, `evidenceRoot`, root method, and the raw object |
| `snapshot` | `snap:phase1-custody-bond-2026@v1`, `immutable: true`, as-of 2026-12-01T10:00:00.000Z, effective-time basis (`evidence.observedAt`), observation-time basis (`evidence.fetchedAt`) |
| `program` | 2-NAND netlist hex, signal table, truth table, input and output bit meanings, `deployedNetlistPublished: false` |
| `policy` | Raw mandate, policy engine version, decision, full decision receipt, mandate inputs, input encoding, limitations |
| `execution` | `localEval` (LOCAL_EVAL), `liveRead` (LIVE_READ_RECORDED, not ours), `simulated` (SIMULATED, `published: false`) |
| `evidence` | Evidence items (effective and observation times, age at as-of), claims with display status, exceptions, verified and not-verified claim ids |
| `receipt` | Verification receipt, decision receipt, and a JCS plus Keccak-256 hash of each |
| `integrity` | `capsuleRoot`, hashing version, domain, sealed scope |

`capsuleRoot` = Keccak-256 of the JCS of `{domain: "phase3:evidence-capsule-v3:v1", hashingVersion: "noema-hashing-v1", body}`, where `body` is every top-level field except `integrity`.

## Hashing and roots

- `objectRoot` = `0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd`
- `evidenceRoot` = `0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a`

Both equal the values recorded in `packages/object-model/phase1-capsule-final.json`. Tests pin them. The verifier re-derives them independently and gets the same values.

The roots come from the vendored implementation (`tapeout/vendor/noema/packages/canonicalization/src/index.ts`, `noema-hashing-v1`).

**Spec discrepancy (open).** `noema-private/HASHING_SPEC.md` lines 57 to 79 give the evidence-leaf payload, the Merkle pair payload, and the empty-set payload without a `hashingVersion` field. The vendored implementation includes `hashingVersion` in all three. The spec also lists no `hashingVersion` anywhere else. Phase 3 follows the implementation, because the Phase 1 roots were computed with it. A spec-literal implementation would produce different roots. This was not tested. Noema must decide which one is correct.

**Phase 1 gaps closed in Phase 3 (no Phase 1 code changed):**
- Phase 1's verification receipt had empty `objectRoot` and `evidenceRoot`. Phase 3 fills them with the computed roots.
- Phase 1's `capsuleRoot` (`0x34e63f94f231724c12980926548d8c87a8069acf426e4a161ca1a08ffb5d0f1a`) was previously not recomputed. Phase 3 recomputes it from `packages/object-model/phase1-capsule-final.json`, and it matches (`tests/replay.test.ts`).

## Results

### Decision

- Decision: BLOCK.
- Reason codes (seven, same as Phase 1): `MANDATE_ACTIVE`, `VERIFICATION_FAILED`, `OBJECT_PARTIALLY_RESOLVED`, `NOT_PROHIBITED`, `ASSET_CLASS_ALLOWED`, `REQUIRED_CLAIM_COLLATERAL.CUSTODIED_SATISFIED`, `EVIDENCE_AGE_EXCEEDED_API_RESPONSE`.
- Mandate input `0x01`: bit 0 (custody) PASS, bit 1 (NAV evidence age) FAIL.

### Local execution (LOCAL_EVAL)

- The 2-NAND netlist `0x0000000200000300000004000004` (same bytes as `packages/onchain-publish/and-circuit-netlist.json`).
- Local AND truth table: `0x00` to `0x00`, `0x01` to `0x00`, `0x02` to `0x00`, `0x03` to `0x01`.
- Eval on input `0x01` gives output `0x00`, which decodes to BLOCK. The equivalence rule holds.

### Live contrast (LIVE_READ_RECORDED, not ours)

Circuit 1 on processor `0x839bdd6fa7a66416a609a735e11de5411b98574e`, chain 196, read by `eth_call` in earlier phases. The capsule holds the values recorded there. Phase 3 did not re-read them.

| Input | Output | Block | Source |
| --- | --- | --- | --- |
| `0x00` | `0x00` | 77369722 | `packages/object-model/xlayer-onchain-truth-table.json` |
| `0x01` | `0x01` | 77369729 | `packages/object-model/xlayer-onchain-truth-table.json` |
| `0x02` | `0x01` | 77369735 | `packages/object-model/xlayer-onchain-truth-table.json` |
| `0x03` | `0x00` | 77369742 | `packages/object-model/xlayer-onchain-truth-table.json` |

The observed shape is XOR. For input `0x01` the live output (`0x01`) differs from the local AND output (`0x00`). The Phase 2 live XOR table (`packages/onchain-publish/xlayer-live-result.json`) agrees on all four rows.

Three block numbers are recorded for the input `0x01` read, and all three return `0x01`: 77369716 (`packages/object-model/xlayer-read-result.json`), 77369729 (truth table), and 77369748 (`packages/object-model/xlayer-onchain-circuit-note.json`). The capsule records all three and picks none as canonical.

### Simulated dry run (SIMULATED, not published)

- Circuit id `107`, from `eth_call` with state overrides at block 77374023 (`packages/onchain-publish/publish/final-costs-result.json`). Gas estimate 235461.
- Overrides (from `packages/onchain-publish/publish/final-costs.mjs`): the fresh wallet `0xD8E03769d8620af7a11f485C48FC076Fc15cbf46` is given a balance of 0.1 OKB, and 2 Transistors id 0 are injected into that wallet's balance.
- The simulation time (2026-12-01 16:37 UTC) is later than the snapshot as-of time. The capsule's snapshot note says so.
- Circuit 107 is not published. `nextId()` was 106 at this block, so 107 exists only in the simulation. The publishing wallet could not run this call as-is (see the note in the capsule's `execution.simulated`).

### Evidence states

| Claim | Claim state | Display status | Evidence | Declared freshness | Age at as-of |
| --- | --- | --- | --- | --- | --- |
| `claim:phase1-custody-verified` | VERIFIED | VERIFIED | `ev:phase1-custody-filing` (FILING, PRIMARY_SOURCE) | FRESH | 1 day |
| `claim:phase1-nav-stale` | OBSERVED | STALE_NOT_VERIFIED | `ev:phase1-nav-legacy` (API_RESPONSE, REFERENCE_DATA) | STALE | 60 days |
| `claim:phase1-rating-inferred` | INFERRED | INFERRED_NOT_VERIFIED | `ev:phase1-ai-analysis` (DOCUMENT, AI_INFERENCE) | FRESH | 12 hours |

Open exception: `exc:phase1-nav-stale`. The AI-inferred rating is never shown as VERIFIED.

## Replay results

Command: `npx tsx cli/replay-capsule.ts phase3-capsule.json`

Result: `OVERALL PASS (24/24 checks passed)`, exit 0.

The 24 checks:

- Envelope: `envelope:schema`, `envelope:provenance-waived`, `envelope:integrity-labels`
- Subject: `subject:object-root`, `subject:evidence-root`, `subject:identity`
- Receipt roots and evidence: `receipt:verification-roots`, `evidence:section`
- Policy: `policy:decision-receipt`, `policy:decision-label`, `policy:mandate-inputs`
- Program: `program:netlist-hex`, `program:gate-count`, `program:truth-table`
- Execution: `execution:local-input`, `execution:local-output`, `execution:local-decoded`, `execution:equivalence`, `execution:live-label`, `execution:simulated-label`
- Receipt hashes: `receipt:decision-receipt`, `receipt:decision-hash`, `receipt:verification-hash`
- Integrity: `integrity:capsule-root`

With pinned roots (`--expect-object-root` and `--expect-capsule-root` set to the genuine values): `OVERALL PASS (26/26 checks passed)`.

The replay also re-derives the Phase 1 decision from the raw object, verification receipt, and mandate (`policy:decision-receipt`). It produces the same reason codes as the Phase 1 record. The cross-check is on this one input only.

**Not re-checked by replay** (the CLI prints this list every run):

- `execution.liveRead` and `execution.simulated` are recorded observations. Replay checks their labels only.
- `receipt.verificationReceipt` `overallStatus` and checks are recorded verifier output. Replay does not re-run the verifier.
- `subject.object` and `policy.mandate` are raw inputs. Only a pinned `objectRoot` or `capsuleRoot` detects a replaced input.
- Factory provenance is labelled WAIVED, and replay checks that label. It does not verify the factory.

## Tamper results

Each tamper was applied to a copy of the genuine capsule and replayed with the CLI.

| Tamper | Where | Failing checks | Result |
| --- | --- | --- | --- |
| Flipped evidence: last hex digit of `ev:phase1-custody-filing` `contentHash` | `subject.object.evidence[0]` | `subject:object-root`, `subject:evidence-root`, `receipt:verification-roots`, `evidence:section`, `integrity:capsule-root` | FAIL, 19/24, exit 1 |
| Flipped eval output: `0x00` to `0x01` | `execution.localEval.output` | `execution:local-output`, `integrity:capsule-root` | FAIL, 22/24, exit 1 |
| Flipped root: last hex digit of `integrity.capsuleRoot` | `integrity.capsuleRoot` | `integrity:capsule-root` | FAIL, 23/24, exit 1 |

Vitest tamper suite (`tests/tamper.test.ts`, 9 tests, all passing):

- Baseline: the untouched capsule passes.
- The three required tampers above. Each FAILs with the check ids listed.
- Flipped evidence in the evidence section only: `evidence:section` FAILs. `integrity:capsule-root` also FAILs, because the section is inside the sealed body.
- Flipped object root in the subject section: `subject:object-root` FAILs.
- Eval output flipped and re-sealed (the capsule root recomputed to match): `integrity:capsule-root` PASSes, but `execution:local-output` still FAILs. Replay recomputes the eval, so a matching seal is not enough.
- Forged evidence with a consistent re-seal: internal replay PASSes. Against the pinned `objectRoot` and `capsuleRoot`, the same forged capsule FAILs (`pin:object-root`, `pin:capsule-root`). The genuine capsule passes the same pins.
- Field coverage: for every path in the capsule (each key and array element, at any depth), changing the value or deleting it makes replay FAIL. A scan before this fix found one field that replay did not check: `integrity.sealedScope`. Replay now checks it with the other integrity labels.

What this means: a self-consistent forgery is not detectable from the capsule alone. Detection needs an externally published root. Phase 3 does not publish roots. It accepts pins as flags.

## Simulated vs onchain

| Item | Label | Source | On chain? | What it shows |
| --- | --- | --- | --- | --- |
| Local AND evaluation | LOCAL_EVAL | `src/netlist.ts` | No | Our circuit's behaviour on the 4 inputs |
| Circuit 1 truth table | LIVE_READ_RECORDED | Phase 1 and Phase 2 records | Yes, read earlier | Deployed circuit behaves as XOR |
| Circuit 107 tapeout dry run | SIMULATED | `packages/onchain-publish/publish/final-costs-result.json` | No (state-overridden `eth_call`) | The tapeout call would return 107 under the overrides |
| Our AND circuit | none | none | No | Not published (Phase 2 Path A is blocked) |

## Deviations from the scaffold

- `tsconfig.json`: the path aliases for `viem`, `zod`, and `canonicalize` were removed. With them, tsx resolved `viem` for the vendored canonicalization code to its CJS build, and the ESM named import `keccak256` failed at runtime. Without them, `tsc` is still clean and the CLI runs.

## Discrepancies found

1. **HASHING_SPEC vs implementation.** The spec omits `hashingVersion` from the evidence-leaf, Merkle, and empty-set payloads. The implementation includes it. Phase 3 follows the implementation. Open.
2. **Darwin circuit id.** `packages/onchain-publish/create-processor/CREATE-PROCESSOR.md` (line 85) says the Darwin tapeout returns circuit id 10. `packages/onchain-publish/create-processor/simulate-tapeout-darwin-result.json` records `0x0b` (11) at block 77375912. Not used in the capsule. Open.
3. **Phase 1 input `0x01` block numbers.** Three different blocks are recorded (see Live contrast). All are kept.
4. **Phase 1 verification receipt.** Roots were left empty. Phase 3 fills them. Phase 1 code is unchanged.
5. **Phase 1 live circuit.** The live circuit is XOR, not the AND the Phase 1 local circuit assumes. This is already recorded as Phase 1 exit criterion 8 (FAIL).
6. **Phase 2 mandate variants.** `packages/onchain-publish/mandate-variants.ts` changes several fields together with the NAV bit. Its two-bit table does not test each field alone. The capsule says so in `policy.limitations`.
7. **Missing file.** `packages/onchain-publish/publish/transistors-final-verify-result.json` does not exist. Not cited.

## Limitations

- The live and simulated values are recorded, not re-read in Phase 3. The tests check them against their source files.
- `immutable: true` in the snapshot is a declared field, sealed by the capsule root. Nothing enforces storage immutability.
- The circuit is a two-bit slice of the mandate decision for this one object and mandate. It is not `evaluateMandate` in general. Replay re-implements the seven rules for this mandate only.
- The verifier's `overallStatus` is recorded input, not re-computed.
- Tamper detection needs a pin recorded outside this repository. The capsule does not carry one.
- Nothing was run on chain. Publication of our AND circuit is still blocked (Phase 2).

## Reproduce

```
cd phase3
npx tsc --noEmit
npx vitest run
npx tsx cli/build-capsule.ts phase3-capsule.json
npx tsx cli/replay-capsule.ts phase3-capsule.json        # exit 0, 24/24
```

To see a failure, copy the capsule, change one value (for example `execution.localEval.output`), and replay the copy. The exit code is 1.

npm scripts: `npm run capsule:build` and `npm run capsule:replay`.

## Phase 4 should build on

1. Resolve the `hashingVersion` question in `HASHING_SPEC.md` or in the implementation. Make the fix upstream in Noema, not in Phase 3.
2. Publish `objectRoot` and `capsuleRoot` somewhere outside the capsule, so tampering is detectable without trusting the file.
3. Add a read-only re-check job: re-read the recorded circuit observations at a pinned block before each release, and keep the labels.
4. Replace the replay's re-implemented mandate rules with a differential check against the vendored `evaluateMandate` over more inputs.
5. Resolve the Darwin circuit id discrepancy before any publication plan uses it.
6. Keep Phase 2's publication blocker in view (`packages/onchain-publish/BLOCKERS.md`). Our AND circuit cannot be used as a live capsule until it is published.
7. Keep the factory-provenance label WAIVED until a real provenance check exists.
