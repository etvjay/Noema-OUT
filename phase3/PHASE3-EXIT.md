# Phase 3 exit checklist

**Label: proposed Noema artifact. NOT an official TapeOut standard.**
**Factory provenance: WAIVED, not PASS.** The demo case is synthetic.

## Result

- All required checks pass: `npx tsc --noEmit` (exit 0), `npx vitest run` (43 of 43), independent replay (24 of 24, exit 0), and the three required tamper cases (each replay FAIL, exit 1).
- One criterion is PARTIAL (#16): hashing follows the vendored Noema code, which differs from the HASHING_SPEC text in three payloads. Noema has to decide which one is correct.
- Open items (#37, #38, #41, #44) are carried forward and recorded in `PHASE3.md`.

The evidence below comes from the final run of each command, after the last code change.

## 1. Required deliverables

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | `phase3/PHASE3.md` covers build, schema, replay, tamper, simulated vs onchain, discrepancies, limitations, and Phase 4 | PASS | File present with those sections. |
| 2 | Capsule builder | PASS | `src/capsule.ts` (`buildCapsule`, `sealCapsule`) and `cli/build-capsule.ts`. A fresh build written to a temp path is byte-identical to `phase3-capsule.json` (`cmp`). Self-check: `PASS (24/24 checks passed)`. |
| 3 | JSON export and import | PASS | `src/exchange.ts`. `tests/capsule.test.ts`: export, import, and re-export give identical text. Non-JSON input, a missing integrity section, a verified factory, and an official label are each rejected. `tests/replay.test.ts`: an exported and re-imported capsule replays PASS. |
| 4 | Independent replay re-derives objectRoot, evidenceRoot, eval output, and capsuleRoot | PASS | `replay/` imports nothing from `src/` or `@noema/canonicalization`. It uses type-only imports from `@noema/economic-kernel`, plus `canonicalize` and `viem`. `npx tsx cli/replay-capsule.ts phase3-capsule.json`: `OVERALL PASS (24/24 checks passed)`, exit 0. |
| 5 | Tamper: flipped evidence makes replay FAIL | PASS | CLI on a copy: `OVERALL FAIL (19/24 checks passed)`, exit 1. Failing: `subject:object-root`, `subject:evidence-root`, `receipt:verification-roots`, `evidence:section`, `integrity:capsule-root`. |
| 6 | Tamper: flipped eval output makes replay FAIL | PASS | CLI on a copy: `OVERALL FAIL (22/24 checks passed)`, exit 1. Failing: `execution:local-output`, `integrity:capsule-root`. |
| 7 | Tamper: flipped root makes replay FAIL | PASS | CLI on a copy: `OVERALL FAIL (23/24 checks passed)`, exit 1. Failing: `integrity:capsule-root`. |
| 8 | At least three tamper tests | PASS | `tests/tamper.test.ts`: 9 tests pass. They cover the three cases above, an eval flip re-sealed to match the root (still FAILs), a forged capsule re-sealed consistently (passes internal replay, FAILs against pinned roots), and the field coverage test (#9). |
| 9 | Changing or deleting any field makes replay FAIL | PASS | `tests/tamper.test.ts`, "every field is covered by replay", checks every path in the capsule. A scan of leaf fields before the fix in this session gave 706 FAIL and 2 PASS out of 708 cases. The two passes were `integrity.sealedScope`, changed and deleted. Replay now checks that label, and the test passes. |
| 10 | `npx tsc --noEmit` clean | PASS | Exit 0. |
| 11 | `npx vitest run` passing | PASS | 5 files, 43 of 43 tests. All 43 were written for this phase: 12 capsule, 7 netlist, 5 observations, 10 replay, 9 tamper. |
| 12 | Both CLI scripts work | PASS | Build prints the label, the roots, and `self-check replay: PASS (24/24 checks passed)`. Replay: exit 0, 24/24. Replay with both pinned roots: exit 0, 26/26. |
| 13 | Capsule for obj:phase1-custody-bond-2026 | PASS | `subject.objectId` is `obj:phase1-custody-bond-2026`. `subject:identity` PASS. Replay PASS. |

## 2. Content requirements

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 14 | Subject is the Phase 1 synthetic object, with its roots | PASS | objectRoot `0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd` and evidenceRoot `0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a` both equal the values in `phase1/phase1-capsule-final.json`. Tests pin them. |
| 15 | Phase 1 capsuleRoot recomputed | PASS | `tests/replay.test.ts` recomputes `0x34e63f94f231724c12980926548d8c87a8069acf426e4a161ca1a08ffb5d0f1a` from `phase1/phase1-capsule-final.json` and gets the same value. This closes a gap that Phase 1 left open. |
| 16 | Hashing per HASHING_SPEC (RFC 8785 JCS, Keccak-256) | PARTIAL | JCS and Keccak-256 are used. The vendored code also includes `hashingVersion` in the evidence-leaf, Merkle-pair, and empty-set payloads. HASHING_SPEC lines 57 to 79 do not. Phase 3 follows the code, because the Phase 1 roots were computed that way. A spec-literal build was not produced or tested. Noema must decide. |
| 17 | Snapshot: explicit as-of, effective vs observation time, immutable version | PASS (caveat) | `snapshot`: `asOfIso` 2026-12-01T10:00:00.000Z; effective basis `evidence.observedAt`; observation basis `evidence.fetchedAt`; `snap:phase1-custody-bond-2026@v1`; `immutable: true`. Caveat: `immutable` is a declared field. Nothing enforces it. |
| 18 | Program: 2-NAND AND netlist with its truth table | PASS | Netlist `0x0000000200000300000004000004` equals `phase2/and-circuit-netlist.json` (`tests/netlist.test.ts`). Truth table: 0x00 to 0x00, 0x01 to 0x00, 0x02 to 0x00, 0x03 to 0x01. |
| 19 | Policy: mandate and evaluateMandate decision with reasons | PASS | Decision BLOCK, with seven reason codes that match the Phase 1 record (`tests/capsule.test.ts`). Replay re-derives the decision with its own rules: `policy:decision-receipt` PASS. |
| 20 | Local eval: input 0x01, output 0x00 (BLOCK) | PASS | `execution.localEval` label `LOCAL_EVAL`. `execution:local-output` PASS. |
| 21 | Live circuit 1 shown for contrast, labelled live and not ours | PASS | `execution.liveRead` label `LIVE_READ_RECORDED`, ownership "NOT OURS", `matchesPhase3AndCircuit: false`. The values are the recorded Phase 1 and Phase 2 reads. Phase 3 did not re-read them. |
| 22 | Tapeout dry run labelled simulated, circuitId 107, not published | PASS | `execution.simulated` label `SIMULATED`, `published: false`. Circuit 107 is not published. `nextId()` was 106 at block 77374023 (`phase2/publish/final-costs-result.json`). |
| 23 | Evidence states visible; AI inference never silently VERIFIED | PASS | Custody claim VERIFIED. NAV claim STALE_NOT_VERIFIED, with open exception `exc:phase1-nav-stale`. Rating claim, from AI inference, INFERRED_NOT_VERIFIED. `evidence:section` PASS. |
| 24 | Receipt a second party can check | PASS (caveat) | The decision receipt is re-derived and hashed (`receipt:decision-receipt`, `receipt:decision-hash` PASS). The verifier's `overallStatus` is recorded output and is not re-run. |
| 25 | capsuleRoot seals the body; scope declared | PASS | `integrity:capsule-root` PASS. `envelope:integrity-labels` checks the domain, the hashingVersion, and the sealedScope. The sealedScope check was added in this session (#9). |
| 26 | Demo case synthetic and labelled | PASS | `demo.synthetic: true`, with label text. The build CLI prints "Demo case is synthetic". |
| 27 | Factory provenance WAIVED, stated in every artifact | PASS (caveat) | `provenance.state: WAIVED`, `verified: false`. `envelope:provenance-waived` PASS. Every hand-written Phase 3 file has a header line with WAIVED. The capsule and PHASE3.md state it too. The generated `package-lock.json` has no label. |
| 28 | Proposed Noema artifact label in every file | PASS (caveat) | Same scope as #27. Every hand-written file has the header. The capsule and PHASE3.md carry the label text. `package-lock.json` is excluded because it is generated. |

## 3. Safety and scope

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 29 | No Cambrian or OKX Onchain OS keys | PASS | Scan of `src`, `replay`, `cli`, and `tests` finds no key or credential use. The one match is a documentation path in a comment (`okx-tapeout-docs/tap-TAP-02.md`). |
| 30 | No network calls in Phase 3 code | PASS | Scan for fetch, http(s), rpc, and RPC clients finds nothing in `src`, `replay`, `cli`, or `tests`. Chain facts come from recorded files. |
| 31 | No signing, broadcast, deployment, container, or fee spend | PASS | Scan for sendTransaction, writeContract, signTransaction, privateKey, and walletClient finds nothing. |
| 32 | `phase2/publish/wallet.key` not opened | PASS | No Phase 3 code references it. PHASE3.md mentions it only as a statement that it was not opened. |
| 33 | `tapeout/`, `noema-private/`, `okx-tapeout-docs/` not modified | PASS | A search for files newer than `phase3/package.json` outside `phase3/` returns 0 files. The three directories were last changed on Dec 1 between 15:25 and 15:56, before the Phase 3 scaffold (Dec 2, 05:57). |
| 34 | No writes outside `phase3/` | PASS | Same search: 0 files. Scratch output went to `/tmp` and was removed. |
| 35 | Nothing committed | PASS | The workspace root is not a git repository. No commit was made. |
| 36 | Scratch files removed | PASS | `.tmp-fuzz.ts` and the `/tmp` scratch files were removed. `phase3/` holds only the deliverables and the scaffold. |

## 4. Discrepancies and open items

| # | Item | Status | Note |
| --- | --- | --- | --- |
| 37 | HASHING_SPEC omits `hashingVersion` in three payloads | OPEN | See #16. |
| 38 | Darwin circuit id: CREATE-PROCESSOR.md says 10; the result file records 0x0b (11) | OPEN | Not used in the capsule. |
| 39 | Input 0x01 has three recorded block numbers (77369716, 77369729, 77369748); all return 0x01 | RECORDED | None is picked as canonical. |
| 40 | Phase 1 verification receipt had empty roots | CLOSED IN PHASE 3 | Phase 3 fills them. Phase 1 code is unchanged. |
| 41 | Live circuit 1 is XOR, not AND | CARRIED | Phase 1 criterion 8 stays FAIL (`phase1/PHASE1-EXIT.md`). Phase 3 does not change it. |
| 42 | Phase 2 mandate variants change several fields with the NAV bit | RECORDED | Listed in `policy.limitations` in the capsule. |
| 43 | `phase2/publish/transistors-final-verify-result.json` does not exist | NOT CITED | Nothing in Phase 3 depends on it. |
| 44 | Our AND circuit is not published | CARRIED | Phase 2 is blocked (`phase2/BLOCKERS.md`). The capsule labels our circuit as unpublished. |
| 45 | Simulation block 77374023 and Darwin block 77375912 are later than the snapshot time | RECORDED | Stated in the capsule. |

## 5. Changes made during final validation

- Replay now checks `integrity.sealedScope`. Before this, changing or deleting that label did not fail replay. A regression test covers every field (#9).
- The field coverage test needs more than vitest's 5-second default, so it has a 60-second timeout. It took 3.6 to 7.8 seconds in the runs here.
- Every hand-written Phase 3 file now starts with the proposed-artifact and WAIVED header. These are comments only. The capsule did not change: its root is the same, and a rebuild is byte-identical.
- PHASE3.md now says circuit 107 "is not published," not "does not exist on chain." The narrower wording matches the evidence.

## 6. Limits that remain

- Replay does not re-run the verifier, does not read the chain, and does not verify factory provenance.
- A self-consistent forgery is detected only when the object root or capsule root is pinned from outside the capsule.
- The builder and replay share the `canonicalize` and `viem` packages, so they are not fully independent.
- Replay re-implements the mandate rules for this one mandate only. A differential check over more inputs is a Phase 4 task.

## 7. Commands behind the evidence

```
cd phase3
npx tsc --noEmit
npx vitest run
npx tsx cli/build-capsule.ts <tmp-path>      # then cmp with phase3-capsule.json
npx tsx cli/replay-capsule.ts phase3-capsule.json
npx tsx cli/replay-capsule.ts phase3-capsule.json --expect-object-root=0xac50d7... --expect-capsule-root=0xb31d48...
npx tsx cli/replay-capsule.ts <copy with evidence flipped>   # exit 1, 19/24
npx tsx cli/replay-capsule.ts <copy with eval output flipped> # exit 1, 22/24
npx tsx cli/replay-capsule.ts <copy with root flipped>        # exit 1, 23/24
```

## Verdict

Phase 3 meets every required check. Criterion 16 is PARTIAL. The capsule is a proposed Noema artifact. Its roots must not be treated as a Noema standard until the hashingVersion question (#37) is decided.
