# TapeOut Accelerate submission: Noema on TapeOut

Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).

**Status: draft for Jason. Not submitted.** Form: https://forms.gle/EoDNbxQ65dev1wFd9. The form sits behind a Google sign-in, so its field labels could not be read. The sections below follow the event's stated requirements (product, target users, revenue model, why users pay, TapeOut use, access link, new work, demo video). Match each section to the form's field when you paste.

Fields marked `[TODO: Jason]` need your input. Nothing else in this file is pending.

---

## Project name

Noema on TapeOut: the Evidence-Bounded Economic Object

## One-line description

Noema keeps a checkable, time-stamped record of an asset. The record says what the asset is, how it is represented, what attaches to holding it, and what is known about it, when, and how old that is. Gaps and open conflicts stay visible.

## Category

Tool. A command-line demo, plus one read-only check of TapeOut contracts on X Layer.

## 1. The product: the Economic Object

Noema's product is the Economic Object. It has four parts.

- **Identity:** what the asset is.
- **Representation:** claims about the asset, each tied to its evidence.
- **Rights and obligations:** what attaches to holding the asset.
- **Evidence and time:** what is known, when it was observed and fetched, how old it is, and what is still open.

The sample object is `obj:phase1-custody-bond-2026`. It is SYNTHETIC: a test record for one bond, not real data.

| Part | Sample content |
| --- | --- |
| Identity | BOND, secondary CUSTODIED_COLLATERAL, confidence 0.95 |
| Representation | Custody: VERIFIED. NAV: 1250.75, observed, shown as STALE_NOT_VERIFIED. Risk rating: "A", inferred, shown as INFERRED_NOT_VERIFIED. |
| Rights and obligations | None recorded. The record shows this as a gap. |
| Evidence and time | Custody filing: 1 day old. NAV from a reference API: 60 days old, outside the 7-day window. AI analysis: 0.5 days old. |
| Status | Recorded PARTIALLY_RESOLVED. Derived STALE. The two are shown side by side. |
| Roots | objectRoot and evidenceRoot. Two independent implementations reproduce them. Both match the recorded pins. |

A mandate (ALLOW, BLOCK, or CONDITIONAL) is one reader of the object. This build includes one: a portfolio mandate, labelled CONSUMER. For the sample it returns BLOCK. The object does not depend on that output.

**What this section does not prove:** that the bond exists or is custodied; legal rights or obligations; issuer truth; that any identifier is real (the sample records none).

## 2. The problem

Asset records often hide stale or conflicting evidence, or drop it when a newer record arrives. A reader can then act on an outdated view without knowing it. Noema keeps the evidence, its times, and the open issues visible.

## 3. Target users and how to reach them

- **Portfolio and risk teams** that decide whether to act on an asset they hold.
- **Auditors** who need to know what was known, and when.
- **Developers** who reference assets by identifier. The sample has no identifiers yet, so this use is not shown.

How we reach them: direct outreach to portfolio and risk leads at teams that hold custodied collateral or bond-like positions. No outreach has been done yet. `[TODO: Jason: confirm this channel and name the first teams to contact, if you have any.]`

## 4. Revenue model

One model: **paid object checks for portfolio and risk teams.** A team pays a recurring fee to receive a current, time-stamped Economic Object for each asset it holds, with stale and conflicting evidence flagged. Price: not set.

Not claimed: willingness to pay, demand, customers, retention, or revenue. None of these has been tested.

## 5. Why users would pay and keep using it

Hypothesis, not yet tested: a reader who acts on an asset needs to see stale or conflicting evidence first, and the cost of acting on an outdated record is high. Each check would show what has gone stale, what conflicts, and what is still open. No user has been interviewed. No price has been tested.

## 6. TapeOut and X Layer use

The event requires that the project use TapeOut circuits, contracts, or onchain data on X Layer. This is how Noema uses them, stated plainly.

**What runs.** `npm run demo` ends with a live read-only check of X Layer (chain 196). It reads six facts from the public endpoint and compares each with the recorded value. The read methods are `eth_chainId`, `eth_blockNumber`, `eth_getBlockByNumber`, `eth_getCode`, `eth_getStorageAt`, and `eth_call`. Any other method is refused before anything is sent. No signing, no transaction, no fee.

| Item | Address or ID | Used for | Status in the latest run |
| --- | --- | --- | --- |
| X Layer | chain ID 196 | every read | Chain ID matched |
| TapeOut factory proxy | `0x1f09daefa827f02cbb40967cc91b259763760761` | code present; EIP-1967 implementation slot read | Code present |
| Factory implementation | `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a` | compared with the live slot | Matched |
| Evaluation processor | `0x839bdd6fa7a66416a609a735e11de5411b98574e` | code present; circuit 1 read by `eth_call` | Code present |
| Circuit 1 on that processor | circuit ID 1 | arity and truth table read | Matches the recorded values: XOR |
| Noema mandate circuit | circuit ID 107 | simulated only, not on chain | Not published |
| Noema publishing wallet | `0xD8E03769d8620af7a11f485C48FC076Fc15cbf46` | recipient for publication (not yet used) | No transactions sent; dry runs only |

**What the on-chain part proves.** The endpoint returned the recorded values at the blocks it reports. That is a read-only check of what the public endpoint says today.

**What it does not prove.** That the contracts are correct or safe. That the factory is verified: factory provenance stays WAIVED, not PASS. That the Economic Object depends on the chain: it does not. Circuit 1 computes XOR, not AND, so it is not the circuit the mandate needs. Circuit 107 is simulated only and is not on chain.

**Publication is blocked.** Putting circuit 107 on chain needs 0.11 BEM or 2 of Transistors id 0 in the publishing wallet. Neither is done, and nothing has been spent.

**TapeOut ecosystem tools.** DeWEB, FabX, TapeCode, and TapeSend are not used. TapeKit is not used: a TapeKit configuration pin did not match the live state, so no TapeKit call is made.

## 7. Access link and repository

Access: a command-line demo. There is no hosted app.

Repository: `[TODO: Jason: public repository URL. Before publishing, settle three things: the upstream Noema license, whether the tapeout/ code may be published, and the exclusion of phase2/publish/wallet.key. PHASE6.md, section 7, has the details.]` Judges need a working checkout, so the repository must include the workspace folders the demo imports.

How to run it: see `README.md`, section "How to run the demo".

## 8. Demo video

`[TODO: Jason: video link after you record it from VIDEO-SCRIPT.md. Three minutes or less.]`

## 9. Existing project or new work

`[TODO: Jason: confirm this status and the entry category. The public upstream repository etvjay/Noema was created on 14 August 2026, before the event opened on 16 October 2026. That makes Noema an existing project under the event rules. Confirm this, and confirm that the new work below is substantial.]`

These components existed before Phase 1 began. This build reads them and does not change them (`phase0/PHASE0.md`, section 3):

- The Economic Object reducer, schemas, and mandate logic in the upstream Noema packages, vendored from https://github.com/etvjay/Noema at commit `d8a2cc388f1d4b82d1bb71328aa366d8628c3913` (snapshot dated 16 November 2026).
- Evidence Capsule v2 and its replay (`tapeout/packages/evidence-capsules/`).
- The read-only TapeOut adapter (`tapeout/adapters/tapeout/`) and the workbench app (`tapeout/apps/web/`).

New work in this build. Files for each phase are dated 1 to 2 December 2026 (Phase 0 on 1 December):

- **Phase 0.** The pinned record and entry criteria (`phase0/PHASE0.md`).
- **Phase 1.** The sample object, its evidence, and a capsule with recomputed roots. The live circuit was read, and it computes XOR.
- **Phase 2.** A local AND circuit (two NAND gates). A dry run of publication on the processor. Two publication routes, both blocked. A search over all 16 legitimate input and output encodings. None makes the XOR circuit match the mandate table on all four rows; the best matches three.
- **Phase 3.** Evidence Capsule v3 and a replay tool. Tamper tests: naive edit, consistent forgery, and eval-output edit.
- **Phase 4.** A deployment manifest of 199 files, factory checks, a commitment record, and a receipt verifier. Rebuilt in Phase 7: `manifest:verify` 331 checks PASS, 0 FAIL.
- **Phase 5.** The Economic Object demo: the object view, three adversarial cases, the replay command, the consumer reading, 58 tests (51 in Phase 5, plus 7 freshness tests in Phase 7), and a judge walkthrough.
- **Phase 6.** A live read-only X Layer check with its own offline tests and live suite, the demo path that runs it, and this submission package.
- **Phase 7.** Freshness source fixed to evidence age; equivalence cases D (A/B/C) and revoked case E; E0 markings; pins wording corrected; Phase 4 manifest fixed. 19 tests.

## 10. Team and contact

`[TODO: Jason: team members, role of each, and a contact method for the organizers.]`

## 11. Honest status

- **Verified, offline:** roots reproduced by two implementations; replay 24 of 24 internal and 26 of 26 with pins; the naive edit and the eval-output edit both fail replay; a re-sealed forgery passes internal checks and fails against the pins.
- **Verified, live:** six of six read-only checks on X Layer, in the latest run (receipt `phase6/receipts/xlayer-readonly-latest.json`).
- **Tests:** phase 7 19 of 19; phase 5 58 of 58 (51 in Phase 5, plus 7 freshness tests in Phase 7); phase 6 49 of 49 offline, plus 1 live; phase 3 43 of 43; phase 1 37 of 37; phase 2 12 of 12. Phase 4 58 of 58, fixed in Phase 7 (the manifest was rebuilt; `manifest:verify` 331 checks PASS, 0 FAIL).
- **Simulated:** circuit 107, through a state-overridden `eth_call` at block 77374023. Not published.
- **Blocked:** publication (0.11 BEM, or 2 of Transistors id 0). Pins are recorded in-repo only (`phase5/src/pins.ts`); they are not yet published outside the repository (Phase 4 item 46). Factory provenance is WAIVED, not PASS.
- **Known failure:** the live circuit 1 computes XOR, not AND (Phase 1 criterion 8 is FAIL).
- **Not claimed:** that the bond exists or is custodied; that the NAV is correct; legal rights or obligations; issuer truth; that the attestor is authorized (a label only); that any user pays; that any of this is production data.
- **E0 — not implemented, explicitly marked (PRODUCT_TRUTH requires this):** watch (golden-path step, no code); notify (golden-path step, no code); identifier composition (the sample records no identifiers; the Phase 7 equivalence objects use synthetic CUSTOM identifiers as demo fixtures only); rights and obligations (the sample records none; the Phase 7 equivalence objects carry synthetic rights as demo fixtures only); revocation handling (Phase 7 case E shows a revoked claim on a copy; no live revocation source, registry, or re-proof path exists); cross-system equivalence (Phase 7 case A is the same asset recorded twice, not equivalence across systems); conflict detection (the reducer does not detect conflicts; case B records the conflict by hand). See FROZEN.md section 2A for the E0 list.

## 12. Where each judging criterion is addressed

| Criterion | Where to look |
| --- | --- |
| User value and commercial potential | Sections 2 to 5 |
| Innovation | Section 1 (the Economic Object) and section 6 (live check against recorded values) |
| Ecosystem integration | Section 6 |
| Product readiness and user experience | Section 7 (how to run) and section 11 (status) |
| Demo video | Section 8 |

## 13. Licensing and third-party code

The upstream Noema packages are licensed Apache-2.0: `LICENSE` was pushed to `etvjay/Noema` on 4 December 2026 (commit `649971f4`, branch `agent/bootstrap-foundation`, Copyright 2026 Jason), and GitHub now reports Apache License 2.0 for the repository. The vendored copy in `tapeout/vendor/noema` is a read-only snapshot at `d8a2cc3` of that licensed upstream. Publishing the `tapeout/` code itself is a separate visibility decision — `etvjay/tapeout` is still private.
