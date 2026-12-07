# Phase 6: frozen and open items

Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).

Freeze date: 2026-12-02. The sample object is SYNTHETIC. Circuit 107 is simulated only and not published. The live circuit 1 computes XOR, not AND.

**Rule.** A frozen item is not changed without a new phase record. An open item is not presented as settled in any submission document. Section 1 lists what Phase 6 and later work may rely on. Section 2 lists what is still open, with the owner and the record that holds the detail.

The Economic Object is the product. Its four parts are identity, representation, rights and obligations, and evidence and time. The mandate (ALLOW, BLOCK, or CONDITIONAL) is one labelled consumer of the object. Freezing a mandate result does not freeze a product decision.

## 1. Frozen

| ID | Item | Frozen value or rule | Where it lives | Evidence |
| --- | --- | --- | --- | --- |
| F1 | Hashing rule | `noema-hashing-v1`. Every root below is computed with it. | Vendored Noema packages (`tapeout/vendor/noema`), code in phase1 to phase5 | Phase 4 manifest. The spec text is not amended (open O9). |
| F2 | Sample object | `obj:phase1-custody-bond-2026`, version 1, synthetic | `phase1/synthetic-object.ts` | Phase 1 exit |
| F3 | Object root | `0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd` | `phase1/phase1-capsule-final.json`, `phase5/src/pins.ts` | Phase 3 criteria 14 and 15 |
| F4 | Evidence root | `0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a` | Same as F3 | Phase 1 exit |
| F5 | Phase 1 capsule root | `0x34e63f94f231724c12980926548d8c87a8069acf426e4a161ca1a08ffb5d0f1a`. File `phase1/phase1-capsule-final.json`, sha256 `561989fc924bfcdb83e0fd722b939dfa1c9d5398cb114322b8743e11891b77f3`. | `phase1/` | Phase 3 criterion 15 |
| F6 | Evidence Capsule v3 shape | Schema `evidence-capsule/v3-noema-proposed`. File `phase3/phase3-capsule.json`, 22,511 bytes, sha256 `a95231a7c3e651db24091d7a2fec7aee13e7cb5527c98dcffb542b5c287a17e3`. | `phase3/` | Replay 24/24 internal, 26/26 with pins |
| F7 | Phase 3 capsule root | `0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9` | `phase3/phase3-capsule.json`, `phase4/receipts/phase3-capsule-receipt.json` | Phase 4 receipt verify with pins |
| F8 | Commitment digest | `0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3`. Covers F3, F7, the BLOCK decision, and asOf `2026-12-01T10:00:00.000Z`. | Phase 4 receipt | Phase 4 receipt verify exit 0 with the three pins |
| F9 | Recorded decision | BLOCK for the recorded object at the asOf time. The portfolio mandate produces it as a labelled consumer. | `phase5/src/consumers.ts` | Phase 5 section 3 |
| F10 | Factory and processor, chain 196 | Factory proxy `0x1f09daefa827f02cbb40967cc91b259763760761`. Factory implementation `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a` (agreed at block 77435233). Evaluation processor `0x839bdd6fa7a66416a609a735e11de5411b98574e`. | `phase6/src/recorded.ts` | Live read-only check, PASS on the final run at blocks 77451553 to 77451556 (`receipts/xlayer-readonly-latest.json`; log `evidence/verification/final-2/phase6-demo-full.log`). Earlier runs also PASS (blocks 77450464 to 77450467; log `evidence/verification/final/phase6-demo-full.log`). |
| F11 | Circuit 1 as recorded | Arity nIn=2, nOut=1, nState=0, gateCount=4. Truth table: 0 gives 0, 1 gives 1, 2 gives 1, 3 gives 0. That is XOR. | `phase6/src/recorded.ts` | Live check PASS. Phase 1 criterion 8 FAIL (XOR, not AND). |
| F12 | Circuit 107 | Simulated only. An `eth_call` dry run at block 77374023 returned 107, and `nextId()` was 106 at that block. Not published. | `phase2/`, `phase4/DEPLOYMENT-MANIFEST.json` | Phase 2 and Phase 4 records |
| F13 | Phase 4 deployment manifest | Schema `phase4-deployment-manifest/v1`. 196 files and 63 artifacts. | `phase4/DEPLOYMENT-MANIFEST.json` | Phase 4 `manifest:verify` (one FAIL, see O17) |
| F14 | Upstream Noema source pin | `https://github.com/etvjay/Noema`, commit `d8a2cc388f1d4b82d1bb71328aa366d8628c3913`, snapshot 2026-11-16. `tapeout/vendor/noema/packages/canonicalization/src/index.ts` sha256 `f24f4bf0cd192795951bade906f05365e029c98f59c83a87079493849d709bc5`. | `tapeout/vendor/noema/SOURCE.md` | File hash. The upstream has no license (O18). |
| F15 | Phase 5 demo baseline | Nine self-checks, G.1 to G.9. Case A: A.1 to A.7 (7 checks). Case B: B.1 to B.6 (6 checks). Case C: C.1 to C.8 (8 checks). Exit 0 for pass, 1 for a failed or caught check, 2 for bad arguments. | `phase5/DEMO.md`, `phase5/src/run.ts` | Phase 5 exit, Phase 6 verification |
| F16 | Phase 6 demo path | `npm run demo`: the Phase 5 offline demo, then the live read-only check. Exit 0 for PASS, DIFFERS (values differ from recorded, reported), or the live check skipped with `--offline`. Exit 1 for an offline failure or a live FAIL. Exit 2 for a live check that could not run (UNAVAILABLE). Exit 3 for bad arguments. | `phase6/cli/demo.ts`, `phase6/src/demo-path.ts` | Phase 6 verification |
| F17 | Live read-only check | Six checks: `chain-id`, `factory-code`, `factory-implementation`, `processor-code`, `circuit-1-arity`, `circuit-1-truth-table`. Read methods only: `eth_chainId`, `eth_blockNumber`, `eth_getBlockByNumber`, `eth_getCode`, `eth_getStorageAt`, `eth_call`. Any other method is refused before anything is sent. Receipt schema `phase6-xlayer-readonly/v1`. | `phase6/src/xlayer-readonly.ts`, `phase6/src/rpc.ts` | Offline tests (refusal tests included) and the live suite |
| F18 | Labels | Every decision output carries `CONSUMER` where it is a mandate reading. The banner `Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).` stays on every artifact. | All phases | Code and document banners |
| F19 | Test counts per phase | Section 3. Counts are frozen as the record. Any later change to a test count needs a new phase record. | `phase1/` to `phase6/` | Section 3 |
| F20 | Non-actions | Phase 6 did not sign, broadcast, deploy, spend fees, submit the form, or commit. It did not use or print the wallet key file. A recursive text search of `phase2/` read its bytes, and nothing was printed or copied. | Phase 6 record | PHASE6.md section 6 |

## 2. Not frozen (open)

| ID | Open item | State now | Owner or next step | Record |
| --- | --- | --- | --- | --- |
| O1 | Publication route | Blocked. Blocker 1 needs 0.11 BEM for `createCPU`. Blocker 2 needs 2 of Transistors id 0 on the evaluation processor. Neither is done. Nothing is spent without Jason's decision. | Jason, or the TapeOut team or a BEM holder | `phase2/BLOCKERS.md`, Phase 4 item 44 |
| O2 | External pins | The three roots and the commitment digest are held in `phase5/src/pins.ts`, inside this repository. Not published anywhere else. | Publish them outside this repository, then verify with the `--expect` pins | Phase 4 item 46 |
| O3 | Freshness source | **Closed in Phase 7.** Age is the single freshness source for display, derived status, verifier, and mandate (Phase 7, `phase5/src/freshness.ts`). The sealed Phase 3 capsule keeps its Phase 3 flag-based displayRule text, because that text is part of the sealed evidence section; both rules agree on the recorded object. | Phase 7 record | `phase5/src/freshness.ts`, `phase7/PHASE7.md` |
| O4 | BLOCK and CONDITIONAL mapping | The one-bit circuit output gives BLOCK and CONDITIONAL the same value (0). | Decide the mapping. It does not affect the object. | `phase5/PHASE5.md` section 6 |
| O5 | Darwin circuit id | `phase2/create-processor/CREATE-PROCESSOR.md` says 10. The dry run returns 11. | Resolve before any publication | Phase 4 item 51, Phase 3 item 38 |
| O6 | TAP-21 and TapeKit pins | TAP-21 pin `0x74956236ab64ed143933040b4137e8a352e4d17b` MISMATCH. TapeKit pin `0xb41c1e7602eb5734be2430b72178ccb814a5293d` MISMATCH. | Re-check the source of each pin | `phase4/PHASE4.md` |
| O7 | Proof at a pinned block | `eth_getProof` at block 77435233: 0 of 12 served. A latest-tag proof verified for block 77435256 only. | Rerun the recheck, then rebuild the receipts | Phase 4 items 40 and 41 |
| O8 | Factory provenance | WAIVED. The user decided the waiver on 2026-11-16. Its scope is the X Layer factory at implementation `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`. The waived checks are `factoryImplementationSourceVerification` and `factoryInitializerNumericSemantics`. A waiver is not a check. | Stays WAIVED until a real check exists | Phase 4 item 39, `phase4/PHASE4.md` |
| O9 | Hashing spec | `noema-private/HASHING_SPEC.md` not amended. Four payload shapes differ from its text, not three. The roots are kept. | Upstream Noema decision | Phase 4 item 50 |
| O10 | Circuit 107 | Simulated only. Not published. | Publish only after B1 or B2 clears | Phase 2, Phase 3 item 44 |
| O11 | Circuit 1 computes XOR | The live circuit 1 computes XOR. Phase 1 criterion 8 is FAIL. The object does not use circuit 1. | Carried | Phase 4 item 53 |
| O12 | Verifier FAIL on NAV | The Phase 3 verification receipt is FAIL, because NAV evidence is 60 days old. The BLOCK decision agrees. | Carried | Phase 4 item 54 |
| O13 | Conflict detection | The reducer does not detect conflicts. Case B records the conflict by hand. | Build a detection step | Phase 5 section 7, finding 2 |
| O14 | Attestor authority | AUTHORIZED_ATTESTOR is a label. No signature or registry check is made. | Add the check | Phase 5 section 7, finding 3 |
| O15 | Object schema | Identifiers, representations, parties, rights, obligations, and restrictions are empty in the sample. | Define the schema and fill it | Phase 5 section 8, item 8 |
| O16 | `phase4/src/mpt.ts` against TAP-21 vectors | Vector files and upstream sources are not in the workspace. No conformance claim is made. | Obtain the vectors | Phase 4 item 42 |
| O17 | Phase 4 manifest check | **Closed in Phase 7.** The manifest was rebuilt (`npm run manifest:build`): 199 files listed, `manifest:verify` 331 PASS, 0 FAIL. The two root prompt files are listed now. Phase 4 tests 58 of 58. | Phase 7 record | `phase4/DEPLOYMENT-MANIFEST.json`, `phase7/PHASE7.md` |
| O18 | Upstream license | `tapeout/vendor/noema` has no license. The project owner accepted it for this project only, with no downstream reuse granted. | Jason: obtain a license or written permission before any public repository | `tapeout/vendor/noema/SOURCE.md` |
| O19 | Other third-party code and docs | No LICENSE file was found in `tapeout/` or the phase folders. `okx-tapeout-docs/` holds copies of third-party web pages. | Jason: check the terms before publishing these | File search in this phase |
| O20 | Factory not sealed | `isSealed()` returns 0. Owner is a Safe, `0xb3d85b42a045c1a88d800cad0f55d2566a4d3138`. Informational. | TapeOut protocol owner | `phase2/BLOCKERS.md` Blocker 3 |
| O21 | Chain facts not re-read | Phase 4 item 47: Transistors supply, BEM token, deployer, and publish wallet balances were not re-read. | Re-read before any publication decision | Phase 4 item 47 |
| O22 | Revenue model | Chosen (see PHASE6.md section 3) but not validated. No user interviews, no price, no customers. | Jason confirms the channel | `phase6/PHASE6.md` section 3 |
| O23 | TapeOut ecosystem tools | DeWEB, FabX, TapeCode, TapeKit, and TapeSend are not used. The TapeKit pin does not match (O6). | Decide whether any tool is used | Phase 4 |
| O24 | Cambrian and OKX Onchain OS keys | Not requested. Deferred. | Later phase | Phase 6 prompt |
| O25 | Phase 4 items 48 and 49 | BNB Smart Chain items and the X Layer Transistors beacon are not read on-chain. Status unverified. | Later phase | Phase 4 items 48, 49 |

## 2A. E0 — explicitly not implemented (added Phase 7)

PRODUCT_TRUTH requires: "All unimplemented integrations must remain explicitly marked E0." These are not implemented anywhere in Phases 0–7. They are not presented as settled in any submission document. Phase 7 added the markings; it did not implement the items.

| ID | Item | State | Evidence |
| --- | --- | --- | --- |
| E0-1 | Watch (golden path: resolve -> evidence -> verify -> interpret -> evaluate -> commit -> **watch** -> re-evaluate -> notify) | E0. No watch code, no watcher, no schedule. | No file in phases 0–7 implements a watch. |
| E0-2 | Notify (golden path step after re-evaluate) | E0. No notification code, no channel, no recipient. | No file in phases 0–7 implements a notify. |
| E0-3 | Identifier composition | E0. The sample object records no identifiers, so nothing is composed. The Phase 7 equivalence objects use synthetic CUSTOM identifiers (`SYN-0001`, `SYN-0002`) as demo fixtures only; no real identifier is composed. | `phase1/synthetic-object.ts` (`identifiers: []`); `phase7/src/equivalence-objects.ts`. |
| E0-4 | Rights and obligations | E0. The sample object records no parties, rights, obligations, or restrictions. The Phase 7 equivalence objects carry synthetic rights as demo fixtures only. | `phase1/synthetic-object.ts` (all empty); `phase7/src/equivalence-objects.ts`. |
| E0-5 | Revocation handling | E0 as a system. Phase 7 case E shows a revoked claim on a copy of the object (derived REVOKED, verifier fails closed). No live revocation source, registry, or re-proof path exists. | `phase7/src/revocation.ts`, `phase7/src/cases.ts` (case E). |
| E0-6 | Cross-system equivalence | E0. Phase 7 case A is the same asset recorded twice from the same qualifying evidence, not equivalence across systems. Cross-system equivalence needs real identifiers (E0-3). | `phase7/src/equivalence.ts`, `phase7/src/cases.ts` (case D). |
| E0-7 | Conflict detection | E0. The vendored reducer does not detect conflicts. Case B records the conflict by hand. | `phase5/PHASE5.md` section 7, finding 2; O13. |

## 3. Test and check counts (frozen record)

Run on 2026-12-02. Type check is `tsc --noEmit`. Tests are `vitest run` with the default config (live tests excluded) unless marked.

| Phase | Type check | Tests | Files | Notes |
| --- | --- | --- | --- | --- |
| phase1 | exit 0 | 37 of 37 PASS | 1 | Live read test excluded by default |
| phase2 | exit 0 | 12 of 12 PASS | 1 | Live test excluded by default |
| phase3 | exit 0 | 43 of 43 PASS | 5 | Replay 24/24 internal, 26/26 with pins |
| phase4 | exit 0 | 57 of 58 PASS, 1 FAIL | 5 | FAIL is `files:complete` (O17). Exit record said 58 of 58. |
| phase5 | exit 0 | 51 of 51 PASS | 6 | Demo 9/9 self-checks |
| phase6 | exit 0 | 49 of 49 PASS | 6 | Live suite 1 of 1 PASS (read-only, separate config). Demo 9/9 offline and 9/9 with the live check. |

The fresh-copy check (PHASE6.md, section 5.2) reproduced these counts for phases 1, 2, 3, 5, and 6.

## 4. Phase 7 addendum (2026-12-05)

Phase 7 closed the audit gaps it could close and marked the rest E0 or BLOCKED. It changed three frozen records, each under this new phase record:

- **F13 (manifest):** rebuilt in Phase 7. 199 files listed (was 196; the prompt group now includes `phase7-prompt.md`), 63 artifacts, `manifest:verify` 331 PASS, 0 FAIL (was 325 PASS, 0 FAIL in the Phase 4 exit record; 324 PASS, 1 FAIL at the Phase 6 check). O17 is closed.
- **F19 (test counts):** phase 4 is 58 of 58 (was 57 of 58); phase 5 is 58 of 58 (was 51 of 51; 7 new freshness tests); phase 7 is 19 of 19 (new). Phases 1, 2, 3, 6 unchanged: 37, 12, 43, 49.
- **FROZEN.md and SUBMISSION.md themselves:** edited in Phase 7 (E0 section 2A, O3 and O17 closed, submission counts updated). `phase6/MANIFEST.sha256` was recomputed after those edits: 165 files (was 164; it now also lists `AUDIT-PRODUCT-TRUTH.md`, added after Phase 6 wrote the manifest, and the new hashes of the two edited files). Nothing else in `phase6/` changed.
- **O2 (external pins):** wording corrected, not closed. The pins are still recorded in-repo only. The Phase 4 verifier now prints "VERIFIED against supplied pins ... (recorded in-repo, not yet published outside the repository — Phase 4 item 46)". The machine field names `externalPin` / `externalPins` and the check id `pin:external` are kept for schema stability; they carry `published: false` and the corrected statement. Historical exit records (PHASE4.md, PHASE4-EXIT.md, PHASE5-EXIT.md, PHASE6.md sections 7 and 7.9, phase6 evidence logs) still quote the old wording as printed at the time; they are records, not live wording, and were not rewritten.

## 5. Integrity

Phase 6 writes `phase6/MANIFEST.sha256`, which lists the sha256 of every file under `phase6/` except itself and `node_modules/` (installed packages, rebuilt from each `package-lock.json`). Check it with `sha256sum -c MANIFEST.sha256` from `phase6/`. Any later edit to a listed file changes its hash and makes the manifest stale. Each run of the live demo rewrites `receipts/xlayer-readonly-latest.json`, so that file changes when the demo is rerun.
