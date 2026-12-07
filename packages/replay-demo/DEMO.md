# Judge walkthrough: five minutes

Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS). The object is SYNTHETIC. Circuit 107 is simulated only and not published. The live circuit 1 computes XOR, not AND.

Start with the object. The mandate comes after the object and the cases, as one reader.

**Setup.** Run everything from `packages/replay-demo/`. `node_modules` is already installed. If it is missing, run `npm ci` once. Each `npm` command below takes about one second.

## Step 1: read the object first (about 1 minute)

```
npm run demo -- --object
```

Expected: exit 0, and a closing line that starts with `Self-checks: PASS.`

Read in this order:

1. **Identity.** BOND, secondary CUSTODIED_COLLATERAL, confidence 0.95.
2. **Representation.** Three claims. Custody is VERIFIED. NAV is shown as STALE_NOT_VERIFIED. The AI rating is shown as INFERRED_NOT_VERIFIED.
3. **Rights and obligations.** "none recorded". That is a gap in the record. The object does not say what a holder may or must do.
4. **Evidence and time.** Each item has observed and fetched times and an age. The NAV is 60 days old, outside the 7-day window.
5. **Status.** Recorded PARTIALLY_RESOLVED, derived STALE, and "agree: NO". Both are shown.
6. **Verifier.** Overall FAIL, with one FRESHNESS FAIL on the NAV.
7. **What it does not prove.** Custody truth, NAV correctness, chain existence, and legal rights.

## Step 2: verify the roots (about 1 minute)

The object prints `objectRoot` and `evidenceRoot`. Check them three ways.

**a. Against the recorded pins.** The object section prints "Phase 1 pins: yes". The pins are in `src/pins.ts`.

**b. Without our code.** Hash the two capsule files:

```
sha256sum ../packages/object-model/phase1-capsule-final.json ../packages/capsule-replay/phase3-capsule.json
```

Expected:

```
561989fc924bfcdb83e0fd722b939dfa1c9d5398cb114322b8743e11891b77f3  ../packages/object-model/phase1-capsule-final.json
a95231a7c3e651db24091d7a2fec7aee13e7cb5527c98dcffb542b5c287a17e3  ../packages/capsule-replay/phase3-capsule.json
```

**c. Through the Phase 4 receipt verifier,** which is separate code:

```
cd ../phase4
npm run receipt:verify -- --expect-object-root=0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd --expect-capsule-root=0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9 --expect-commitment=0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3
cd ../phase5
```

Expected: exit 0, and the line `VERIFIED against supplied pins: object root, capsule root, commitment digest (recorded in-repo, not yet published outside the repository — Phase 4 item 46)`. These pins are still in this repository, so Phase 4 item 46 stays open.

## Step 3: replay the Phase 3 capsule (about 1 minute)

```
npm run replay
npm run replay -- --pinned
```

Expected: exit 0 with `OVERALL PASS (24/24 checks passed)`, then exit 0 with `OVERALL PASS (26/26 checks passed)`.

Each check line names what it compared. The section "Not re-checked by replay" lists what replay does not verify: the live and simulated reads (labels only), the verifier output (not re-run), the raw object and mandate inputs (only pins detect a replacement), and factory provenance (WAIVED).

## Step 4: tamper and watch it fail (about 1 minute)

```
npm run replay -- --tamper=nav-freshness --pinned
```

Expected: exit 1, `OVERALL FAIL (19/26 checks passed)`. The FAIL lines include `subject:object-root`, `subject:evidence-root`, `receipt:verification-roots`, `evidence:section`, `integrity:capsule-root`, `pin:object-root`, and `pin:capsule-root`.

The change happens in memory. It flips the NAV freshness flag from STALE to FRESH. Nothing on disk changes. To confirm, rerun the `sha256sum` command from step 2b. It still shows `a95231a7...`.

Then:

```
npm run replay -- --tamper=eval-output
```

Expected: exit 1, `OVERALL FAIL (22/24 checks passed)`, with FAIL lines `execution:local-output` and `integrity:capsule-root`.

## Step 5: the forgery that passes internal checks (about 30 seconds)

```
npm run replay -- --tamper=forged
npm run replay -- --tamper=forged --pinned
```

Expected:

- First run: exit 0, `OVERALL PASS (24/24 checks passed)`, and a note that a re-sealed forgery passes internal checks by design.
- Second run: exit 1, `OVERALL FAIL (24/26 checks passed)`, with FAIL lines `pin:object-root` and `pin:capsule-root`.

What this means: internal checks cannot catch a forgery that is re-sealed. Only the recorded roots can. Those roots count as evidence only when they are held outside this repository (Phase 4 item 46).

## Step 6: the full adversarial demo (about 1 minute)

```
npm run demo
```

Expected: exit 0, and `OVERALL PASS (9/9 self-checks PASS)`.

- Section 1 is the object, as in step 1.
- Section 2 has the three cases. Each prints what it proves and what it does not. Case A: 7 of 7. Case B: 6 of 6. Case C: 8 of 8.
- Section 3 is the `CONSUMER` reading. It comes after the cases and before the self-checks. The portfolio mandate returns BLOCK for the recorded object and after each case. It is one reader. The object does not depend on it.

## Step 7 (optional): tests (about 25 seconds)

```
npx tsc --noEmit
npx vitest run
```

Expected: `tsc` exit 0, and vitest with 51 of 51 tests passing in 6 files.

## Exit codes at a glance

| Command | Exit | Final line |
| --- | --- | --- |
| `npm run demo -- --object` | 0 | Self-checks: PASS |
| `npm run demo` | 0 | OVERALL PASS (9/9 self-checks PASS) |
| `npm run replay` | 0 | OVERALL PASS (24/24 checks passed) |
| `npm run replay -- --pinned` | 0 | OVERALL PASS (26/26 checks passed) |
| `npm run replay -- --tamper=nav-freshness` | 1 | OVERALL FAIL (19/24 checks passed) |
| `npm run replay -- --tamper=nav-freshness --pinned` | 1 | OVERALL FAIL (19/26 checks passed) |
| `npm run replay -- --tamper=eval-output` | 1 | OVERALL FAIL (22/24 checks passed) |
| `npm run replay -- --tamper=forged` | 0 | OVERALL PASS (24/24 checks passed), with the by-design note |
| `npm run replay -- --tamper=forged --pinned` | 1 | OVERALL FAIL (24/26 checks passed) |
| Phase 4 verifier with the three pins | 0 | VERIFIED against supplied pins (recorded in-repo) |
| Phase 4 verifier, commitment changed by one digit | 1 | FAIL pin:commitment-digest |
| Unknown argument | 2 | usage text |

## What a judge should not conclude

- **That the bond is custodied.** The record says VERIFIED, based on one filing. The object does not check that filing.
- **That NAV 1250.75 is correct.** The object says its evidence is 60 days old.
- **That the live circuit enforces AND.** It computes XOR.
- **That the mandate is the product.** It is one labelled reader.
- **That the pins are external.** They are not, yet.
