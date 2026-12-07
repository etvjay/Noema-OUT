# Phase 5 exit

Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).

**Result: PASS for the Phase 5 build and tests.** The Phase 4 open items are not closed. Phase 4 item 46 stays OPEN, because the pins are recorded inside this repository, not outside it.

Record: 2026-12-02, Node v24.22.1, TypeScript 5.9.3. Commands run from `phase5/` unless stated.

## 1. Criteria

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Full Economic Object for `obj:phase1-custody-bond-2026`: identity, representation, rights and obligations, evidence and time | PASS | `npm run demo -- --object` prints all four parts. The test "leads with the Economic Object, before any case or consumer" passes. |
| 2 | Case A, stale NAV: the object stays visible and the NAV claim is STALE | PASS | Checks A.1 to A.7: 7 of 7 PASS. `tests/cases.test.ts`, Case A: 3 tests pass. |
| 3 | Case B, conflicting evidence: the object shows CONFLICTING and hides nothing | PASS | Checks B.1 to B.6: 6 of 6 PASS. `tests/cases.test.ts`, Case B: 4 tests pass. |
| 4 | Case C, tampered capsule: replay FAILs visibly | PASS | Naive edit: exit 1, 19/24 internal and 19/26 pinned, with FAIL lines. Checks C.1 to C.8: 8 of 8 PASS. `tests/tamper.test.ts` (9 tests) passes. |
| 5 | Each case states what the object does and does not prove | PASS | Each case prints "Proves" and "Does not prove". `tests/cases.test.ts` has a "states what it proves and does not prove" test for A, B, and C. |
| 6 | Readable demo CLI and script | PASS | `cli/demo.ts`, `cli/replay.ts`, and `DEMO.md`. |
| 7 | UX walkthrough under five minutes, starting from the object | PASS for the command path. Human timing not measured. | `DEMO.md` steps 1 to 6. Each command runs in about 1.1 to 1.3 s. No judge has timed the walkthrough. |
| 8 | Walkthrough covers the first look, roots, replay, tampering, and failure | PASS | `DEMO.md` steps 1 to 5, with commands and expected exit codes. |
| 9 | Commercial value on one page, honest | PASS | `PHASE5.md` section 5. The revenue model is not decided, and the page says that no user or price evidence exists. |
| 10 | Trust boundaries: proves, does not prove, WAIVED, simulated, blocked | PASS | `PHASE5.md` section 6. |
| 11 | `npx tsc --noEmit` is clean | PASS | Exit 0. |
| 12 | `npx vitest run` passes | PASS | 6 files, 51 of 51 tests. |
| 13 | Demo tests: each adversarial case gives the stated object state | PASS | `tests/cases.test.ts` (13 tests) and `tests/demo.test.ts` (10 tests). |
| 14 | A test that the demo never presents the mandate as the product | PASS | `tests/demo.test.ts`, describe "the mandate is one consumer, not the product" (6 tests). Includes "names no mandate, decision, or outcome in the object section" and "tags every line that states a decision outcome with CONSUMER, in sections 1 to 3". |
| 15 | No Cambrian or OKX Onchain OS keys | PASS | A scan of `src/`, `cli/`, and `tests/` finds no key, Cambrian, or Onchain OS reference. Both remain deferred. |
| 16 | Output files: `PHASE5.md`, code and tests, `PHASE5-EXIT.md`, `DEMO.md`, `SUBMISSION-DRAFT.md` | PASS | All exist. `SUBMISSION-DRAFT.md` is a draft and has not been submitted. |
| 17 | Nothing changed in `tapeout/`, `noema-private/`, or `okx-tapeout-docs/` | PASS | The scope check finds no file in the workspace outside `phase5/` that is newer than `phase5-prompt.md`. |
| 18 | No commits | PASS | This workspace is not a git repository. Nothing was committed. |
| 19 | No signing, broadcasting, deploying, containers, or fee spend | PASS | No such code in `phase5/`. The Phase 4 verifier ran read-only. No chain call was made. |
| 20 | Labels kept | PASS | The artifact, WAIVED, SYNTHETIC, SIMULATED, and XOR labels print in the demo and replay output. |

## 2. Phase 4 items this phase touches

| Phase 4 item | Before | After | Note |
| --- | --- | --- | --- |
| 46. Commitment not pinned outside this repository | OPEN | OPEN | `phase5/src/pins.ts` records objectRoot, capsuleRoot, and commitmentDigest. The Phase 4 verifier accepts them (exit 0). Changing one digit fails (exit 1). The values are still inside this repository, so they are not external. |
| 39. Real factory provenance check | OPEN | OPEN | The WAIVED label is kept. A waiver is not a check. |
| 44. Blocker 1 or 2 | OPEN | OPEN | No publication. |
| 50. HASHING_SPEC amendment | OPEN | OPEN | A Phase 6 item. |
| 53. Live circuit is XOR, not AND | CARRIED (FAIL) | CARRIED (FAIL) | The demo states it. Nothing changed. |
| 54. Phase 3 verifier FAIL, NAV 60 days old | CARRIED | CARRIED | Case A shows the same NAV freshness FAIL. |

## 3. Evidence record

| Check | Command | Exit | Key output |
| --- | --- | --- | --- |
| Type check | `npx tsc --noEmit` | 0 | No errors |
| Tests | `npx vitest run` | 0 | `Test Files 6 passed (6)`, `Tests 51 passed (51)` |
| Full demo | `npm run demo` | 0 | `OVERALL PASS (9/9 self-checks PASS)` |
| Object only | `npm run demo -- --object` | 0 | `Self-checks: PASS.` |
| Replay | `npm run replay` | 0 | `OVERALL PASS (24/24 checks passed)` |
| Replay, pinned | `npm run replay -- --pinned` | 0 | `OVERALL PASS (26/26 checks passed)` |
| Tamper: NAV, pinned | `npm run replay -- --tamper=nav-freshness --pinned` | 1 | `OVERALL FAIL (19/26 checks passed)` |
| Tamper: eval output | `npm run replay -- --tamper=eval-output` | 1 | `OVERALL FAIL (22/24 checks passed)` |
| Forgery | `npm run replay -- --tamper=forged` | 0 | `OVERALL PASS (24/24 checks passed)`, with the by-design note |
| Forgery, pinned | `npm run replay -- --tamper=forged --pinned` | 1 | `OVERALL FAIL (24/26 checks passed)` |
| Phase 4 verifier, Phase 5 pins | `npm run receipt:verify -- --expect-...` in `phase4/` | 0 | `VERIFIED against external pins: object root, capsule root, commitment digest` |
| Phase 4 verifier, no pins | `npm run receipt:verify` in `phase4/` | 0 | `VERIFIED for internal consistency only: no external pin supplied` |
| Phase 4 verifier, one digit changed | same, with the commitment pin changed | 1 | `FAIL pin:commitment-digest` |
| Capsule hashes | `sha256sum phase1/phase1-capsule-final.json phase3/phase3-capsule.json`, from the repository root | 0 | `561989fc...77f3` and `a95231a7...17e3`, equal to the pins |

## 4. Findings not fixed in Phase 5

1. The status, display, verifier, and mandate read different inputs: claim states and exception types, a freshness flag, and evidence age. See `PHASE5.md` section 7.
2. The vendored code does not detect conflicts.
3. AUTHORIZED_ATTESTOR is a label, not a checked credential.
4. The pins are inside this repository, so the forgery check is only as strong as the place the pins are kept.
5. The replay's verification-hash detail shows the stored value only.
6. The sample object has empty identifiers, representations, parties, rights, obligations, and restrictions.
7. The 7-day window is a demo policy.
8. BLOCK and CONDITIONAL share output bit 0 in the 1-bit circuit.

## 5. Scope and safety

- **Changed:** only `phase5/`. The new files are `src/`, `cli/`, `tests/`, the package files, and the four documents.
- **Not changed:** `tapeout/`, `noema-private/`, `okx-tapeout-docs/`, and the phase0 to phase4 folders. The scope check runs again after the documents are written.
- **Not done:** commit, signing, broadcasting, deploying, containers, fee spend, chain writes, and Cambrian or Onchain OS keys.
- **Temporary files:** the run logs in `/tmp` are removed at the end. `node_modules` stays in `phase5/`, because the demo needs it to run.

## 6. Open items carried forward

- Item 46 (external pins), item 39 (factory provenance), item 44 (publication blockers), item 50 (HASHING_SPEC), item 51 (Darwin circuit ID), item 53 (XOR, FAIL), and item 54 (Phase 3 verifier FAIL).
- Phase 6 should freeze the items in `PHASE5.md` section 8.

## 7. Verdict

The Phase 5 build passes. The Phase 4 exit is unchanged. Item 46 is still open, and Phase 5 does not change the publication status.
