# Phase 6: freeze, resolutions, and verification

Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).

Date: 2 December 2026 (UTC). Scope: new files under `phase6/` only. This file is an internal record for Jason. Section 7 must not reach a public copy.

## 1. Outcome

- **Frozen:** `FROZEN.md` lists 20 frozen items (F1 to F20), 25 open items (O1 to O25), and the test counts.
- **Resolved:** (a) a live read-only X Layer check now runs in the demo path. (b) One revenue model is chosen. (c) The existing-project evidence is set out in section 4, and Jason decides the status.
- **Package:** `SUBMISSION.md` (draft, leads with the Economic Object), `VIDEO-SCRIPT.md` (timeline 2 minutes 55 seconds), `README.md` (judge read), `PHASE6-EXIT.md` (exit checklist), and `MANIFEST.sha256`.
- **Not done:** no submission, no commit, no signing, no broadcast, no deployment, no spending. Publication stays blocked.
- **Open:** one Phase 4 test fails (section 5.7). Six `[TODO: Jason]` fields remain in the submission. Section 8 lists them.

## 2. Resolution (a): TapeOut use on X Layer

The first draft of the demo made no live call. The event rules require TapeOut circuits, contracts, or onchain data on X Layer. Phase 6 therefore adds a live check to the demo path, rather than stating that none exists.

What the check does:

- It compares six values read from X Layer (chain 196) with recorded values: `chain-id`, `factory-code`, `factory-implementation`, `processor-code`, `circuit-1-arity`, and `circuit-1-truth-table`. The recorded values and their sources are in `src/recorded.ts`.
- It sends six read methods only: `eth_chainId`, `eth_blockNumber`, `eth_getBlockByNumber`, `eth_getCode`, `eth_getStorageAt`, and `eth_call`. `src/rpc.ts` refuses any other method before anything is sent. A test covers the refusal.
- Its primary endpoint is `https://rpc.xlayer.tech`. `https://xlayerrpc.okx.com` is the fallback, used only when the primary fails. No recorded run used it.
- It decodes results strictly (`src/encoding.ts`). Trailing bytes, dirty high bits, and malformed hex are errors.
- It writes `receipts/xlayer-readonly-latest.json` (schema `phase6-xlayer-readonly/v1`) on every live run.
- It signs nothing, sends no transaction, and pays no fee.

Live runs recorded in this phase:

| Run | Observed (UTC) | Blocks | Result | Evidence |
| --- | --- | --- | --- | --- |
| Final pass (freeze run) | 2026-12-02 14:09:48 | 77451553 to 77451556 | 6 of 6 PASS | `evidence/verification/final-2/phase6-demo-full.log`; `receipts/xlayer-readonly-latest.json` |
| Fresh copy, `nolinks` | 14:30:24 | 77452790 to 77452793 | 6 of 6 PASS | `evidence/verification/clean-copy/nolinks/phase6-demo-full.log` |
| Fresh copy, `links` | 14:28:07 | 77452654 to 77452659 | 6 of 6 PASS | `evidence/verification/clean-copy/links/phase6-demo-full.log` |
| Earlier run | 2026-12-02 13:51:37 | 77450464 to 77450467 | 6 of 6 PASS | `evidence/verification/final/phase6-demo-full.log` (its receipt was overwritten by later runs) |

What the check shows: the endpoint returned the recorded values at the blocks it reports.

What the check does not show:

- That the contracts are correct or safe.
- That the factory is verified. Factory provenance stays WAIVED, not PASS.
- That the Economic Object depends on the chain. It does not, and the receipt says so.
- That circuit 1 enforces AND. Circuit 1 computes XOR. The check reports that, and the object does not use circuit 1. Phase 1 criterion 8 is FAIL.

## 3. Resolution (b): revenue model and first channel

Chosen: **paid object checks for portfolio and risk teams.** It is the first of the three candidates in `phase5/PHASE5.md`, section 5. The other two (paid audit exports for auditors, and API fees for developers) remain options.

- Why this one: the demo's clearest output is the status of an asset, its open exceptions, and the age of its evidence. Portfolio and risk teams act on that output. Auditors need the history, which would be a second product. Developers need identifiers, and the sample does not hold any yet.
- Model: a team pays a recurring fee for a current, time-stamped Economic Object check on each asset it holds. Stale and conflicting evidence is flagged.
- Price: not set.
- First channel: direct outreach to portfolio and risk leads at teams that hold custodied collateral or bond-like positions. No outreach has been done. Jason confirms the channel or names the first teams (SUBMISSION section 3).
- Not claimed: demand, willingness to pay, customers, retention, or revenue. None has been tested. Why users would pay is a hypothesis (SUBMISSION section 5).

## 4. Resolution (c): existing project or new work

Facts from the files and the public record:

- The event opened on 16 October 2026. It closes on 7 December 2026 at 23:59 UTC (provisional). Source: `okx-tapeout-docs/01-tapeout-accelerate.md`.
- The public upstream repository `etvjay/Noema` was created on 14 August 2026 (04:53 UTC) and last pushed on 20 August 2026 (17:22 UTC). Its default branch is named `agent/bootstrap-foundation`. The GitHub API gave these facts, read again on 2 December 2026. GitHub reports no license for it. The last push came before the event opened, so any event-period work exists only in this workspace.
- The vendored snapshot in `tapeout/vendor/noema` is commit `d8a2cc388f1d4b82d1bb71328aa366d8628c3913`, with a snapshot date of 16 November 2026 (`tapeout/vendor/noema/SOURCE.md`).
- `etvjay/tapeout` returned HTTP 404 without credentials. Its creation date is therefore not checked here, and the repository may be private.
- File dates in `tapeout/`, `noema-private/`, and `okx-tapeout-docs/` are all 1 December 2026, which is when they were pulled or fetched. Those dates cannot show when the components were written.
- `phase0/PHASE0.md`, section 3, lists components that existed before Phase 1: the Economic Object reducer and schemas, the mandate logic (`evaluateMandate`), Evidence Capsule v2 and its replay, the read-only TapeOut adapter, the workbench app, and the v2 demo fixtures.
- The new work sits in the phase folders. Phase 0 files are dated 1 December, and Phase 1 to Phase 6 files are dated 1 and 2 December.

Reading, for Jason to confirm: the repository was created before the event opened, so Noema is an existing project under the event rules. Only additions made during the event are judged ("Only additions completed during the Event will be judged"). SUBMISSION section 9 lists the event-period additions and names the pre-existing components as used read-only. Jason must confirm that the additions are substantial, and he chooses the entry category.

## 5. Verification record

### 5.1 Final pass (2 December 2026, 14:08 to 14:10 UTC)

Command: `bash phase6/evidence/verification/final-check.sh`. Summary and logs: `evidence/verification/final-2/`.

| Step | Exit | Result |
| --- | --- | --- |
| phase1 tsc | 0 | clean |
| phase1 vitest | 0 | 37 of 37 |
| phase2 tsc | 0 | clean |
| phase2 vitest | 0 | 12 of 12 |
| phase3 tsc | 0 | clean |
| phase3 vitest | 0 | 43 of 43 (5 files) |
| phase4 tsc | 0 | clean |
| phase4 vitest | 1 | 57 of 58, 1 FAIL (section 5.7) |
| phase5 tsc | 0 | clean |
| phase5 vitest | 0 | 51 of 51 (6 files) |
| phase5 demo | 0 | OVERALL PASS 9 of 9. Case A 7 of 7, Case B 6 of 6, Case C 8 of 8, G.5 21 of 21 |
| phase6 tsc | 0 | clean |
| phase6 vitest, offline | 0 | 49 of 49 (6 files) |
| phase6 vitest, live | 0 | 1 of 1 |
| phase6 demo, offline | 0 | 9 of 9 |
| phase6 demo, with live check | 0 | 9 of 9. Live 6 of 6 PASS. `Demo path: PASS (exit 0)` |

A search after this pass found no change to any file in `phase1/` to `phase6/` code, tests, or configuration.

### 5.2 Fresh copy (public-repo subset)

`evidence/verification/clean-copy-check.sh` copies `tapeout/`, `phase0/PHASE0.md`, and `phase1/` through `phase6/` into a temporary folder. It leaves out `node_modules`, `*.key`, `.env*`, and `wallet.key`. It then lists key-like names in the copy (`copy-key-like-names.txt`, zero in both runs). Its workspace list (`key-like-names.txt`) has one entry, `phase2/publish/wallet.key`, which the copy leaves out. It runs `npm ci` in each package from its own lockfile, runs the checks, and then deletes the copy. It has two modes:

- `nolinks`: no root links, which is the state of a fresh clone. Every step exits 0. The counts match section 5.1: phase1 37 of 37, phase2 12 of 12, phase3 43 of 43, phase5 51 of 51, phase5 demo 9 of 9, phase6 49 of 49, phase6 live 1 of 1, phase6 demo offline 9 of 9, phase6 demo with live check 9 of 9 with live 6 of 6 PASS. The phase 4 receipt check with pins exits 0 with 24 of 24 internal checks and the three pins PASS.
- `links`: root links recreated with relative paths, as in the workspace. Every step exits 0 with the same counts.

Two text files in the copy contain the absolute workspace path: `tapeout/_pull_report.json` and `phase1/PHASE1.md`. No code reads either of them. Both files are in the public subset, so PHASE6.md section 7.14 asks for the path to be removed, or the files left out, before publication.

An earlier attempt failed: its copy hit a tar error, and its installs failed. A later attempt showed that a phase 6 test reads `phase0/PHASE0.md`, so the copy script now includes that file. Its logs were deleted, because they are not evidence. Both modes were then rerun after the copy-side key check was added. Those runs replace the earlier fresh-copy logs.

### 5.3 Protected folders

The snapshots cover 547 files in `phase0/` to `phase5/`, `tapeout/`, `noema-private/`, and `okx-tapeout-docs/` (with `node_modules` excluded), plus the 14 root files. The snapshot before the final pass (14:08 UTC), the one after it (14:10 UTC), and the one taken after the last run that reads these trees (`after-3`) are identical. Evidence: `evidence/verification/snapshots/`, including `compare-after-3.txt`. The earlier pair in `evidence/verification/final/` also matches.

### 5.4 Live receipt, freeze run

Observed 2026-12-02 at 14:09:48.053 UTC. Chain time 14:09:52. Blocks 77451553 to 77451556, read at `latest`. Twelve endpoint attempts, all OK, all on `rpc.xlayer.tech`. Six read methods sent. Overall PASS.

### 5.5 Documents

- `evidence/verification/check-doc-paths.mjs` checks every file path that the Phase 6 documents cite in backticks. Its output is in `evidence/verification/doc-paths.txt`.
- The phase 5 demo prints `FAIL consistent forgery, with pins: 24/26`. The line is expected. Case C.8 requires the pinned check to fail. A reader may take it for an error.

### 5.6 Problems found in this phase and fixed

1. The video script said the forged capsule "fails 24 of 26". It passes 24 of 26 and fails the two pin checks. Fixed.
2. The video script and section 5.8 gave a timing for the phase 5 commands that was not measured. Section 5.8 now gives the measured total (seven seconds for five runs), and the script says "a few seconds". Fixed.
3. FROZEN F10 quoted block numbers from an earlier run, and that run's receipt had been overwritten. F10 now cites the freeze run and its logs. Fixed.
4. SUBMISSION section 9 left out the pre-existing components and the upstream creation date. Fixed.
5. The fresh-copy script did not test phase 2. It now does, and both modes pass. Fixed.
6. Several cited paths were incomplete (CREATE-PROCESSOR.md, src/mpt.ts, PHASE4.md, and packages/canonicalization). They now give full paths. Fixed.
7. The phase 4 receipt check prints "VERIFIED against external pins". In these runs the pins came from the workspace, so they are not external. FROZEN O2 says so.
8. FROZEN F20 and an earlier draft said the key file was never opened. A recursive text search of `phase2/` read its bytes. Nothing was printed or used. The claim is corrected in F20 and section 6.
9. The copy script did not check the copy for key files. It now does (`copy-key-like-names.txt`), and both modes were rerun. Fixed.
10. The video commands had no saved output. `evidence/verification/video-commands.sh` now runs them and saves the logs and exit codes. Fixed.
11. SUBMISSION section 9 called the Phase 2 search "a proof". It now describes the search, which the Phase 2 record shows best matches three of four rows. Fixed.
12. SUBMISSION section 7 put internal guidance outside its TODO marker. It now sits inside the marker. Fixed.

### 5.7 Phase 4 manifest check (open, not fixed)

`phase4/` `npm run manifest:verify` gives `checks 324 PASS, 1 FAIL` (log: `evidence/verification/phase4-manifest-verify.log`). The failing check is `files:complete`. It reports `phase5-prompt.md` and `phase6-prompt.md` as on disk but not listed. These two root files were probably added after the manifest was built. The Phase 4 exit record says 325 PASS and 0 FAIL (`phase4/PHASE4-EXIT.md`, line 9).

Phase 6 left `phase4/` unchanged, because that folder is outside its scope. The choices are to rebuild the Phase 4 manifest (Phase 4 scope) or to disclose the failure as it stands. The submission discloses it (SUBMISSION section 11). Jason decides.

### 5.8 Video commands, rerun in this phase

- `phase5/`, rerun by `evidence/verification/video-commands.sh` (logs and exit codes in `evidence/verification/video-commands/`): `npm run demo -- --object` exits 0. `npm run replay -- --pinned` exits 0 with OVERALL PASS 26 of 26. `npm run replay -- --tamper=forged --pinned` exits 1 with OVERALL FAIL 24 of 26. The failing checks are `pin:object-root` and `pin:capsule-root`, as designed. `npm run replay -- --tamper=forged` with no pins exits 0 with OVERALL PASS 24 of 24. `npm run demo` exits 0 with OVERALL PASS 9 of 9. The five runs took 7 seconds in total.
- `phase6/`: `npm run demo` (section 5.1).

## 6. Non-actions

Phase 6 did not:

- sign, broadcast, or send any transaction, spend any fee, deploy anything, or open a container;
- submit the Google form (https://forms.gle/EoDNbxQ65dev1wFd9) or touch it;
- commit anything. The workspace is not a git repository;
- change `tapeout/`, `noema-private/`, `okx-tapeout-docs/`, or `phase0/` through `phase5/` (section 5.3);
- use Cambrian or OKX Onchain OS keys (deferred, FROZEN O24);
- send any RPC method except the six read methods. The live module refuses the rest.
- Key file: Phase 6 did not use or print `phase2/publish/wallet.key`. The copy scripts exclude it, and the Phase 6 code does not read it. One recursive text search of `phase2/`, run to find code that reads the key and any transaction-sending calls, read the file's bytes as part of the search. Nothing from the file was printed or copied. The earlier claim that the file was "never opened" was too strong, and FROZEN F20 now states what happened.

## 8. Open items and the 6 December checklist

Needed from Jason:

1. Form fields. The form sits behind a Google sign-in. Paste the fields. Phase 6 did not submit.
2. Video. Record it from `VIDEO-SCRIPT.md`, three minutes or less. Link it in SUBMISSION section 8.
3. Public repository. Create it with the subset in 7.4 and exclude `wallet.key` (7.1). Resolve the upstream license (7.2), the visibility of `tapeout/` (7.3), `noema-private/` (7.6), and the third-party material (7.8). Link it in SUBMISSION section 7.
4. Revenue channel. Confirm section 3, or name another.
5. Existing project. Confirm section 4, the entry category, and that the new work is substantial (SUBMISSION section 9).
6. Team and contact (SUBMISSION section 10).
7. Licensing statement (SUBMISSION section 13).
8. Phase 4 failure. Rebuild the manifest, or disclose the failure as it stands (5.7).

6 December checklist (internal hard stop):

- [ ] Form fields pasted, and checked against the SUBMISSION sections
- [ ] Video recorded, at most 3:00, link in SUBMISSION section 8
- [ ] Repository public, with the subset in 7.4, and `find . -name wallet.key` prints nothing
- [ ] Absolute path removed from `tapeout/_pull_report.json` and `phase1/PHASE1.md`, or both files left out (7.14)
- [ ] Upstream license and visibility of `tapeout/` resolved
- [ ] Revenue channel confirmed (section 3)
- [ ] Existing-project statement and category confirmed (section 4)
- [ ] Team and contact filled in (SUBMISSION section 10)
- [ ] Phase 4 failure decided (5.7)
- [ ] All six `[TODO: Jason]` markers removed from the submitted text
- [ ] Live check run on the day, all six PASS, or the result stated
- [ ] This file's section 7, and `phase5/SUBMISSION-DRAFT.md`, kept out of the submitted text
- [ ] Submitted before 6 December 23:59 UTC (internal), and before 7 December 23:59 UTC (event, provisional)
