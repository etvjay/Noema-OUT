# Phase 4 exit checklist

**Label: proposed Noema artifact. NOT an official TapeOut standard.**
**Factory provenance: WAIVED, not PASS.** Circuit 107 is simulated only and not published.

## Result

- All five build items in the brief are delivered. One criterion under the manifest (item 12) is PARTIAL, because the manifest uses two statuses beyond the four the brief lists.
- `npx tsc --noEmit` exits 0. `npx vitest run` passes 58 of 58. `npm run manifest:verify` reports 325 checks PASS and 0 FAIL.
- Factory provenance gate: WAIVED. The gate has no PASS result. Feasibility stays BLOCKED, and publication stays blocked until Blocker B1 or B2 clears.
- Proof availability: at the pinned block 77435233, X Layer served no `eth_getProof` (0 of 12 attempts). Two earlier runs at other pinned blocks served none either. No pinned read is proof-verified. At the latest tag, dRPC served a proof that verifies for block 77435256 only, which is one block in a window.
- hashingVersion: the vendored code adds `hashingVersion` to four payloads, not three. The vendored rule reproduces the recorded roots, so the roots stay as computed. `HASHING_SPEC.md` needs an upstream amendment.
- Manifest: 196 files, 63 artifacts (35 verified, 3 simulated, 12 blocked, 5 waived, 8 unverified), 34 blocks, a 503-entry address index, and a 92-entry hash index. Eight findings, all blocked.

## 1. Build items

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Gate returns WAIVED, never PASS | PASS | `npm run gate` prints `factory provenance gate: WAIVED (never PASS)`. Receipt `receipts/factory-provenance-gate.json`, sha256 `382157e5de2784c857a8c7593384d489e32398724a070ba5807dae16cf28c21b`. Tests: "returns WAIVED for the recorded evidence, and never PASS"; "does not return PASS even when the TAP-21 pin matches the live implementation". |
| 2 | Gate cites TAP-21 and the Phase 0 to 2 evidence | PASS | Check `tap21-factory-implementation-pin` is MISMATCH at block 77435233. TAP-21 pins `0x74956236ab64ed143933040b4137e8a352e4d17b`. The live slot holds `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`. The TAP-21 circuit implementation pin, `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2`, matches the circuit beacon's implementation slot at block 77435233 (check `tap21-pin-circuit-implementation`, PASS, not required). The gate found 8 of 8 cited Phase 0 to 2 texts. |
| 3 | Gate records each check: required flag, block, source, expected and observed values, result, covering waiver | PASS | The receipt holds 26 checks: 11 PASS, 5 INFO, 5 BLOCKED, 2 MISMATCH, 3 UNAVAILABLE. Each check carries these fields. |
| 4 | WAIVED only when every open required check is covered by a waiver that applies to the live implementation | PASS | Nine checks are required. One is PASS (`factory-implementation-agreed`). The other eight are open, and each cites a waiver entry: `userWaiver.acceptedRisks[2]` or `[3]`, or a name in `userWaiver.waivedChecks`. Test: "returns BLOCKED when the waiver is not in force, and covers no residual item". |
| 5 | Checks outside the waiver stay outside the WAIVED result | PASS | `factory-implementation-compatibility` (BLOCKED) and `eth-getproof-pinned-block` (UNAVAILABLE) are recorded as not required, and nothing covers them. Test: "keeps factory-implementation-compatibility BLOCKED and outside the WAIVED result". Feasibility stays BLOCKED: `factoryImplementationCompatibility` and `overallFeasibilityGate` are BLOCKED, and `containerOpened` is NOT_IMPLEMENTED. |
| 6 | Mismatches recorded with their values | PASS | The TAP-21 pin `0x74956236ab64ed143933040b4137e8a352e4d17b` and TapeKit's pin `0xb41c1e7602eb5734be2430b72178ccb814a5293d` are MISMATCH, with the recorded values. Test: "records the TAP-21 pin and the TapeKit pin as MISMATCH, with the recorded values". |
| 7 | A required result other than PASS keeps its check open | PASS | The first version let a required INFO result pass silently. Fixed in this phase. Test: "leaves a required item open unless it is PASS, so an INFO result cannot pass silently". |
| 8 | Commitment record for the Phase 3 capsule: objectRoot, capsuleRoot, as-of, decision BLOCK, commitmentDigest | PASS | Receipt `receipts/phase3-capsule-receipt.json`, sha256 `f1e682d653b3eea585bb81f213873689ab88e0fbe9eb3c925f883ae8082da18a`. objectRoot `0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd`. capsuleRoot `0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9`. As-of `2026-12-01T10:00:00.000Z`. Decision BLOCK. commitmentDigest `0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3`. |
| 9 | Receipt checks against pinned roots | PASS | `npm run receipt:verify` with the three recorded pins: exit 0, "VERIFIED against external pins: object root, capsule root, commitment digest". The same command with the object root pin changed in its last hex digit: exit 1, "FAIL pin:object-root". Tests: "verifies against correct external pins"; "fails when a pinned object root is wrong". |
| 10 | External-pin limitation stated | PASS | Without a pin, `receipt:verify` exits 0 and says "VERIFIED for internal consistency only". Test: "a consistent forgery passes internal checks but fails the external pins". The pins are not published (item 46). |
| 11 | Manifest lists every artifact, address, contract, tx, block, and file hash for Phases 0 to 3 | PASS | 196 files, 63 artifacts, 34 blocks, 503 address index entries, and 92 hash index entries. Verification fails on any uncovered item (`coverage:addresses`, `coverage:hashes`, `coverage:blocks`). Transactions appear as hashes in the index. The createCPU transaction `0xe752fd38fd3a7bfb39578382ee8f87c511c481ece6fce53041eb349d90c5ca79` is verified. Limits are in section 7. |
| 12 | Each item has a status of verified, simulated, blocked, or waived | PARTIAL | Artifacts: 35 verified, 3 simulated, 12 blocked, 5 waived, 8 unverified. Index: addresses are 17 verified, 2 blocked, 476 recorded, and 8 unverified; hashes are 6 verified and 86 recorded. `recorded` means a Phase 0 to 3 data file holds the value and no artifact gives its role. `unverified` means a Phase 0 to 3 text names the item and nothing records it. The brief lists four statuses, so these two are added. Neither one is a publication blocker. Definitions: PHASE4.md section 3. |
| 13 | Publication blockers with exact amounts and addresses | PASS | B1: 11,000,000 base units (0.11 BEM) to `0xD8E03769d8620af7a11f485C48FC076Fc15cbf46`. B2: 2 of Transistors id 0 at `0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D`, to `0xD8E03769d8620af7a11f485C48FC076Fc15cbf46`. B3 (factory seal) is informational. Test: "lists publication blockers B1, B2, and B3 with their exact amounts and addresses". |
| 14 | X Layer serves `eth_getProof`? Record the block and the RPC response | PASS | At the pinned block 77435233: no. Of 12 attempts, OKX returned -32601 "rpc method is not whitelisted" (8 attempts), and dRPC returned error 27 "Unknown state. First available state is 1" (4 attempts). 0 served, 0 verified. Two earlier runs at blocks 77424884 and 77428316 gave the same result. Receipt `receipts/proof-availability.json`, sha256 `2ed6f3eb58fc6fbfd340ba4ebe40d73b088dbf4649c06f7ed7ca7a0cfdb50c6e`. At the latest tag: yes, from dRPC only (item 15). |
| 15 | Latest-tag proof reported as a window, with no TAP-21 outcome | PASS | Observation `verified-at-agreed-header`, served by `xlayer.drpc.org`, verified for block 77435256 in the agreed window 77435253 to 77435257. Value `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`. TAP-21 outcome `not-assigned`. Both OKX endpoints returned -32601 for the same call. |
| 16 | hashingVersion: which payloads differ | PASS | Four payloads differ: the object projection (domain key and `hashingVersion`), the evidence leaf (`hashingVersion`, an absent `locator` hashed as null, an absent `freshness` hashed as "UNKNOWN"), the Merkle pair (`hashingVersion`), and the empty evidence set (`hashingVersion`). The brief and Phase 3 said three. `analysis/hashing-diff.json`, sha256 `2942ceecb00fdfaa21c4093375491d970a8df6c1ce201833d04f9991d513bfe9`. Tests: one per payload shape. |
| 17 | hashingVersion recommendation with evidence; roots unchanged | PASS | Use the vendored rule, `noema-hashing-v1` as shipped in upstream commit `d8a2cc38`. `npm run hashing:analysis` prints "vendored library equals reproduction: true", a row for "vendored" with objectRoot true and evidenceRoot true, "capsuleRoot recomputed matches recorded: true", and "phase1 capsuleRoot recomputed matches recorded: true". The spec-listed rule reproduces neither the objectRoot nor the evidenceRoot. Roots are unchanged. The spec needs an upstream amendment (item 50). |

## 2. Tests and verification

| # | Check | Result | Evidence |
| --- | --- | --- | --- |
| 18 | `npx tsc --noEmit` clean | PASS | Exit 0. |
| 19 | `npx vitest run` passes | PASS | 5 files, 58 of 58 tests: gate 8, manifest 16, proof-availability 19, hashing 8, receipt 7. |
| 20 | Gate tests: WAIVED never PASS, mismatch recorded | PASS | The tests named under items 1 and 6. |
| 21 | Manifest tests: every listed file exists, and its hashes match | PASS | "every listed file exists, and its sha256 and byte count match". Also "passes every verification check on the saved file", plus tests that fail on a changed digest, a changed Phase 4 result, a removed blocker, a moved cited line, a missing block, a dropped index entry, and a missing address artifact. |
| 22 | Proof-availability test | PASS | 19 tests, including "treats nothing served at the pinned block as proof-unavailable" and "verifies a served answer against the adopted root, as an observation with no TAP-21 outcome". The served-answer path has synthetic-wiring tests only (item 41). |
| 23 | Reruns reproduce the saved outputs | PASS | `npm run gate`, `proof:check`, `hashing:analysis`, and `receipt:verify` were rerun. The sha256 of each receipt and analysis file was the same before and after. `manifest:build` rewrote `DEPLOYMENT-MANIFEST.json` with the same sha256, `53e911c5f81724600d72c9b6b020c5318eaf40b6cbf115d143726b17fa3d7e84`. |
| 24 | `npm run manifest:verify` | PASS | Exit 0. 325 checks PASS, 0 FAIL. |

## 3. Output files

| # | File | Result | Evidence |
| --- | --- | --- | --- |
| 25 | `phase4/PHASE4.md` | PASS | Gate, receipts, manifest, proof recheck, hashingVersion recommendation, and the coverage rules. |
| 26 | Code and tests under `phase4/` | PASS | `src/` (gate, proof, rpc-evidence, mpt, hashing, manifest, capsule-receipt, and helpers), `cli/` (7 entry points), and `tests/` (5 files). `evidence/` holds the recheck scripts and their outputs. |
| 27 | `phase4/PHASE4-EXIT.md` | PASS | This file. |
| 28 | `phase4/DEPLOYMENT-MANIFEST.json` | PASS | Schema `phase4-deployment-manifest/v1`. Verified by `npm run manifest:verify`. |

## 4. Safety and scope

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 29 | `tapeout/`, `noema-private/`, and `okx-tapeout-docs/` not modified | PASS | `find -newermt '2026-12-02 07:20'` (local time, UTC+1, so 06:20 UTC) returns 0 entries in each of those trees, and in `phase0/` to `phase3/`. `tapeout/vendor/noema/` sits inside `tapeout/`. |
| 30 | No writes outside `phase4/` | PASS | Within the workspace, the only entries changed since 07:20 local time are `phase4/` (created 07:23 local time) and the workspace root's own timestamp from creating it, as `find` shows when it skips `node_modules`. Nothing under `phase0/` to `phase3/` changed. Scratch files went to `/tmp` and were removed. |
| 31 | Nothing committed | PASS | The workspace is not a git repository. No commit was made. |
| 32 | No signing, broadcasting, deployment, container opening, or fee spending | PASS | A scan of `phase4/src`, `cli`, `tests`, and `evidence` for `sendTransaction`, `writeContract`, `signTransaction`, `signMessage`, `privateKey`, `walletClient`, and `eth_sendRawTransaction` found no code that does these. |
| 33 | No Cambrian or OKX Onchain OS keys; no environment reads | PASS | The same scan for `process.env`, `import.meta.env`, `CAMBRIAN`, `OnchainOS`, and `OKX_API` found no hits. Those keys remain deferred. |
| 34 | `phase2/publish/wallet.key` not opened or hashed | PASS | Listed as excluded with `opened: false`. Test: "names the key file without listing it, and records that it was not opened". |
| 35 | RPC endpoints stored as scheme and host only | PASS | Receipts and evidence store `scheme` and `host` for `rpc.xlayer.tech`, `xlayerrpc.okx.com`, and `xlayer.drpc.org`. The manifest's `rpcEndpoints` lists the same hosts. |
| 36 | No em dashes or en dashes in `phase4/` text | PASS | A scan of the `.md`, `.ts`, `.json`, and `.mjs` files under `phase4/`, excluding `node_modules`, found 0 lines. |
| 37 | WAIVED and circuit 107 labels kept | PASS | WAIVED appears in all three receipts and in the manifest. The capsule keeps circuit 107 as simulated and not published. |
| 38 | TapeOut `pnpm qa` and `verify-tapeout-changes` | NOT RUN | Both write receipts under `tapeout/` (`artifacts/qa/`). They were not run, per the hard constraints. |

## 5. Open items and carried issues

| # | Item | Status | Note |
| --- | --- | --- | --- |
| 39 | Real factory provenance check for `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a` (source verification, or a first-party release bound to it) | OPEN | WAIVED stands until one exists. A waiver is not a provenance check. |
| 40 | `eth_getProof` served at the pinned block | OPEN | No tested endpoint serves it. The pinned block moves, so rerun the recheck, then rebuild the receipts and the manifest. |
| 41 | Live check of a served pinned-block answer | OPEN | The code path has synthetic-wiring tests only. No live served answer exists. |
| 42 | `src/mpt.ts` against the TAP-21 vectors | OPEN | The vector files and upstream sources are not in the workspace. The gaps are in PHASE4.md section 6. No conformance claim is made. |
| 43 | Whether `factory-implementation-compatibility` and `eth-getproof-pinned-block` should be required | OPEN (user decision) | Both stay outside WAIVED. Feasibility stays BLOCKED either way. |
| 44 | Blocker B1 (0.11 BEM) or B2 (2 of Transistors id 0) | OPEN | Either one clears publication. Neither is done. Re-read the holder balances first (item 47). |
| 45 | Blocker B3, factory seal | OPEN (informational) | Owner Safe `0xb3d85b42a045c1a88d800cad0f55d2566a4d3138`, 3 of 5. `isSealed()` is 0 at block 77435233. Not actionable here. |
| 46 | Commitment not pinned outside this repository | OPEN | Phase 5 must record `objectRoot`, `capsuleRoot`, and `commitmentDigest` outside the repository, then verify with the `--expect` pins. |
| 47 | Phase 2 chain facts not re-read in Phase 4 | CARRIED | The Transistors supply counts, the BEM token, the deployer, the publish wallet, the dead probe address, the Darwin creator, and the createCPU transaction. Re-read them before any publication decision. |
| 48 | BNB Smart Chain items: BEM token, Circuits implementation, proxy instance, Transistors contract, its implementation, and its beacon | OPEN | Named in Phase 0 to 3 text. Not read on-chain in Phase 4. Status unverified. |
| 49 | X Layer Transistors beacon, and the new Transistors implementation named in a Darwin script | OPEN | Status unverified. No result file records either one. |
| 50 | `HASHING_SPEC.md` not amended | OPEN | An upstream Noema decision. The amendment should cover the four payload shapes, the object domain key, the absent-field defaults, the check fields, the layer order, and a version tag. |
| 51 | Darwin circuit id: CREATE-PROCESSOR.md says 10, the dry run returns 11 | OPEN | Phase 3 item 38, still open. |
| 52 | `phase2/alternatives/count-probe-result.json` is empty | OPEN | 0 bytes. Nothing cites it. |
| 53 | Phase 1 criterion 8: the live circuit is XOR, not AND | CARRIED (FAIL) | `phase1/PHASE1-EXIT.md`. Phase 3 item 41. |
| 54 | Phase 3 verification receipt is FAIL (NAV evidence 60 days old) | CARRIED | The BLOCK decision agrees with it. |
| 55 | TapeKit mainnet test | OPEN | Not run. The QA record says it would fail against the live state. |

Phase 3 items, after this phase:

| Phase 3 item | Phase 3 status | After Phase 4 |
| --- | --- | --- |
| 16, hashingVersion | PARTIAL | Analysis and recommendation done (items 16 and 17). The spec amendment is open (item 50). |
| 37, hashingVersion omitted from the spec | OPEN | Same as item 16. The count is four payloads, not three. |
| 38, Darwin circuit id | OPEN | Still open (item 51). |
| 41, live circuit is XOR | CARRIED | Still carried (item 53). |
| 43, `transistors-final-verify-result.json` missing | NOT CITED | Unchanged. |
| 44, circuit 107 not published | CARRIED | Unchanged. Circuit 107 stays simulated only. |
| 39, 42, 45 | RECORDED | Unchanged. |
| 40 | CLOSED | Unchanged. |

## 6. Changes made in this phase

- `src/gate.ts`: a required result other than PASS keeps its check open. This fixes a case where a required INFO result passed silently.
- `src/proof.ts`, `src/rpc-evidence.ts`, `src/gate.ts`, `cli/proof-check.ts`: a served answer at the pinned block is verified against the header that two operators agree on, and it gets one of four observation labels. A verified answer gets TAP-21 outcome `not-assigned`, never `proven`.
- `src/manifest.ts`: address and hash indexes over the Phase 0 to 3 files, with the statuses `recorded` and `unverified` and per-status counts. Coverage checks fail the build on any uncovered item. Artifacts were added for the Darwin, X Layer, and BNB items. The Darwin createCPU block (77363383) is cited from `phase2/create-processor/probe-factory-result.json`, not from the decode file.
- `tests/`: 58 tests (manifest 16, proof-availability 19, gate 8, hashing 8, receipt 7). The new manifest tests cover the index, the bytecode window exclusion, a dropped index entry, a missing block, and a missing artifact.
- `PHASE4.md`: the result table, the status vocabulary, the coverage rules, the TAP-21 vector paragraph, and the three recheck runs.
- No file under `phase0/` to `phase3/`, `tapeout/`, `noema-private/`, or `okx-tapeout-docs/` was changed.

## 7. Limits that remain

- The WAIVED label records the user's decision. It is not a provenance check. The gate does not read the implementation's source or its initializer arguments.
- WAIVED does not mean the factory is compatible. `factory-implementation-compatibility` is BLOCKED and outside the waiver. Publication stays blocked.
- No served proof exists at the pinned block. The code that would verify one has synthetic-wiring tests only.
- The MPT verifier is partial and does not conform to TAP-21 yet (PHASE4.md section 6). The TAP-21 vector files are not in the workspace.
- The manifest's `verified` status covers file digests and chain reads at the recorded block. It does not re-read the Phase 2 observations.
- The index records values. It assigns a role only when an artifact names the value. Scan outputs are recorded, not re-read. Of the 468 distinct address-shaped strings in `phase2/create-processor/scan-processors-result.json`, two are artifacts and 466 are recorded values.
- The bytecode scan windows in `phase2/token-chase/bytecode-scan-result.json` are not indexed. Their PUSH literals are indexed as recorded values, and not all of them are addresses (the Transfer event topic is one).
- A block number is found only on a line that contains the word "block".
- The BNB Smart Chain items are named in Phase 0 to 3 text. None was read on-chain in this phase.
- Commitments are not pinned outside this repository. A consistent rewrite passes the internal checks.
- The recheck results describe the runs of 2026-12-02 at 06:46, 07:42, and 09:38 UTC. The pinned block moves, so these results go stale.
- Sourcify does not take a block number. Its results are from the run time (`evidence/sourcify-recheck-output.json`).

## 8. Commands behind the evidence

From `phase4/`:

```
npx tsc --noEmit
npx vitest run
npm run gate
npm run proof:check
npm run hashing:analysis
npm run receipt:verify
npm run receipt:verify -- --expect-object-root=0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd --expect-capsule-root=0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9 --expect-commitment=0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3
npm run manifest:build
npm run manifest:verify
```

The refresh scripts make network reads and move the pinned block. Run them only to refresh the evidence, then rebuild the proof receipt, the gate, and the manifest: `npm run rpc:recheck`, `node evidence/proof-latest.mjs`, and `node evidence/sourcify-recheck.mjs`.

## Verdict

Phase 4 delivers all five build items. One manifest criterion is PARTIAL (item 12). Factory provenance stays WAIVED, not PASS, and publication stays blocked. This phase does not claim that any proof verifies at the pinned block, and it does not claim that the verifier conforms to TAP-21. Phase 5 builds on PHASE4.md section 8, and it starts from the open items in section 5.
