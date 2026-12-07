# Audit: Noema on TapeOut against PRODUCT_TRUTH.md

Audited 2026-12-04 against `noema-private/PRODUCT_TRUTH.md` (and its AGENTS.md authority order: Product Truth is acceptance authority).
Scope: Phases 0–6 as built, sample object `obj:phase1-custody-bond-2026`, Phase 5 demo, Phase 6 submission package.
Method: read PRODUCT_TRUTH.md, PHASE5.md, SUBMISSION.md, phase3/phase3-capsule.json, phase4/PHASE4-EXIT.md, phase6/PHASE6.md. No code re-run in this audit; test counts are as recorded.

## Verdict

**Foundation only — which is exactly what PRODUCT_TRUTH allows.** It says "The initial build proves only the foundation of this path."
The build is faithful to the product on the invariants it exercises, and honest about the rest. It is NOT a complete Economic Object, and it must not be submitted as one.

Overall: **CONDITIONAL PASS for the foundation; FAIL as a complete product record.**

## Definition / core primitive

PRODUCT_TRUTH: "verifiable economic intelligence layer for real-world assets… resolves fragmented representations, issuer information, documents, attestations, observations, restrictions, and provenance into Evidence-Bounded Economic Objects" containing "economic classification, identifiers, representations, relationships, parties, rights, obligations, restrictions, economics, claims, evidence, attestations, exceptions, provenance, verification state, and an immutable version."

What the sample object actually holds (phase3-capsule.json, PHASE5.md §2):
- Present: classification (BOND / CUSTODIED_COLLATERAL, confidence 0.95), claims (3), evidence (3), exceptions (1), verification state (PARTIALLY_RESOLVED / STALE), version 1.
- Empty: identifiers `[]`, parties `[]`, rights `[]`, obligations `[]`, representations/relationships none recorded, restrictions none recorded.
- Invalid: lineage NOT VALID — no provenance edges, no source snapshots supplied.

So the object demonstrates the *shape* of the primitive, not the primitive itself. The submission says this ("shows the shape of an Economic Object, not a complete asset record"), which is the honest statement. Any submission copy that drops that qualifier would fail this audit.

## Invariants — one by one

| # | Invariant | Verdict | Evidence |
|---|---|---|---|
| 1 | Models economic objects, not merely tokens | PARTIAL | Shape is an object, not a token record; but with identifiers, parties, rights, obligations all empty, the only economic content is 3 claims on a synthetic bond. No second asset, no representation resolution. |
| 2 | Every action-relevant conclusion traceable to evidence or explicit inference | PASS | Every claim tied to evidence with observed/fetched times; roots reproduced by two implementations; replay names each failing check. |
| 3 | AI inference cannot silently become VERIFIED | PASS | Risk rating INFERRED → shown INFERRED_NOT_VERIFIED; verifier FAILs with 2 UNRESOLVED checks on the AI claim ("inference cannot establish verified state"). |
| 4 | Similar exposure does not imply equivalence | NOT TESTED | No equivalence case at all. No second asset, no share-class/rights mismatch, no similar-exposure pair. AGENTS.md requires Case A/B/C equivalence evidence for AI work; none exists here. |
| 5 | Technical representation and economic identity remain distinct | PASS (thin) | Identity (BOND) is kept separate from representation claims; but with no identifiers and no representations recorded, the distinction is asserted, not exercised. |
| 6 | Existing identifiers and standards are composed, not needlessly replaced | NOT DEMONSTRATED | No identifiers recorded at all, so nothing is composed. Uses TAP-02, JCS, Keccak — but that is the circuit layer, not identifier composition. |
| 7 | Stale, conflicting, revoked, missing, ambiguous evidence stays visible | PARTIAL | Stale: PASS (Case A, STALE_NOT_VERIFIED, version stays). Conflicting: PASS in display, but the vendored code does NOT detect conflicts — Case B records the conflict by hand. Missing: PASS as a gap (rights shown empty, not hidden). Revoked: NOT TESTED — no revoked claim anywhere. Ambiguous: NOT TESTED. |
| 8 | Can assess financeability but does not own financing | PASS | No financing structure anywhere; financeability is not even assessed, which is the safe side of this invariant. |
| 9 | Does not own execution authority | PASS | No signing, no broadcast, no spend; mandate is labelled CONSUMER, one reader; demo is read-only plus a simulated circuit. |
| 10 | Execution recovery belongs downstream | N/A | No execution exists, so nothing to recover. Not a gap, but not demonstrated either. |
| 11 | Historical canonical versions are never silently overwritten | PASS | Store refuses to rewrite recorded version 1 (`Immutability violation`); Case A creates version 2. |
| 12 | Verification reproducible relative to explicit evidence, rule, model, policy versions | PARTIAL | Replay 24/24 internal, 26/26 with pins; hashingVersion `noema-hashing-v1` named. BUT: (a) HASHING_SPEC disagrees with the code on 4 payloads — the spec, not the code, is the unresolved side; (b) pins live in-repo (`phase5/src/pins.ts`), so a re-sealed forgery passes without genuinely external pins; (c) freshness is read from different sources by display (flag), verifier/mandate (age), reducer (neither) — one source must be chosen; (d) `eth_getProof` unavailable at the pinned block; (e) MPT verifier untested against TAP-21 vectors. |
| 13 | Does not claim universal truth | PASS | Stated everywhere: "does not prove custody truth, NAV correctness, issuer truth, legal rights"; object is PARTIALLY_RESOLVED. |

## Negative boundary

PASS. The build is not a generic RWA dashboard, indexer, oracle, tokenization platform, bridge, yield bot, lending market, compliance engine, exchange, or opaque chatbot. It is a CLI demo of one object plus a capsule. The one watch item: the revenue model ("paid object checks") must not drift the submission into selling a compliance engine — the submission currently does not, but the category is Tool, and that should stay.

## Golden path

`resolve -> evidence -> verify -> interpret -> evaluate -> commit -> watch -> re-evaluate -> notify`

- Proven (foundation): resolve (one synthetic asset), evidence (3 items, dated), verify (per-claim verifier, FAIL on stale/AI), interpret (status derivation), evaluate (mandate as CONSUMER, BLOCK), commit (capsule v3, roots, replay).
- Partial: re-evaluate (Case A refresh creates v2, but the freshness-source split above means re-evaluation is inconsistent across display/verifier/mandate).
- Not implemented: watch, notify. No watch/notify exists at all.
- PRODUCT_TRUTH requires: "All unimplemented integrations must remain explicitly marked E0." **No E0 marking was found in the phase docs.** Watch, notify, and the unimplemented identifier/rights work are described as gaps, but not marked E0. That is a documentation gap, not a code gap, and it is cheap to fix.

## Cross-cutting failures that affect the audit

1. **Live circuit is XOR, not AND (Phase 1 criterion 8, FAIL).** The `evaluate` step of the golden path cannot run on the live circuit as intended. Circuit 107 is simulated only. The submission discloses this; the audit agrees it must stay disclosed.
2. **Factory provenance WAIVED, not PASS.** Invariant 12's "reproducible verification" rests partly on chain reads the build cannot prove. Disclosed, correctly.
3. **Phase 4 manifest regression: 57/58.** `files:complete` fails — two root prompt files missing from the manifest list. Disclosed in the submission, not fixed.
4. **Mandate encoding:** BLOCK and CONDITIONAL both produce output bit 0, so the circuit cannot tell them apart. This weakens invariant 2 for the evaluate step specifically.

## What must change before submission

1. Mark watch, notify, identifier composition, rights/obligations, and revocation handling **E0** in FROZEN.md / SUBMISSION.md.
2. Fix or explicitly freeze the freshness source (age vs flag) — one source for display, reducer, verifier, mandate.
3. Add one equivalence case (similar exposure, non-equivalent) or explicitly mark invariant 4 E0 with the Case A/B/C test plan from AGENTS.md.
4. Add one revoked-claim case, or mark revocation E0.
5. Do not publish the pins as "external" — they are in-repo until published outside the repository (Phase 4 item 46).
6. Keep every "does not prove" qualifier in SUBMISSION.md §1/§6/§11. Dropping any of them would make the submission fail invariants 3, 7, 12, 13.

## What is genuinely strong

- Invariants 2, 3, 9, 11, 13 are demonstrated with tests, not just asserted — 51/51 Phase 5, replay 24/24, tamper/forgery behaviour, immutability refusal.
- The build's honesty about its own gaps (thin object, simulated circuit, WAIVED provenance, in-repo pins) is itself compliance with invariant 13 and with the AGENTS.md rule "never weaken a higher-authority contract merely to make tests green."
- The mandate correction (mandate as one CONSUMER, not the product) is consistent with PRODUCT_TRUTH: the product is the object, and the golden path's `evaluate` is one step, not the destination.
