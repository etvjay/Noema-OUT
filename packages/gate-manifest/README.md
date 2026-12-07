# Phase 4: factory provenance gate, commitments, deployment manifest, and proof recheck

> Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).

Phase 4 is read-only. It adds receipts, a manifest, and checks under `packages/gate-manifest/`. It changes nothing in `tapeout/`, `noema-private/`, or `okx-tapeout-docs/`.

> Note: this package verifies the full workspace build. Its manifest and gate suites read inputs that are not in this public repo (the TapeOut QA record, the private hashing spec, third-party doc copies, and the full phase dirs), so they do not pass here. They run in the workspace. The receipt and hashing suites in this package do pass here.

## Result

| Item | Result |
| --- | --- |
| Factory provenance gate | WAIVED, never PASS. 26 checks: 11 PASS, 5 INFO, 5 BLOCKED, 2 MISMATCH, 3 UNAVAILABLE. |
| Pinned-block proof (block 77435233) | 0 of 12 `eth_getProof` attempts served a proof in this run. Two earlier runs at other pinned blocks also served none. No attempt was verified. Every pinned read is proof-unavailable under TAP-21 §8.2. |
| Latest-tag proof | Verified against the state root that two operators agree on for block 77435256. This covers a window (77435253 to 77435257), not the pinned block. |
| Phase 3 commitment | Decision BLOCK. `commitmentDigest` is `0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3`. Not published. |
| Deployment manifest | 325 checks pass, 0 fail. 63 artifacts: 35 verified, 3 simulated, 12 blocked, 5 waived, 8 unverified. Every address-shaped and 32-byte hex value in the Phase 0 to 3 files is indexed, except bytecode scan windows, with its status (503 addresses, 92 hashes). |
| Publication blockers | B1 (0.11 BEM) and B2 (2 Transistors id 0) are alternative routes. One must clear. B3 (factory not sealed) is informational. |
| hashingVersion | The vendored code adds `hashingVersion` to four payloads, not three. Keep the roots as computed. Amend `HASHING_SPEC.md` upstream. |

## Scope and limits

- Read-only. The only network use was JSON-RPC reads to public X Layer endpoints, and HTTP GET requests to Sourcify. Stored endpoints are hosts only.
- Nothing was signed, broadcast, or deployed. No container was opened, and no fees were spent.
- No Cambrian or OKX Onchain OS keys were used. They remain deferred. No `packages/gate-manifest/` code reads environment variables.
- `tapeout/`, `noema-private/`, `okx-tapeout-docs/`, and `tapeout/vendor/noema/` were not modified. The tapeout QA gate (`pnpm qa`) writes receipts into the tapeout repository, so it was not run.
- Nothing was committed. The workspace is not a git repository.
- Circuit 107 is simulated only. It is not published.

## 1. Factory provenance gate

Files: `src/gate.ts`, `src/gate-inputs.ts`, `cli/gate.ts` (`npm run gate`), and the receipt `receipts/factory-provenance-gate.json`.

### How it decides

- The inputs are recorded evidence only: the recheck output, the Sourcify output, the proof receipt, the user's waiver record in `tapeout/qa/tapeout-integrity.json` (read only), and the Phase 0 to 2 texts that the checks cite. All 8 cited texts were found.
- Each check records an id, whether it is required, its block, its source, the expected and observed values, a result, the waiver entry that covers it, and a reason.
- Results are PASS, INFO, BLOCKED, MISMATCH, and UNAVAILABLE.
- The gate returns WAIVED only if at least one required check is open and every open required check cites a waiver entry that applies to the live implementation. Otherwise it returns BLOCKED. The gate result has no PASS value. If every required check passed, the gate would still return BLOCKED.
- Fix made in this phase: the first version kept a required check open only for BLOCKED, MISMATCH, and UNAVAILABLE. A required INFO result was ignored. Now any result other than PASS keeps the check open. No required check returns INFO today. Five checks return INFO, and none is required, so the output did not change. `tests/gate.test.ts` covers the case.

### Result

Eight required checks are not PASS. Each one cites the user's waiver.

| Check | Result | Block | Covered by |
| --- | --- | --- | --- |
| `tap21-factory-implementation-pin` | MISMATCH | 77435233 | `userWaiver.acceptedRisks[3]` |
| `tapekit-pin-factory-implementation` | MISMATCH | 77435233 | `userWaiver.acceptedRisks[3]` |
| `factory-not-sealed` | BLOCKED | 77435233 | `userWaiver.acceptedRisks[2]` |
| `sourcify-full-match` | UNAVAILABLE (HTTP 404) | none | `userWaiver.waivedChecks: factoryImplementationSourceVerification` |
| `sourcify-partial-match` | UNAVAILABLE (HTTP 404) | none | `userWaiver.waivedChecks: factoryImplementationSourceVerification` |
| `first-party-source-or-release` | BLOCKED | none | `userWaiver.waivedChecks: factoryImplementationSourceVerification` |
| `initializer-numeric-semantics` | BLOCKED | 75368048 | `userWaiver.waivedChecks: factoryInitializerNumericSemantics` |
| `legal-notice-v2-not-deployed` | BLOCKED | none | `userWaiver.acceptedRisks[3]` |

One required check passes: `factory-implementation-agreed`. Two operators agree that the factory's EIP-1967 slot holds `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a` at block 77435233.

Recorded, but not counted toward WAIVED:

- `factory-implementation-compatibility`: BLOCKED. The waiver lists it under `notCoveredByWaiver`.
- `eth-getproof-pinned-block`: UNAVAILABLE. It is not a required check. See section 4.

The gate's first reason reads: "WAIVED, not PASS. All 8 required items that are not PASS are covered by the user's waiver (2026-11-16)." Feasibility stays BLOCKED: `factoryImplementationCompatibility` is BLOCKED, `overallFeasibilityGate` is BLOCKED, and `containerOpened` is NOT_IMPLEMENTED. Publication stays blocked by Phase 2 Blockers 1 to 3.

### Recorded mismatches

- TAP-21 (Draft, created 2026-09-30, requires TAP-10) pins the factory implementation at `0x74956236ab64ed143933040b4137e8a352e4d17b`. That was the live implementation at block 72010735. At block 77435233 the live value is `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`.
- TapeKit's 2026-10-22 config pins `0xb41c1e7602eb5734be2430b72178ccb814a5293d`. That was the implementation at block 75368047, one block before the upgrade at block 75368048. The QA record (`tapeout/qa/tapeout-integrity.json`) says TapeKit's mainnet test would fail against the live state. Phase 4 did not run that test.

Neither first-party pin can be checked against the other here, and TAP-21 is a Draft.

### The waiver

The user decided this on 2026-11-16. Its scope is the X Layer factory only, at implementation `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`. Its `waivedChecks` name two checks: `factoryImplementationSourceVerification` and `factoryInitializerNumericSemantics`. The BNB factory is outside it. Its accepted risks are:

0. No published source or release note binds the new implementation.
1. The meaning and units of the `initializeV2` numeric arguments (10,000,000 and 1,000,000) are unknown.
2. The factory is not sealed, so the 3-of-5 Safe can upgrade it again.
3. First-party documents conflict with the live state. TAP drafts and TapeKit pin other implementations, and the official site says v2.0 is not deployed.

### What WAIVED means here

WAIVED records the user's decision on named checks. It is not a provenance check. The gate does not verify the implementation's source or its initializer arguments. Keep the label until a real check exists.

### Not run

- A source-level comparison of the live bytecode with a first-party release. No first-party source or release was found.
- Sourcify lookups at a block. Sourcify is not block-based. The results are from the time recorded in `evidence/sourcify-recheck-output.json`.
- `eth_getProof` at the `safe` finality tag. It was not requested.
- The TapeKit mainnet test. It appears only in the waiver record.
- The BNB Smart Chain factory. It is outside this gate.
- The created address of the factory deployment transaction. The evidence does not record it.
- Cambrian and OKX Onchain OS keys. Not used.
- Signing, broadcasting, deployment, container opening, and fee spending. None were performed.

## 2. Commitments and receipts

File: `receipts/phase3-capsule-receipt.json` (schema `phase4-capsule-receipt/v1`). Build with `npm run receipt:build`, and check with `npm run receipt:verify`.

The capsule is `packages/capsule-replay/phase3-capsule.json`. Its sha256 is `a95231a7c3e651db24091d7a2fec7aee13e7cb5527c98dcffb542b5c287a17e3`, and it is 22,511 bytes. It holds object `obj:phase1-custody-bond-2026` at snapshot `snap:phase1-custody-bond-2026@v1`.

| Field | Value |
| --- | --- |
| objectRoot | `0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd` |
| evidenceRoot | `0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a` |
| capsuleRoot | `0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9` |
| as-of | `2026-12-01T10:00:00.000Z` (1796119200000 ms) |
| decision | BLOCK |
| hashingVersion | `noema-hashing-v1` |
| verificationReceiptHash | `0x87065c4696f023fe2d07740ee930c8f37952e4608f9d1438010490f8c0d50bdb` |
| decisionReceiptHash | `0xe147e24bcc25e9e2baf960574598fbac780497d5d56787fcaa5079b07de5b9df` |
| commitmentDigest | `0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3` |

The commitment digest covers the object root, evidence root, capsule root, as-of time, decision, hashingVersion, and both receipt hashes.

Replay re-runs 24 checks, and all 24 pass. Replay does not check four things:

- The live-read and simulated observations. It checks their labels only.
- The verifier output. The recorded `verificationReceipt` says FAIL, because the NAV evidence is 60 days old. Replay does not re-run the verifier.
- The raw object and mandate. Only a pinned root detects a replaced input.
- Factory provenance. The receipt checks the WAIVED label, not the provenance itself.

Verifier runs (read only):

| Run | Result | Exit |
| --- | --- | --- |
| Recorded pins for object root, capsule root, and commitment digest | VERIFIED against external pins | 0 |
| Same, with the object root pin changed in its last hex digit | FAILED at `pin:object-root` | 1 |
| No pins | VERIFIED for internal consistency only | 0 |

**External-pin limitation.** Internal checks cannot detect a consistent rewrite of the capsule, its roots, and this receipt together. A second party detects that rewrite only by comparing these values with values recorded outside this repository. The test "a consistent forgery passes internal checks but fails the external pins" shows this. Nothing has been published. To close the gap, record the three values outside this repository, then verify with:

```
npm run receipt:verify -- --expect-object-root=<objectRoot> --expect-capsule-root=<capsuleRoot> --expect-commitment=<commitmentDigest>
```

## 3. Deployment manifest

File: `DEPLOYMENT-MANIFEST.json` (schema `phase4-deployment-manifest/v1`). Build with `npm run manifest:build`, and verify with `npm run manifest:verify`.

Verification reports 325 checks and 0 failures. The manifest lists 196 files. Verification recomputes each file's sha256 and byte count, checks each cited text line, and recounts the two indexes described under Coverage.

Status vocabulary, from the manifest's `statusRules`:

- verified: confirmed by an on-chain read or a recomputation, or a file digest or text count recomputed at build time.
- simulated: a dry run only (`eth_call` or `eth_estimateGas`). Nothing was broadcast, signed, or spent.
- blocked: a mismatch, missing evidence, or an open blocker stops this item.
- waived: the user accepted this gap in the waiver record, and the record is cited.
- recorded: a Phase 0 to 3 JSON data file holds the value, and no artifact gives its role. Phase 4 did not re-read it or assign it a role. Index entries only.
- unverified: named in a Phase 0 to 3 text file or script, but no artifact gives its role and no result file records it. Phase 4 did not check it.

Recorded and unverified are not publication blockers by themselves. A value that several artifacts name takes the most restrictive of their statuses. Address `0xb41c1e7602eb5734be2430b72178ccb814a5293d` is the factory implementation before the upgrade (verified) and the TapeKit pin (blocked), so the index lists it as blocked.

Counts: 63 artifacts. Of these, 35 are verified, 3 simulated, 12 blocked, 5 waived, and 8 unverified. The eight unverified artifacts are the X Layer Transistors beacon, one new Transistors implementation named in a Darwin script, and six BNB Smart Chain items (the BEM token, the Circuits implementation, a proxy instance, the Transistors contract, its implementation, and its beacon). No read or result file in this workspace records any of them.

Read the "verified" entries with three caveats:

- A file entry vouches for the file's bytes, not their content. The manifest says so in its own note.
- Seven chain facts are Phase 2 observations that Phase 4 did not re-read: the Transistors supply counts, the BEM token, the deployer, the publish wallet, the dead probe address, the Darwin creator, and the createCPU transaction. The manifest gives their block numbers or probe times. Re-read them before any publication decision.
- The TAP-21 pin checks rest on the TAP-21 Draft text and on live reads at the pinned block. The netlist value comes from the Phase 3 capsule.

### Coverage

The manifest is meant to name every artifact, address, contract, transaction, block, and file hash in Phases 0 to 3. Verification enforces these rules:

- Files. Every file under the phase0 to phase3 directories, the phase prompts, the eight input files that Phase 4 cites, and the Phase 4 code and tests is listed with its sha256 and byte count (196 files). The key file is named and excluded.
- Blocks. Every block number that a Phase 0 to 3 file puts on a line with the word "block" is in the blocks list (34 blocks).
- Addresses and hashes in prose and scripts. Every address in a Phase 0 to 3 markdown file or script is an artifact or is listed in `notChecked`. Every 32-byte hash in a Phase 0 to 3 markdown file is an artifact or is listed in `notChecked`.
- Addresses and hashes in data. The address index (503 values) and the hash index (92 values) list every address-shaped and 32-byte hex value in the Phase 0 to 3 files, JSON included. Each entry gives its files, its occurrence counts, and its status.

Limits of this coverage:

- A block number on a line without the word "block" is not found.
- The index records a value. It does not say what the value means, unless an artifact names it.
- Scan outputs are recorded, not re-read. Of the 468 distinct addresses in `packages/onchain-publish/create-processor/scan-processors-result.json`, two are artifacts (the evaluation processor and the Darwin CPU). The other 466 are recorded values with no role assigned here.
- The index leaves out the sliding windows in `packages/onchain-publish/token-chase/bytecode-scan-result.json`. The scan labels them unconfirmed. The PUSH literals that remain are indexed as recorded values, and not all of them are addresses. The Transfer event topic is one of them.

### Publication blockers

Exact values from `packages/onchain-publish/BLOCKERS.md`:

| ID | Action | Amount | Recipient | Last recorded holder |
| --- | --- | --- | --- | --- |
| B1 | BEM transfer on X Layer. Token `0x60e62efa9405d6873c5deabd4e6cc91c25363952` (8 decimals). Call: `transfer(0xD8E03769d8620af7a11f485C48FC076Fc15cbf46, 11000000)`. | 11,000,000 base units (0.11 BEM) | `0xD8E03769d8620af7a11f485C48FC076Fc15cbf46` | Deployer `0x571d447f4f24688ec35ccf07f1d6993655f6af15` holds 41,764,512,395 base units (417.64512395 BEM) at block 77375778. |
| B2 | Transistors ERC-1155 `0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D`. Call: `safeTransferFrom(<holder>, 0xD8E03769d8620af7a11f485C48FC076Fc15cbf46, 0, 2, 0x)`. | 2 of token id 0 | `0xD8E03769d8620af7a11f485C48FC076Fc15cbf46` | Deployer holds 99,989 of id 0 (probe at 2026-12-01T16:36:44.917Z). `supplyCap()` and `minted()` are both 100,000, so id 0 cannot be minted. |
| B3 | Factory seal. No transfer. Informational in BLOCKERS.md. | None | None | Owner Safe `0xb3d85b42a045c1a88d800cad0f55d2566a4d3138` (3 of 5). `isSealed()` is 0 at block 77435233. |

B1 and B2 are two alternative routes to the same outcome. Clearing either one unblocks publication. B3 is not actionable by anyone right now.

### Findings (8, all blocked)

1. `hashing-version-four-payloads`: four payloads differ from the spec (section 5).
2. `darwin-circuit-id-conflict`: CREATE-PROCESSOR.md says circuit id 10. The dry run at block 77375912 returns 0x0b (11). Open from Phase 3 (criterion 38).
3. `phase3-verifier-fail`: the Phase 3 verification receipt records FAIL, because the NAV evidence is 60 days old. The BLOCK decision agrees.
4. `phase1-criterion-8-fail`: the deployed circuit behaves as XOR, not as the AND model. Phase 1 criterion 8 is FAIL.
5. `eth-getproof-not-served`: no proof at the pinned block (section 4).
6. `count-probe-empty`: `packages/onchain-publish/alternatives/count-probe-result.json` is 0 bytes. Nothing cites it.
7. `tap21-draft-pins`: TAP-21 is a Draft, and its factory pin does not match the live implementation.
8. `external-pin-not-published`: no external pin exists for the commitment (section 2).

### Earlier phase exits, as recorded

- Phase 1: 13 PASS, 1 FAIL (criterion 8).
- Phase 2: 15 PASS.
- Phase 3: 35 PASS, 1 PARTIAL (16), 2 OPEN (37 and 38), 3 RECORDED (39, 42, 45), 1 closed in Phase 3 (40), 2 CARRIED (41, 44), and 1 NOT CITED (43).

### Not covered by the manifest

The manifest's own `notChecked` list includes the BNB Smart Chain factory `0xa68cCF4931d98ad0A4BE15eE40542eDc0DEc6422`. TAP-21 and `tapeout/qa` name it, but Phase 4 did not read it. The list also says how the bytecode scan result is treated: it is hashed, its sliding windows are not indexed, and its PUSH literals are indexed as recorded values. `packages/onchain-publish/publish/wallet.key` is named as excluded. It was not opened, hashed, or scanned.

## 4. Proof recheck (TAP-21 and eth_getProof)

The current run used three scripts, all on 2026-12-02 UTC: `evidence/rpc-recheck.mjs` at 09:38:08, `evidence/proof-latest.mjs` at 09:38:17, and `evidence/sourcify-recheck.mjs` at 09:38:20. Each is read only. The operators are OKX (hosts `rpc.xlayer.tech` and `xlayerrpc.okx.com`) and dRPC (host `xlayer.drpc.org`).

The heads were OKX at 77435237 and dRPC at 77435235. The TAP-10 §5.3 pinned block is 77435233 (`0x49d9161`), four blocks behind the OKX head. Two operators agree on its header:

- state root `0x6598c457c4aa7242292a0943a4d0c45064d180b67bca1e8989d9384f07d55041`
- hash `0xd532e56f25ecdc5ad2790d5fc7aaf343e9f1cd779549d6bfa69933ea4bb6e2e6`

At that block, two operators agree that the factory's implementation slot holds `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`.

### Pinned block: not served

The recheck asked for four targets at the pinned block: the factory implementation slot, the site store implementation slot, the processor beacon slot, and the beacon implementation slot. It asked each target at three endpoints, for 12 attempts. None returned a proof.

- The two OKX endpoints returned error -32601, "rpc method is not whitelisted" (8 attempts).
- dRPC returned error 27, "Unknown state. First available state is 1" (4 attempts).

Two earlier runs pinned other blocks: 06:46:31 UTC for block 77424884, and 07:42:46 UTC for block 77428316. Their raw outputs are in `evidence/prior-run/`, and the 06:46 run also has a proof receipt there (`proof-availability.json`). Each run served 0 of its 12 pinned attempts, so the result holds across all three runs. The current proof receipt records `proofAttempts` 12, `proofsServed` 0, and `proofsVerified` 0 for block 77435233.

Under TAP-21 §8.2, every pinned target is proof-unavailable. No pinned read is proof-verified, and this work does not claim one.

A served answer at the pinned block is checked when one exists. For each target, `proof-availability` takes the `eth_getProof` answer that the recheck kept in `calls`. It requires the answer's address to be the target's address, and it verifies the account and slot against the state root that two operators agree on for block 77435233. The verified value is then compared with the value that two operators agree on for that slot. The result is one of four observations: `verified-at-agreed-header`, `verified-value-differs`, `verified-no-agreed-value`, or `served-unverified`. A target with a verified answer gets the TAP-21 outcome `not-assigned`. A target with no verified answer stays `proof-unavailable`. The verifier does not yet meet TAP-21 (section 6), so `proven` and `proof-mismatch` are never assigned here.

No served answer exists in the recorded runs, so the live path has not been exercised. The unit tests use a real served answer from the latest-tag run, with a header value that the test sets. They check the wiring, not a live pinned-block read.

### Latest tag: verified for one block

The latest-tag run asked three endpoints for the factory implementation slot. Both OKX endpoints refused it with -32601. dRPC served the proof. The served proof verifies against the state root that two operators agree on for block 77435256:

- state root `0x184a9c3703964ee39380397d52984f6cff43b2f033e27d342718b3d534e64289`
- value `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a` (the live implementation)
- agreed window 77435253 to 77435257. The heads moved during the run.

The receipt labels this observation `verified-at-agreed-header` and assigns no TAP-21 outcome (`not-assigned`). It describes that window only. It is not a proof for block 77435233.

### Sourcify

The chains endpoint returns HTTP 200 and lists chain 196. The full-match and partial-match lookups for `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a` both return HTTP 404. No source is published for the live implementation.

### What this shows and does not show

- It shows that neither OKX endpoint nor dRPC serves `eth_getProof` at the pinned block. It also shows that dRPC serves a latest-tag proof that verifies against an agreed header.
- It does not show a proof-verified result at block 77435233, and it gives no TAP-21 outcome for the pinned reads.
- It does not show that the verifier conforms to TAP-21 (section 6).

The proof policy: an outcome is proven only when a proof verifies against the header that two operators agree on, at the block of the read. Anything else is proof-unavailable. A proof-mismatch needs a verified proof that contradicts the agreed answer.

`eth-getproof-pinned-block` is recorded as UNAVAILABLE and is not a required check, so WAIVED does not count it. It becomes INFO when a served answer verifies against the agreed header, and MISMATCH when a verified value differs from the agreed value. Whether it should become a required check is a decision for the user.

## 5. hashingVersion analysis

Question (Phase 3 PARTIAL, criterion 16): which payloads in the vendored code differ from the spec, and which rule reproduces the recorded roots?

Inputs and method:

- Spec: `noema-private/HASHING_SPEC.md`, sha256 `fdcdce820d252252331644851e14e38a30a157aea378b1e1a6dd1452bfdbb26c`, 2,460 bytes. Its upstream history is one commit, `841f991386840b3bfb64725a737a638fa11b10c6` (2026-08-14). It has never been amended.
- Vendored rule: `tapeout/vendor/noema/packages/canonicalization/src/index.ts`, sha256 `f24f4bf0cd192795951bade906f05365e029c98f59c83a87079493849d709bc5`. This matches `vendor/noema/SOURCE.sha256`. The snapshot is upstream commit `d8a2cc388f1d4b82d1bb71328aa366d8628c3913`, taken 2026-11-16.
- Method: read only. `npm run hashing:analysis` regenerates `analysis/hashing-diff.json` byte for byte.

### Four payloads differ, not three

Phase 3 EXIT rows 16 and 37 and the Phase 4 brief say three. The vendored code differs in four:

1. Object projection. It adds `domain` (`noema:economic-object:v1`) and `hashingVersion`. The spec names the object domain but does not say where it goes in the projection.
2. Evidence leaf. It adds `hashingVersion`. It also fills an absent `locator` with null and an absent `freshness` with "UNKNOWN". The spec states neither default.
3. Merkle pair. It adds `hashingVersion`.
4. Empty evidence set. It adds `hashingVersion`.

Three more rules appear in the code but not in the spec:

- Check fields. The object payload keeps only `id`, `type`, `subject`, `result`, `evidence`, `ruleVersion`, and `reason` for each entry in `verification.checks`. The spec lists `verification.checks` without naming its fields. The Phase 3 object has no checks, so no recorded root tests this rule.
- Layer order. The code sorts each Merkle layer after pairing. The spec sorts the leaves and the two children of each pair. It does not sort the layers above them.
- Version tag. The code defines `HASHING_VERSION = "noema-hashing-v1"` and writes it into the four payloads. The spec defines domain separators such as `noema:economic-object:v1`, but no `hashingVersion` value.

### Which rule reproduces the recorded roots

The recorded roots are the objectRoot and evidenceRoot in section 2.

| Rule | objectRoot | evidenceRoot |
| --- | --- | --- |
| Vendored, as shipped | reproduces | reproduces |
| Spec-listed (no hashingVersion, no object domain key) | does not reproduce | does not reproduce |
| Vendored, object payload without domain key | does not reproduce | reproduces |
| Vendored, object payload without hashingVersion | does not reproduce | reproduces |
| Vendored, leaf payload without hashingVersion | reproduces | does not reproduce |
| Vendored, pair payload without hashingVersion | reproduces | does not reproduce |
| Vendored, empty-set payload without hashingVersion | reproduces | reproduces (not exercised: no empty evidence set) |
| Vendored, absent locator left out | reproduces | does not reproduce |
| Vendored, absent freshness left out | reproduces | reproduces (not exercised: every item has freshness) |
| Vendored, layers not sorted | reproduces | reproduces (not exercised) |

The Phase 1 capsule root and the Phase 3 capsule root both reproduce with the vendored canonicalizer. Both capsule formulas take `hashingVersion` as an input.

### Upstream history

The spec has not been amended since its bootstrap commit. That commit defined `HASHING_VERSION`, but no payload used it. Commit [81c74920](https://github.com/etvjay/Noema/commit/81c74920485e1e8e4b3ffff558a336a3b2549d21) (2026-08-15, "fix(canonicalization): exclude verification timestamps from object roots") added `hashingVersion` to the four payloads. The same commit replaced the full check objects with a whitelist of fields (`id`, `type`, `subject`, `result`, `evidence`, `ruleVersion`, `reason`) that drops the timestamp.

### Recommendation

Keep the roots as computed. Use the vendored rule, `noema-hashing-v1` as shipped in `d8a2cc38`, as the reference. Phase 1 and Phase 3 roots do not change.

Amend `HASHING_SPEC.md` upstream in Noema. The amendment should state:

- the four payload shapes;
- where the object domain key goes;
- the absent-field defaults for locator and freshness;
- the check fields;
- the Merkle layer order; and
- a version tag.

Handoff §14.1 (`noema-private/docs/reference/noema_developer_handoff_v1.md`, line 729) requires the spec to define the canonical serialization, the included and excluded fields, array ordering, evidence leaf construction, Merkle pair ordering, the hash algorithm, and a version tag or domain separator. The current spec covers most of these, including the domain separators. It does not define the `hashingVersion` value, the check fields, the defaults for absent fields, or the sort of each Merkle layer.

Before any new root depends on a rule that Phase 3 does not exercise (the empty-set payload, the freshness default, the layer sort, and the check whitelist), add test vectors for it.

## 6. Merkle-Patricia verifier and TAP-21

`src/mpt.ts` checks an `eth_getProof` response against a state root:

- Each proof node must hash to its parent reference (keccak256). Unused proof nodes are rejected.
- Branch, extension, and leaf nodes are walked along the key. The account leaf is decoded, and its nonce, balance, storage root, and code hash are compared with the response. One storage slot is verified against the storage root.
- The live latest-tag proof verifies with it. A test shows that a proof stops verifying once a node no longer hashes to the state root.

It is a partial TAP-21 checker, so its answers are observations and not TAP-21 outcomes. Known gaps against TAP-21 §4 to §6:

- Canonical RLP and the nesting limit of 64 (§4 item 8) rely on viem's `fromRlp`. Phase 4 did not confirm what that decoder rejects.
- Embedded nodes: §5 item 6 requires every embedded list to be shorter than 32 bytes. The code accepts inline lists of any length.
- Hex-prefix padding is not checked.
- Account fields: the code has no leading-zero check on nonce and balance, and no 32-byte check on `storageRoot` and `codeHash` (§6).
- Storage: §6 item 4 requires exactly one entry per slot, and it rejects a slot value whose first byte is zero. The code takes the first matching entry and does not check the first byte.
- Empty extensions and leaves without values are not rejected by name.

TAP-21's Test Cases name four vector files in `assets/tap-21/`: `trie.json`, `mainnet-bsc-11.1013.json`, `layouts-mainnet.json`, and `negative.json` (17 RLP, 23 trie, 15 account, and 3 address-word cases). None of them is in this workspace. TAP-21 also cites upstream sources that are not here: `ethereum/tests` TrieTests (commit `c67e485ff8b5be9abc8ad15345ec21aa22e290d9`), `spec/vectors/tap-20-proof.json` and `verify.py` in the TapeAPI repository, the `sdk/test/fixtures` files, and the reference implementation `sdk/src/proof.js`. The verifier has not been run against any of these. Until it has, no TAP-21 conformance claim applies.

TAP-21 status: the spec is now present as `okx-tapeout-docs/tap-TAP-21.md`. It is a Draft, created 2026-09-30, and it requires TAP-10. It was fetched 2026-12-01 from [the TapeOutProtocol TAPs repository](https://raw.githubusercontent.com/TapeOutProtocol/TAPs/main/TAPs/TAP-21.md). Phase 0 and the Phase 1 entry note record it as missing. That was true when they were written.

## 7. Corrections to earlier phase records

No earlier phase file was edited. These corrections are recorded here:

1. hashingVersion: four payloads, not three (PHASE3-EXIT rows 16 and 37; section 5).
2. TAP-21: Phase 0 (`docs/PHASE0.md` lines 21 and 201) and the Phase 1 entry note (`docs/PHASE1-ENTRY.md` line 53) record it as missing. The copy is now present (section 6).
3. Blockers: `packages/onchain-publish/BLOCKERS.md` lists three. Blocker 3 is informational, and Blockers 1 and 2 are alternative routes.
4. Darwin circuit id: `packages/onchain-publish/create-processor/CREATE-PROCESSOR.md` line 85 says 10. The dry run at block 77375912 returns 0x0b (11). The conflict is still open.

## 8. What Phase 5 builds on

1. The commitment: `commitmentDigest`, `objectRoot`, and `capsuleRoot`. Record them outside this repository, then verify with the `--expect` pins (section 2). Until then, a consistent rewrite passes.
2. The manifest, as the reference for Phase 0 to 3 artifacts. Rebuild and verify it after every change. Re-read the Phase 2 observations (the B1 and B2 holders and the Transistors supply) before any publication decision.
3. The gate, as the factory state: WAIVED, not PASS. Replace it only with a real provenance check. That means source verification or a first-party release binding for `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a`, plus a reconciled TAP-21 and TapeKit pin.
4. The proof scripts and policy. The pinned-block check (section 4) verifies a served answer, but the recorded runs serve none. Phase 5 needs an endpoint that serves a proof at a pinned block, and a verifier that meets TAP-21, before it can claim a proof-verified read. The pinned block moves, so rerun the recheck and rebuild the receipts before using the result.
5. The MPT verifier, after the gaps in section 6 are closed and it passes TAP-21's vectors once they are obtained.
6. The `noema-hashing-v1` rule as shipped in `d8a2cc38`, with the spec amendment from section 5. Do not change roots to fit the spec.
7. Open items: Phase 1 criterion 8 (the live circuit is XOR, not AND); the Darwin circuit id (10 or 11); the Phase 3 verifier FAIL (NAV evidence 60 days old); Blocker 1 or 2; the factory seal (owner Safe); and the empty count-probe file.
8. Labels stay as they are: factory provenance WAIVED, circuit 107 simulated only, and the Phase 3 decision BLOCK.

## 9. Reproduce

From `packages/gate-manifest/`:

```
npm run gate
npm run hashing:analysis
npm run proof:check
npm run receipt:verify
npm run manifest:build
npm run manifest:verify
npx tsc --noEmit
npx vitest run
```

`proof:check` rebuilds the proof receipt from the recorded evidence, and it makes no network calls. The recheck scripts (`npm run rpc:recheck`, `evidence/proof-latest.mjs`, and `evidence/sourcify-recheck.mjs`) make network reads. They move the pinned block, so run them only to refresh the evidence. After a refresh, rebuild the proof receipt, the gate, and the manifest.
