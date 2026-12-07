# Video shot list — Noema on TapeOut (2m 55 s)

Companion to `VIDEO-SCRIPT.md` (the narration). This list is the camera plan:
scene, on-screen action, exact URL or command, narration pointer, seconds.
Verified end to end on the current build, 2026-12-07 ~15:05 WAT, from a fresh
production build. Re-verified 2026-12-07 ~16:30 WAT against HEAD `c745a94`
for the two changes below only (USDY v2 capsule now served; `/showcase`
added): every other scene re-checked from the files and unchanged. Do not record video from this file; record it yourself.

## Setup (before you record)

Build and serve the workbench as a static export. Do it exactly this way:

```
# in tapeout/
npx -y pnpm@11.19.0 --filter @tapeout/web run build   # or: ./apps/web/node_modules/.bin/next build --webpack
cd tapeout/apps/web/out
npx -y serve@14.2.1 -l 3101
# open http://localhost:3101 in the browser
```

Two things that do NOT work, verified:

- `next start` refuses to run: the DeWEB lane's `output: "export"` in
  `tapeout/apps/web/next.config.ts` makes the workbench a static export.
  Do not remove that flag for the shoot; serve `out/` instead.
- A bare `python3 -m http.server` does NOT resolve clean URLs: it serves a
  454-byte directory listing for `/objects/obj%3Anvdax-2026` instead of the
  page. `serve` resolves them (verified: every page below returns 200 with
  its full HTML). The DeWEB publish will serve the same `out/` with its own
  routing; the shoot uses `serve` locally.

Record at 1920 by 1080, terminal 16 pt or larger, dark theme, clear screen
before each terminal scene. Keep wallet files and `packages/onchain-publish/publish/` off screen.

## Network note — read this on the day

- The public X Layer endpoints were DOWN at 13:10 WAT on 2026-12-07 (both
  `rpc.xlayer.tech` and `xlayerrpc.okx.com` timed out) and ANSWERING again
  by 15:00 WAT (block `0x4a465bc`). Check them on the day before Scene 6.
- Fallback if they do not answer: the Alchemy X Layer host
  (`xlayer-mainnet.g.alchemy.com`) answers, and that is the path the
  workbench evaluator uses when `TAPEOUT_RPC_URL` is set to it. Do not paste
  a key anywhere; use the connector's stored credential.
- Do NOT run the old `verification/demo/` live demo on camera: it checks the evaluation
  processor's XOR circuit 1, not a Noema verdict circuit.

## Verified live state (2026-12-07 ~15:05 WAT)

MCP `verify` with `evaluate: true`, all five objects, via the public
endpoint (no key used). All five returned `EVALUATED`, `circuitKind:
"verdict-circuit"`, processor `0x7d846A3eBEc0139047247aD7ed32e24E4885b74a`:

| Object | Circuit | Tapeout block | Verdict |
| --- | --- | --- | --- |
| NVDAX | 2 | 77876365 | 0 |
| OUSG | 3 | 77876369 | 0 |
| NVDAON | 4 | 77876372 | 0 |
| USDY | 5 | 77876376 | 0 |
| XAUT | 6 | 77876381 | 1 |

The zeros are the verdicts, not failures. XAUT is the only 1: every sealed
check holds for it. The `/verdicts` page shows the same five digits after the
browser evaluates them (a few seconds on a working endpoint).

## Pages, as served (all 200, via `serve` on port 3101)

| URL | Size | Time |
| --- | --- | --- |
| `/` | 14,780 B | 0.003 s |
| `/objects` | 87,295 B | 0.004 s |
| `/objects/obj%3Anvdax-2026` | 223,120 B | 0.004 s |
| `/verdicts` | 13,484 B | 0.003 s |
| `/capsules/0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212` | 115,587 B | 0.004 s |
| `/documents` | 22,196 B | 0.003 s |
| `/documents/nvdax-final-terms-esma` (PDF) | 1,040,804 B | 0.09 s |

The Final Terms PDF served from the workbench hashes to sha256
`c929488fdba02102b16fa99cd6457b8b3a779f4726efe53bc08d9dc66301e3e5`, exactly
the ledger value in `phase8/evidence/documents/document-receipts.json`.
The `/documents` page shows that hash, the Keccak-256, and the byte count
for all eight served documents.

## Scenes

### Scene 1 — Title (0:00–0:15, 15 s)

- On screen: title card. Use the landing hero (the `noema-landing` space:
  eyebrow "NOEMA. VERIFIABLE ECONOMIC INTELLIGENCE.", tagline "Know what an
  asset is. Prove it.") or a plain card with the same words.
- Narration: script Scene 1.
- No clicks. No terminal.

### Scene 2 — Problem (0:15–0:35, 20 s)

- On screen: title card with the problem line (same card style as Scene 1).
- Narration: script Scene 2.
- No clicks. No terminal.

### Scene 3 — The object (0:35–1:10, 35 s)

- On screen, in order (all in the browser, base `http://localhost:3101`):
  1. `/objects` — five objects listed (NVDAX, OUSG, NVDAON, USDY, XAUT).
     Click NVDAX.
  2. `/objects/obj%3Anvdax-2026` — the 4D view. Scroll through identity
     (ISIN `CH1436219195`, superseded ISIN shown as CONFLICTING),
     representation (12 chains, 1,849,409 NVDAX), rights and obligations
     (redemption T+5), evidence and time (38 claims, 27 evidence, 7 open
     exceptions, PoR gap ~947,000 shown, not hidden).
  3. In the evidence section, click the "Document" link on the
     `ev:final-terms-nvdax` row. It opens `/documents/nvdax-final-terms-esma`
     — the Final Terms PDF, served from the workbench.
  4. Back to `/documents` (nav link): the eight-document table with sha256,
     Keccak-256, and byte counts. Point at the Final Terms row.
  5. `/capsules/0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212`
     — the capsule page verifies on open: PASS, roots matching the seal.
- Narration: script Scene 3. Do not read the superseded Scene 3.
- The USDY v2 capsule page MAY be opened on camera (re-sealed 2026-12-07,
  commit `58336b1`): `/capsules/0x20144297bfecf11c5565bad2a12f71c12614295d3399f76c7e6bb9075fcce7f1`
  verifies PASS on open (22/22). The workbench serves the v2 bundle from
  `tapeout/apps/web/src/data/usdy-capsule.json` (integrity capsuleRoot
  `0x20144297…`, predecessor the v1 root `0xd23f1f3c…`); the NVDAX capsule
  above is still the main capsule shot — USDY v2 is an optional second.
  Do NOT open the USDY **v1** capsule page
  (`/capsules/0xd23f1f3c8656aeb5ae70db8122ce58d3c168db4559b46f388d1fb4dec4c08a81`):
  it still FAILs honestly at schema.parse (superseded; kept so the
  supersession stays checkable). The v1 seal itself replays PASS.

### Scene 4 — Checkable (1:10–1:35, 25 s)

- On screen, terminal in `phase9/`:
  1. `npx tsx cli/replay-capsule.ts` — replay PASS 22/22 unpinned
     (~1.5 s including startup).
  2. `npx tsx cli/demo.ts` — replay 24/24 PASS pinned (~121 ms).
  3. The tamper case: a forgery re-sealed with new roots passes internal
     checks and FAILs against the pins (exit 1 by design — show the failure).
- Narration: script Scene 4 ("The pins still sit in this repository, so
  they are not yet external" — do not say they are external).
- Run each command once off camera first so the timings hold.

### Scene 5 — Cases (1:35–2:00, 25 s)

- On screen, terminal in `packages/replay-demo/`:
  1. `npm run demo` — stop at section 2: Case A 7 of 7, Case B 6 of 6,
     Case C 8 of 8. (Full run: OVERALL PASS 9/9; each command takes a few
     seconds including tsx startup.)
- Narration: script Scene 5. Each case also says what it does not prove.
- Do not run the full `npm run demo` past section 2 on camera; it is
  longer than the scene allows.

### Scene 6 — TapeOut on X Layer (2:00–2:25, 25 s)

- On screen, in the browser:
  1. `/verdicts` — the compare view. Wait until the five "Verdict (live)"
     digits appear (a few seconds on a working endpoint; the page evaluates
     in the browser over `https://rpc.xlayer.tech`). Expected: NVDAX 0,
     OUSG 0, NVDAON 0, USDY 0, XAUT 1. The table already shows the input
     breakdown (A/B/C), the tapeout blocks, and the freshness line — point
     at NVDAX row: circuitId 2, tapeout block 77876365, "conflicts:
     CONFLICTING claims still open".
  2. Click through to the NVDAX object page and open the Evaluate panel:
     it shows the full input breakdown and why the verdict is 0.
  3. Optional beat, same 25 s (swap for step 2 if short on time, do not
     extend the scene): `/showcase` — the listing-gate walkthrough. It
     opens on XAUT first (verdict 1, ACCEPT), then switch to NVDAX
     (verdict 0, REFUSE, with the named reasons: the two CONFLICTING
     claims and the PoR gap ~947,000). Live eval in the browser; if the
     endpoint does not answer, the page falls back to the last-verified
     verdict — say so on camera, do not edit the output.
- Narration: script Scene 6. Say the zeros are the verdicts, not circuit
  failures (every circuit returns 1 on all-ones inputs). Say nothing is
  signed, nothing is sent, no fee is paid.
- If a digit stays on "evaluating in your browser…" after ~10 s, the
  endpoint is not answering: say so on camera, do not edit the output, and
  do not cut to a stale screenshot. Fall back to the Alchemy host
  (see Network note) and re-shoot the scene.

### Scene 7 — Users and revenue (2:25–2:45, 20 s)

- On screen: slide — target users (portfolio and risk teams), revenue model
  (recurring fee for current, time-stamped checks), first channel
  (outreach to portfolio and risk leads), "not tested".
- Narration: script Scene 7. Do not claim any user pays, or that there is
  revenue, a customer, or a hosted app.

### Scene 8 — What is not done (2:45–2:55, 10 s)

- On screen: slide — open items (nothing on DeWEB yet,
  pins still in-repo, PoR gap ~947,000 unexplained, attestation signature
  UNVERIFIED, factory provenance WAIVED not PASS) and the repository link.
  The USDY capsule page is NOT on this list any more: the v2 re-seal
  (`58336b1`) made it PASS, and the v1 page is kept only as the superseded
  record.
- Narration: script Scene 8. Six circuits are live (circuitId 1 is the AND
  demo; circuits 2–6 are the verdict circuits).

## Do not show on camera

- The USDY **v1** capsule page (honest FAIL; superseded by v2 — the v2 page
  at `/capsules/0x20144297…` PASSes and may be shown, Scene 3).
- The old `verification/demo/` live demo (checks the evaluation processor's XOR
  circuit 1; not a Noema verdict).
- The demo/synthetic object (`obj:demo-custody-bond`) — Scene 3 is the real
  NVDAX object.
- Anything under `packages/onchain-publish/publish/` (wallet files).
- A `next start` session — it does not run under `output: "export"`.

## After recording

1. Upload as unlisted. Paste the link into `SUBMISSION.md` section 8.
2. State the live-verdict status as recorded in `SUBMISSION.md` section 11
   (the five digits and the endpoint used).
3. Total runtime must stay at or under 3 minutes (script runs ~2 m 55 s).
   If it runs long, cut Scene 5 first.
