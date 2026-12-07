# Phase 6 exit

Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).

Date: 2 December 2026 (UTC). Scope: new files under `phase6/` only. This is an internal exit record for Jason. It is not part of the submission.

Handoff format follows `noema-private/AGENTS.md`. The tests, receipts, and blockers are listed below. "Tests pass" is not the handoff. Paths are relative to the workspace root.

## 1. Result

Phase 6 exits with the package complete and the open items listed. Nothing was submitted, committed, signed, broadcast, deployed, or paid for.

Needs Jason's decision or input:

- Six `[TODO: Jason]` fields in `phase6/SUBMISSION.md` (sections 3, 7, 8, 9, 10, and 13).
- Revenue channel (`phase6/PHASE6.md` section 3) and existing-project status (section 4).
- Phase 4 manifest check: 324 PASS, 1 FAIL. Rebuild the manifest, or disclose it as it stands (`phase6/PHASE6.md` section 5.7).
- Video recording from `phase6/VIDEO-SCRIPT.md`, and the form (Google sign-in). The form is not submitted.

## 2. Exit checklist

| # | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Frozen and open items recorded, with test counts | PASS | `phase6/FROZEN.md` (F1 to F20, O1 to O25, section 3) |
| 2 | Economic Object leads the submission; the mandate is one labelled reader (CONSUMER) | PASS | `phase6/SUBMISSION.md` section 1; `phase6/README.md` |
| 3 | Resolution (a): live read-only X Layer check in the demo path, six read methods, other methods refused | PASS | Section 3; `phase6/src/rpc.ts`; `phase6/tests/readonly-rpc.test.ts` |
| 4 | Resolution (b): one revenue model chosen | PASS (chosen; not validated) | `phase6/PHASE6.md` section 3 |
| 5 | Resolution (c): existing-project facts gathered | PASS (facts); Jason decides the status | `phase6/PHASE6.md` section 4 |
| 6 | Submission draft, not submitted | PASS; six TODO fields open | `phase6/SUBMISSION.md` |
| 7 | Video script; its commands rerun | PASS (script and commands); recording open | `phase6/VIDEO-SCRIPT.md`; `phase6/evidence/verification/video-commands/` |
| 8 | README with how to run; the run passes from a clean copy | PASS | `phase6/README.md`; `phase6/evidence/verification/clean-copy/` |
| 9 | Internal record | PASS | `phase6/PHASE6.md` |
| 10 | Cited file paths in the Phase 6 documents exist | PASS; `MANIFEST.sha256` is written last, so the check reports only that name | `phase6/evidence/verification/doc-paths.txt` |
| 11 | Type checks and tests, phases 1 to 6 | PASS, except one Phase 4 test (row 13) | Section 4 |
| 12 | Demos, phase 5 and phase 6 | PASS | Section 4 |
| 13 | Phase 4 vitest and manifest verify | FAIL; open and disclosed | Section 4; `phase6/evidence/verification/phase4-manifest-verify.log`; FROZEN O17 |
| 14 | Fresh copy, both modes (no root links, and with root links) | PASS | `phase6/evidence/verification/clean-copy/nolinks/summary.txt`; `phase6/evidence/verification/clean-copy/links/summary.txt` |
| 15 | Protected trees unchanged | PASS | `phase6/evidence/verification/snapshots/compare-after-3.txt` |
| 16 | Live receipt | PASS, 6 of 6 | `phase6/receipts/xlayer-readonly-latest.json`; Section 3 |
| 17 | Wallet key file: not in any copy, and not read by Phase 6 code | PASS, with the disclosure in row 18 | `phase6/evidence/verification/clean-copy/*/copy-key-like-names.txt` (0 lines in both modes); Section 5 |
| 18 | Disclosure: one text search of `phase2/` read the key file's bytes; nothing was printed or copied | Disclosed (FROZEN F20; `phase6/PHASE6.md` section 6) | `phase6/PHASE6.md` section 6 |
| 19 | No commit, signature, broadcast, deployment, fee, form submission, or Cambrian and OKX key use | PASS | `phase6/PHASE6.md` section 6 |
| 20 | Integrity manifest for `phase6/` | PASS | `phase6/MANIFEST.sha256` (`sha256sum -c`) |

## 3. Live read-only check

- Receipt: `phase6/receipts/xlayer-readonly-latest.json`, schema `phase6-xlayer-readonly/v1`.
- Freeze run: observed 2 December 2026 at 14:09:48 UTC, blocks 77451553 to 77451556, reads at `latest`. Overall PASS, 6 of 6.
- Clean-copy runs: `links` at 14:28:07 UTC (blocks 77452654 to 77452659) and `nolinks` at 14:30:24 UTC (blocks 77452790 to 77452793). Each is 6 of 6 PASS. Their receipts were written inside the temporary copy and deleted. Their logs remain.
- The six checks: chain ID 196; the factory proxy has code; the factory implementation slot is `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`, which matches; the processor has code; circuit 1 has nIn 2, nOut 1, nState 0, gateCount 4; circuit 1 gives 0 for 0, 1 for 1, 1 for 2, and 0 for 3 (XOR).
- Read methods sent: `eth_chainId`, `eth_blockNumber`, `eth_getBlockByNumber`, `eth_getCode`, `eth_getStorageAt`, and `eth_call`. Endpoint: `rpc.xlayer.tech`, 12 of 12 attempts OK. The fallback endpoint was not used.
- Not shown: that the contracts are correct or safe; that the factory is verified (WAIVED); that the Economic Object depends on the chain (it does not).

## 4. Tests, checks, and demos

Final pass: 2 December 2026, 14:08 to 14:10 UTC, unless a row gives another time.

| Check | Result | Log |
| --- | --- | --- |
| phase1 type check; vitest | exit 0; 37 of 37 | `phase6/evidence/verification/final-2/phase1-tsc.log`; `phase1-vitest.log` |
| phase2 type check; vitest | exit 0; 12 of 12 | `phase6/evidence/verification/final-2/phase2-tsc.log`; `phase2-vitest.log` |
| phase3 type check; vitest | exit 0; 43 of 43 (5 files) | `phase6/evidence/verification/final-2/phase3-tsc.log`; `phase3-vitest.log` |
| phase3 replay, genuine capsule (earlier run, 13:28 UTC) | OVERALL PASS 24 of 24 | `phase6/evidence/verification/phase3-capsule-replay.log` |
| phase4 type check | exit 0 | `phase6/evidence/verification/final-2/phase4-tsc.log` |
| phase4 vitest | 57 of 58. FAIL: `deployment manifest > passes every verification check on the saved file` (`files:complete`, O17) | `phase6/evidence/verification/final-2/phase4-vitest.log` |
| phase4 receipt verify, with the three pins (clean copy) | 24 of 24 internal; `pin:object-root`, `pin:capsule-root`, and `pin:commitment-digest` PASS | `phase6/evidence/verification/clean-copy/nolinks/phase4-receipt-verify.log` |
| phase4 manifest verify | 324 PASS, 1 FAIL (`files:complete`) | `phase6/evidence/verification/phase4-manifest-verify.log` |
| phase5 type check; vitest | exit 0; 51 of 51 (6 files) | `phase6/evidence/verification/final-2/phase5-tsc.log`; `phase5-vitest.log` |
| phase5 demo | OVERALL PASS 9 of 9 (Case A 7 of 7, Case B 6 of 6, Case C 8 of 8, G 9 of 9) | `phase6/evidence/verification/final-2/phase5-demo.log` |
| phase5 `demo -- --object` (14:31 UTC) | exit 0 | `phase6/evidence/verification/video-commands/object-view.log` |
| phase5 replay, genuine capsule, with pins (14:31 UTC) | OVERALL PASS 26 of 26, exit 0 | `phase6/evidence/verification/video-commands/replay-pinned.log` |
| phase5 replay, re-sealed forgery, with pins (14:31 UTC) | OVERALL FAIL 24 of 26, exit 1 by design; failing checks `pin:object-root` and `pin:capsule-root` | `phase6/evidence/verification/video-commands/replay-forged-pinned.log` |
| phase5 replay, re-sealed forgery, no pins (14:31 UTC) | OVERALL PASS 24 of 24, exit 0 | `phase6/evidence/verification/video-commands/replay-forged.log` |
| phase6 type check | exit 0 | `phase6/evidence/verification/final-2/phase6-tsc.log` |
| phase6 vitest, offline | 49 of 49 (6 files) | `phase6/evidence/verification/final-2/phase6-vitest.log` |
| phase6 vitest, live read-only | 1 of 1 | `phase6/evidence/verification/final-2/phase6-vitest-live.log` |
| phase6 demo, offline | OVERALL PASS 9 of 9 | `phase6/evidence/verification/final-2/phase6-demo-offline.log` |
| phase6 demo, with live check | 9 of 9; live 6 of 6 PASS; `Demo path: PASS (exit 0)` | `phase6/evidence/verification/final-2/phase6-demo-full.log` |
| Fresh copy, `links` and `nolinks` (14:26 to 14:30 UTC) | Every step exit 0, including type checks, vitest, both demos, the live check, and the phase 4 receipt verify | `phase6/evidence/verification/clean-copy/links/summary.txt`; `phase6/evidence/verification/clean-copy/nolinks/summary.txt` |
| Earlier run, 13:26 to 13:28 UTC, before the final pass: phase 1 to 5 type checks and vitest, phase 5 replay with no pins, phase 4 receipt verify with no pins, phase 6 offline demo | Same results as the final pass, including the phase 4 failure (vitest 57 of 58). The replay and receipt verify here check internal consistency only | `phase6/evidence/verification/`: `phase1-rerun.log`, `phase2-rerun.log`, `phase3-rerun.log`, `phase4-rerun.log`, `phase5-rerun.log`, `phase5-replay.log`, `phase4-receipt-verify.log`, `phase6-demo-offline.log` |

## 5. Protected trees and the key file

- Protected snapshot: `phase0/` to `phase5/`, `tapeout/`, `noema-private/`, and `okx-tapeout-docs/` (547 files, `node_modules` excluded), plus the 14 root files. The snapshots before the final pass, after it, and after this phase's last run (`after-3`) are identical. Evidence: `phase6/evidence/verification/snapshots/`.
- Files changed since the final pass started (`find -newer`): none in `phase0/` to `phase5/`, `tapeout/`, or any Phase 6 code, test, or configuration file. Changed: the Phase 6 documents, the verification scripts and logs under `phase6/evidence/`, and the live receipt, which the final pass itself wrote at 14:09:48 UTC.
- Key file: `phase2/publish/wallet.key` (67 bytes, mode 600, listed in `phase2/publish/.gitignore`). The source subset has one key-like name, this file. Both copies exclude it, and each copy has zero key-like names.
- No Phase 6 code reads the key file. No phase 1 to phase 5 code reads it either. `phase4/src/manifest.ts` tests that it exists and lists it as not opened. `phase2/publish/create-wallet.mjs` wrote it on 1 December, in Phase 2.
- Disclosure: one recursive text search of `phase2/` read the key file's bytes. Nothing was printed or copied.

## 6. What existed before Phase 6, and what Phase 6 added

- Existing checks, run and reported here and not written in Phase 6: the phase 1 to phase 5 type checks and vitest suites, the phase 5 demo, the phase 3 replay command, and the phase 4 receipt verify and manifest verify.
- Written in Phase 6: the `phase6/` package (`src/`, `cli/`, `tests/`), its demo path and live check, and these scripts under `phase6/evidence/verification/`: `final-check.sh`, `clean-copy-check.sh`, `video-commands.sh`, `snapshot-protected.sh`, and `check-doc-paths.mjs`.

## 7. How to reproduce

- `cd phase5 && npm ci && npm run demo -- --object`: offline. Prints the object view.
- `cd phase6 && npm ci && npm run demo`: offline checks, then the live read-only check. Overwrites `phase6/receipts/xlayer-readonly-latest.json`.
- `bash phase6/evidence/verification/final-check.sh`: every type check and suite, and both demos. Overwrites `phase6/evidence/verification/final-2/` and the receipt.
- `bash phase6/evidence/verification/clean-copy-check.sh links` and `... nolinks`: copies the public subset to a temporary folder, installs, runs the checks and demos, and deletes the folder. Overwrites `clean-copy/<mode>/`.
- `bash phase6/evidence/verification/video-commands.sh`: the phase 5 commands from the video script. Overwrites `phase6/evidence/verification/video-commands/`.
- `bash phase6/evidence/verification/snapshot-protected.sh <absolute output prefix>`: hashes the protected trees. Writes only the two output files.
- `node phase6/evidence/verification/check-doc-paths.mjs` from the workspace root: checks the cited paths.
- `cd phase6 && sha256sum -c MANIFEST.sha256`: after any rerun of the live demo, the receipt line fails, so regenerate the manifest after a rerun.

## 8. Non-actions

Phase 6 did not sign, broadcast, deploy, spend fees, open a container, submit the form, commit, or use Cambrian or OKX Onchain OS keys. The live check sends six read methods only. The workspace is not a git repository. Details: `phase6/PHASE6.md` section 6.

## 9. Integrity

`phase6/MANIFEST.sha256` lists the sha256 of every file under `phase6/`, except itself and `node_modules/`. It was written last. Check it with `cd phase6 && sha256sum -c MANIFEST.sha256`. Any later edit to a listed file makes its line stale.

## 10. Next steps for Jason (internal stop, 6 December)

Follow `phase6/PHASE6.md` section 8. In short: paste the form fields; record the video; create the public repository from the subset in `phase6/PHASE6.md` section 7.4, without `wallet.key`; resolve the upstream license and the visibility of `tapeout/`; remove the absolute path from the two files in section 7.14; confirm the revenue channel and existing-project status; add the team and contact; decide the Phase 4 manifest item; keep `phase6/PHASE6.md` section 7 and `phase5/SUBMISSION-DRAFT.md` out of the submitted text; submit before 6 December 23:59 UTC (internal), and in any case before 7 December 23:59 UTC (event, provisional).
