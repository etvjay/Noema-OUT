# Demo video script: Noema on TapeOut

Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).

**Limit: three minutes or less** (event rule). At a steady pace the narration below runs about two minutes and fifty seconds. Read it aloud once before you record. If it runs long, cut scene 5 first.

## The one line the video must land

Noema is the Economic Object: a checkable record of an asset with four parts (identity, representation, rights and obligations, evidence and time). It is built for portfolio and risk teams. It uses TapeOut on X Layer for one live, read-only check. The mandate is one labelled reader of the object. It is not the product.

## Before you record

1. Run `npm ci` once in `packages/replay-demo/` and in `phase9/` (and in `phase10/` if you run the MCP verify). Scenes 4 and 5 run from `phase9/` and `packages/replay-demo/`; Scenes 3 and 6 run from the workbench in a browser. Scene 6 needs network access.
2. Run each command once, off camera. Scene 6 needs network access.
3. Check that the five live verdicts show on the day (`/verdicts` compare view: NVDAX 0, OUSG 0, NVDAON 0, USDY 0, XAUT 1). The zeros are the verdicts, not failures. If an RPC does not answer, the panel shows unavailable rather than a stale verdict — say so on camera, do not edit the output. Then state that status in `docs/submission.md` section 11.
4. Set the terminal to 16 point or larger, dark theme, 1920 by 1080. Clear the screen before each scene.
5. Keep wallet files and anything under `packages/onchain-publish/publish/` off screen.
6. Upload as unlisted. Paste the link into `docs/submission.md` section 8.

## Timeline

| Time | Scene | On screen | Narration |
| --- | --- | --- | --- |
| 0:00 to 0:15 | 1. Title | Title card: "Noema on TapeOut", subtitle "The Economic Object" | Scene 1 |
| 0:15 to 0:35 | 2. Problem | Title card with the problem line | Scene 2 |
| 0:35 to 1:10 | 3. The object | Workbench in a browser: `/objects/obj:nvdax-2026` 4D panel, then `/capsules/0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212` capsule page, verified on open. | Scene 3 |
| 1:10 to 1:35 | 4. Checkable | `tsx cli/replay-capsule.ts` in `phase9/`, then the tamper case in `phase9/` | Scene 4 |
| 1:35 to 2:00 | 5. Cases | `npm run demo` in `packages/replay-demo/`. Stop at section 2: Case A 7 of 7, Case B 6 of 6, Case C 8 of 8. | Scene 5 |
| 2:00 to 2:25 | 6. TapeOut on X Layer | Workbench in a browser: `/verdicts` compare view, then the NVDAX object page Evaluate panel — the live verdict circuit (circuitId 2) evaluated on X Layer. | Scene 6 |
| 2:25 to 2:45 | 7. Users and revenue | Slide: target users, revenue model, first channel, "not tested" | Scene 7 |
| 2:45 to 2:55 | 8. What is not done | Slide: open items and the repository link | Scene 8 |

## Narration

**Scene 1 (0:00 to 0:15).** This is Noema on TapeOut. Noema keeps a checkable record of an asset. We call that record the Economic Object.

**Scene 2 (0:15 to 0:35).** Asset records often hide stale or conflicting evidence, or drop it when a newer record arrives. A reader can then act on an outdated view without knowing it. Noema keeps the evidence, its times, and the open issues in view.

**Scene 3 (0:35 to 1:10).** This is a real asset: NVDAX, the Backed NVIDIA xStock, verified live across 12 chains. Its identity: a tokenized equity, a tracker certificate, ISIN CH1436219195. One superseded ISIN stays on the record as conflicting, not deleted. Its representation: twelve chains, each read live — X Layer, Ethereum, and ten more — 1,849,409 NVDAX in total, each read pinned to its block. Rights and obligations: redemption by T+5, one-to-one backing under three custodians, dividends reinvested, no voting rights. Evidence and time: 38 claims, 27 evidence rows, and seven open exceptions. The proof-of-reserves figure conflicts with the chain reads by about 947,000, and the object shows that instead of hiding it. The capsule page verifies on open: 22 of 22 checks, roots matching the seal.

**Scene 3 — SUPERSEDED (do not record).** The narration below showed the synthetic sample bond (`obj:phase1-custody-bond-2026`). It is kept here only so the change is visible. ~~This is the sample object for one bond. The data is synthetic. Its identity: a bond, held as secondary custodied collateral. Its representation: three claims. Custody is verified. The NAV is observed, but stale. The risk rating is an inference, not verified. Rights and obligations: none recorded. The record shows that as a gap. Evidence and time: the NAV is 60 days old, outside our 7-day window. The recorded status and the derived status both appear. They disagree, and the object shows both.~~

**Scene 4 (1:10 to 1:35).** Anyone can check the roots. Replay passes 22 of 22 checks unpinned and 24 of 24 against the recorded pins for the v6 capsule. A forgery, re-sealed with new roots, passes all internal checks and fails against the pins. The pins still sit in this repository, so they are not yet external.

**Scene 5 (1:35 to 2:00).** Three adversarial cases run on copies of the object. Case A: stale evidence stays visible, and a recorded version cannot be rewritten. Case B: conflicting evidence shows both sides, and the object picks no winner. Case C: a tampered capsule fails replay. Each case also says what it does not prove.

**Scene 6 (2:00 to 2:25).** The demo ends with a live, read-only check on X Layer. The compare view shows all five verdict circuits evaluated live: NVDAX circuit 2, OUSG circuit 3, NVDAON circuit 4, USDY circuit 5, XAUT circuit 6. Four return 0 and one returns 1. The zeros are the verdicts — unresolved conflicting claims and unread chains — not circuit failures: every circuit returns 1 on all-ones inputs. The NVDAX object page shows the full input breakdown and why the verdict is 0. Nothing is signed, nothing is sent, and no fee is paid. The check shows what the public endpoint returned at the blocks it reports. It does not show that the contracts are correct. Do not run the old `verification/demo/` live demo on camera: it checks the evaluation processor's XOR circuit 1 over the public endpoints. Those endpoints were down at 13:10 WAT on 2026-12-07 and answering again by 15:00 WAT — check them on the day; if they do not answer, the Alchemy X Layer host is the fallback for the workbench evaluator (TAPEOUT_RPC_URL).

**Scene 7 (2:25 to 2:45).** Who pays? Portfolio and risk teams that decide whether to act on an asset they hold. The model is a recurring fee for current, time-stamped checks on each asset. We have not set a price, and we have not tested demand. The first step is outreach to portfolio and risk leads.

**Scene 8 (2:45 to 2:55).** Not done yet. Six circuits are live on our own Noema processor (circuitId 1 is the AND demo; circuits 2 to 6 are the per-object verdict circuits), and the workbench evaluates them live. Still open: the USDY capsule page fails to open (the sealed object uses identifier schemes outside the vendored kernel; the seal itself replays PASS). Nothing is on DeWEB yet, and the pins are still in this repository, not external. The proof-of-reserves gap of about 947,000 NVDAX is still unexplained, and the attestation signature is still UNVERIFIED. Factory provenance is WAIVED, not PASS. The mandate in this demo is one reader of the object. The repository link is in the submission.

## Do not say

- That the mandate is the product.
- That the bond is custodied, or that the NAV is correct.
- That the chain confirms the contracts are correct or safe.
- That the evaluation processor's circuit 1 enforces AND. It computes XOR; the AND circuit is circuitId 1 on the Noema processor.
- That factory provenance is verified. It is WAIVED.
- That any user pays, or that there is revenue, a customer, or a hosted app.
- That the pins are external. They are not yet.

## Commands for the recording

```
# in packages/replay-demo/
npm run demo -- --object
npm run replay -- --pinned
npm run replay -- --tamper=forged --pinned
npm run demo

# in phase9/
npx tsx cli/replay-capsule.ts
npx tsx cli/demo.ts

# workbench (in tapeout/, then serve the production build)
pnpm --filter @tapeout/web run build
pnpm --filter @tapeout/web run start
# open in the browser: /objects, /objects/obj%3Anvdax-2026, /verdicts,
# /capsules/0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212, /documents
# serve with TAPEOUT_RPC_URL set to a working X Layer endpoint (the Alchemy
# host answers; the public rpc.xlayer.tech endpoint did not answer from this
# machine on 2026-12-07) so the Evaluate panel shows live verdicts.
```

Each `packages/replay-demo/` command takes a few seconds, including tsx startup. The forged replay exits with code 1 by design, so show it as a failure. The `phase9/` replay takes under a second; the demo about 200 ms.
