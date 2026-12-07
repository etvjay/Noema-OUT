# Phase 5: Noema on TapeOut

Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS). The object is SYNTHETIC: `obj:phase1-custody-bond-2026` is a Phase 1 test object, not a real bond. Circuit 107 is simulated only and not published. The live circuit 1 computes XOR, not AND.

**Status:** the build and tests pass (section 9). Phase 5 closes no open Phase 4 item. Phase 4 item 46 stays OPEN. Exit record: [PHASE5-EXIT.md](PHASE5-EXIT.md).

## 1. The product is the Economic Object

Noema describes an asset as an **Economic Object**: a record that anyone can read and check. It holds four things:

- **Identity**: what the asset is.
- **Representation**: what the object says about the asset, as claims, each tied to evidence.
- **Rights and obligations**: what attaches to holding the asset.
- **Evidence and time**: what is known, when it was observed and fetched, how old it is, and what is still open.

A mandate (ALLOW, BLOCK, or CONDITIONAL) is one reader of the object. The object does not depend on it. This phase builds one mandate reader, a portfolio mandate. Each line in the demo that states a decision outcome carries the tag `CONSUMER`.

## 2. The Economic Object as recorded

This is `obj:phase1-custody-bond-2026`, version 1, from Phase 1. Each value appears in the output of `npm run demo -- --object`.

| Part | What the record says |
| --- | --- |
| Identity | BOND, secondary CUSTODIED_COLLATERAL, confidence 0.95. Identifiers: none recorded. |
| Representation | Three claims. Custody: `collateral.custodied = true`, VERIFIED. NAV: `nav.published = 1250.75`, OBSERVED, shown as STALE_NOT_VERIFIED. Risk rating: `"A"`, INFERRED, shown as INFERRED_NOT_VERIFIED. Representations and relationships: none recorded. |
| Rights and obligations | Parties, rights, obligations, and restrictions: none recorded. This is a gap in the record, not a fact about the asset. |
| Evidence and time | Custody filing: FILING from PRIMARY_SOURCE, 1 day old, FRESH. NAV: API_RESPONSE from REFERENCE_DATA, 60 days old, STALE. AI analysis: DOCUMENT from AI_INFERENCE, 0.5 days old, FRESH. Ages are as of 2026-12-01T10:00:00Z, with a 7-day window. |
| Exceptions | EVIDENCE_STALE, WARNING, OPEN, on the NAV claim. |
| Lineage | NOT VALID: no provenance edges, and no source snapshots supplied. |
| Status | Recorded PARTIALLY_RESOLVED. Derived STALE. The two disagree, and both are shown. |
| Roots | objectRoot `0xac50d76f...d1fd` and evidenceRoot `0x53bfc2a6...d9d2`. Vendored code and independent replay code agree. Both match the Phase 1 pins. |
| Verifier | noema-verifier-v1: overall FAIL. One FRESHNESS FAIL (NAV). Two UNRESOLVED checks on the AI claim: inference cannot establish verified state, and AI evidence cannot satisfy verification authority. |

**What the object proves:** which claims, evidence, and exceptions it records, with observed and fetched times for each evidence item. That the same content gives the same roots under two implementations. How the verifier scores each claim at the as-of time.

**What it does not prove:** that the custody filing is true. That the NAV is current or correct. That the bond exists or is held on any chain. Legal rights, obligations, issuer truth, or offchain evidence correctness.

## 3. Adversarial cases

`npm run demo` runs each case on a copy. The Phase 1 object is never changed (self-check G.6).

### Case A: stale NAV evidence

- **Input:** the NAV evidence was observed 60 days before the as-of time. The window is 7 days.
- **What the object does:** stays visible, with all 3 claims, 3 evidence items, and 1 exception. The NAV claim moves to STALE in version 2 after a refresh step. Derived status: STALE. A probe shows that the store refuses to rewrite recorded version 1 (`Immutability violation`).
- **Proves:** the NAV value and its evidence stay in the object, with their times. The object says the evidence is outside the window. A recorded version cannot be replaced silently.
- **Does not prove:** that the NAV is wrong. STALE means old, not false. The current NAV. Anything about custody.
- **Checks:** 7 of 7 PASS.

### Case B: conflicting evidence

- **Input:** a SYNTHETIC custodian statement (ATTESTATION, AUTHORIZED_ATTESTOR, fresh) says the collateral is not custodied.
- **What the object does:** shows CONFLICTING. Both custody claims show CONFLICTING_NOT_VERIFIED. The verifier reports 2 EVIDENCE_CONFLICT FAILs. A BLOCKING conflict exception is OPEN. Nothing is dropped, and the object picks no winner.
- **Proves:** both records exist, with their times. The object lists both sides and the open exception.
- **Does not prove:** which statement is true. That the statement came from the custodian, because no signature is checked. Anything about the real bond, because the case is synthetic.
- **Checks:** 6 of 6 PASS.

### Case C: tampered capsule

Replay re-derives the roots, the evidence section, the mandate decision, and the local eval from the capsule's fields. Then it checks the capsule root.

| Replay run | Result | Failed checks |
| --- | --- | --- |
| Genuine capsule, internal checks | PASS 24/24 | none |
| Genuine capsule, with pins | PASS 26/26 | none |
| Naive edit (NAV freshness flag changed from STALE to FRESH, not re-sealed), internal checks | FAIL 19/24 | subject:object-root, subject:evidence-root, receipt:verification-roots, evidence:section, integrity:capsule-root |
| Naive edit, with pins | FAIL 19/26 | the five above, plus pin:object-root and pin:capsule-root |
| Consistent forgery (flag changed, capsule rebuilt and re-sealed), internal checks | PASS 24/24 | none, by design |
| Consistent forgery, with pins | FAIL 24/26 | pin:object-root, pin:capsule-root |

- **Proves:** replay names each check that disagrees. A re-sealed forgery passes internal checks, so only recorded roots can catch it.
- **Does not prove:** that the pins are published outside this repository. They live in `packages/replay-demo/src/pins.ts`, inside this repository, and anyone who can edit the repository can edit the pins too. Phase 4 item 46 covers that gap. Replay also does not prove that the chain reads are current, or that factory provenance is verified (WAIVED).
- **Checks:** 8 of 8 PASS.

### The consumer reading

The portfolio mandate returns BLOCK for the recorded object and after each case. It reads the age of the NAV evidence against the 7-day window, not the freshness flag. The window is a demo policy, not a Noema rule. The demo labels this output `CONSUMER` and prints it in section 3, after the cases.

## 4. UX walkthrough

[DEMO.md](DEMO.md) takes a judge through the object, the root checks, replay, tampering, and the adversarial cases in about five minutes. It starts with the object, not with a decision.

## 5. Commercial value

**Who would use it**

- **A portfolio manager or an agent, before acting on an asset.** They need the object's status, its open exceptions, and the age of its evidence in one place, with the gaps shown. The demo shows this for one synthetic bond. It does not use live data.
- **An auditor, checking what was known when.** The object keeps observed and fetched times for each evidence item and a version history. It refuses to overwrite a recorded version. Case A shows the refusal.
- **A developer, composing identifiers.** The object is meant to hold identifiers and representations that other systems can reference. The sample records none, so this use is not demonstrated.

**Why they would pay and keep using it.** Not yet shown. The argument is that stale, conflicting, or missing evidence stays visible, so a reader cannot quietly act on an outdated record. No user has been interviewed, no price has been tested, and there is no revenue.

**Revenue model.** Not decided. Candidates to evaluate: paid access to object checks for portfolio and risk teams, paid audit exports for auditors, and API fees for developers. None is priced or validated.

**What it does not do**

- It does not own execution or financing. It does not trade, custody, lend, or move funds. It does not decide whether anyone should act.
- It does not claim universal truth. It records what a source said, when it was observed, and what the verifier made of it. It does not check that a custody filing or a NAV figure is correct.
- It does not prove that the live circuit is AND. The live circuit 1 computes XOR, and Phase 1 criterion 8 is FAIL. Circuit 107 is simulated only.
- It has no hosted app or public access link. The demo is a command-line tool.

## 6. Trust boundaries

| Category | Items |
| --- | --- |
| **Proves** (within the recorded inputs) | Roots are reproduced by vendored code and by an independent replay implementation. The Phase 3 capsule file replays PASS: 24/24 internal, 26/26 with pins. A naive edit fails replay on the roots and the capsule root. The capsule is sealed: its root covers every top-level field except integrity. The local eval is deterministic: replay re-runs it on the recorded input and gets the recorded output. The store refuses to overwrite a recorded version with different content. The verifier's per-check results at the as-of time. |
| **Does not prove** | Issuer truth. Custody truth. NAV correctness. Legal rights or obligations, which are not recorded. Offchain evidence correctness. That the bond exists on a chain. The authority of an attestor: AUTHORIZED_ATTESTOR is a label, not a checked credential. Live chain state: replay checks the labels of the live and simulated reads, not the chain. That a re-sealed forgery is caught without pins. That the pins are published. That the 7-day window is a Noema rule. |
| **WAIVED** | Factory provenance (Phase 4 item 39, OPEN). Labelled WAIVED, not PASS. |
| **SIMULATED** | Circuit 107, the mandate circuit. It comes from a state-overridden `eth_call` at block 77374023. `nextId()` was 106 at that block, so 107 exists only in the simulation. Not published. |
| **BLOCKED** | Publication. It needs Blocker 1 (0.11 BEM, needed to create our own processor with `createCPU`) or Blocker 2 (2 Transistors id 0, to publish on the evaluation processor). Neither is done. Also blocked: pins recorded outside the repository (item 46), `eth_getProof` at a pinned block (items 40 and 41), `src/mpt.ts` against the TAP-21 vectors (item 42), and the HASHING_SPEC amendment (item 50). |
| **Known failures** | The live circuit 1 computes XOR, not AND (Phase 1 criterion 8). The mandate's 1-bit circuit output gives BLOCK and CONDITIONAL the same value (0), so the circuit cannot tell them apart. |

## 7. Findings from building the demo

1. **Status, display, verifier, and mandate read different inputs.** The reducer reads claim states and exception types, not evidence flags. The display follows the freshness flag. The verifier and the mandate follow the evidence age. Removing only the NAV warning from version 1 gives PARTIALLY_RESOLVED, while the NAV evidence is still STALE and the verifier still FAILs. A naive flag edit changes the display (STALE_NOT_VERIFIED to OBSERVED_NOT_VERIFIED) but not the mandate decision. One source must be chosen.
2. **The vendored code does not detect conflicts.** Case B records the conflict by hand. A real system needs its own detection step.
3. **Authority is a label.** AUTHORIZED_ATTESTOR is not checked against a signature or a registry.
4. **The pins are in-repo.** The forgery check only means something if the recorded roots are held somewhere the attacker cannot edit.
5. **The replay's verification-hash line shows only the stored value.** When that check fails, the detail does not show the re-derived value (`packages/capsule-replay/replay/verify.ts`, `receipt:verification-hash`).
6. **The sample object is thin.** Identifiers, representations, parties, rights, obligations, and restrictions are all empty. It shows the shape of an Economic Object, not a complete asset record.

## 8. What Phase 6 should freeze

1. **Roots and hashing.** Keep `noema-hashing-v1`. Amend `HASHING_SPEC` upstream (item 50), then freeze the root rules and test vectors.
2. **External pins.** Publish objectRoot, capsuleRoot, and commitmentDigest outside this repository (item 46).
3. **One freshness source.** Choose age or flag, and use it in the display, the reducer, the verifier, and the mandate.
4. **Conflict rules.** Define how conflicts are detected, and whether the reducer reads them.
5. **Attestation.** Add signature and authority checks for AUTHORIZED_ATTESTOR.
6. **Mandate encoding.** Decide how BLOCK and CONDITIONAL map to circuit output.
7. **Circuit and publication.** Resolve the Darwin circuit ID, 10 or 11 (item 51), the Blocker 1 or 2 route (item 44), and the status of circuit 107.
8. **Object schema.** Define identifiers, representations, parties, rights, obligations, and restrictions, so an object is not empty by default.
9. **Replay's "not re-checked" list.** Decide which of those items become real checks.
10. **Demo baseline.** Freeze the check IDs (A.1 to A.7, B.1 to B.6, C.1 to C.8, G.1 to G.9), the exit codes in section 9, and the 51 tests.

## 9. How this was verified

Run from `packages/replay-demo/` on 2026-12-02 (Node v24.22.1, TypeScript 5.9.3).

| Check | Command | Result |
| --- | --- | --- |
| Type check | `npx tsc --noEmit` | exit 0 |
| Tests | `npx vitest run` | 6 files, 51 of 51 pass |
| Full demo | `npm run demo` | exit 0, 9 of 9 self-checks. Case A 7/7, Case B 6/6, Case C 8/8, G.5 21/21 |
| Object only | `npm run demo -- --object` | exit 0 |
| Replay | `npm run replay` | exit 0, 24/24 |
| Replay with pins | `npm run replay -- --pinned` | exit 0, 26/26 |
| Naive edit | `npm run replay -- --tamper=nav-freshness` | exit 1, 19/24 |
| Naive edit with pins | `npm run replay -- --tamper=nav-freshness --pinned` | exit 1, 19/26 |
| Eval output edit | `npm run replay -- --tamper=eval-output` | exit 1, 22/24 |
| Eval output edit with pins | `npm run replay -- --tamper=eval-output --pinned` | exit 1, 23/26 |
| Consistent forgery | `npm run replay -- --tamper=forged` | exit 0, 24/24, with a note that it passes by design |
| Consistent forgery with pins | `npm run replay -- --tamper=forged --pinned` | exit 1, 24/26 |
| Bad arguments | `npm run replay -- --bogus`, `npm run demo -- --bogus` | exit 2 for both |
| Phase 4 verifier, Phase 5 pins | `npm run receipt:verify` in `packages/gate-manifest/`, with the three `--expect` pins | exit 0, "VERIFIED against supplied pins (recorded in-repo, not yet published outside the repository — Phase 4 item 46)" |
| Phase 4 verifier, one digit changed | same, commitment last digit changed from 3 to 4 | exit 1, FAIL pin:commitment-digest |

Times: `tsc` about 5 s. Full `vitest` run about 19 s. Each `npm` command about 1.1 to 1.3 s.

The Phase 4 verifier used to call the pins "external." Phase 7 changed its wording: the pins are recorded in-repo, not yet published outside the repository (Phase 4 item 46). They are in `packages/replay-demo/src/pins.ts`.

## 10. Files

- `src/`: `base-object.ts`, `versions.ts` (the case edits), `cases.ts` (cases A, B, C), `run.ts` (orchestration and self-checks), `object-view.ts` (the object report), `consumers.ts` (the portfolio mandate reader), `capsule-tamper.ts` (in-memory edits), `pins.ts` (recorded pins), `labels.ts`, `render.ts`.
- `cli/`: `demo.ts`, `replay.ts`.
- `tests/`: six test files (51 tests) and `cli-support.ts`.
- Docs: `PHASE5.md`, `DEMO.md`, `PHASE5-EXIT.md`, `SUBMISSION-DRAFT.md`.
