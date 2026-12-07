# Recording checklist — Noema on TapeOut (one session, ≤ 3 min)

Shot list: `docs/video-shot-list.md`. Script: `docs/video-script.md`. Record it yourself;
nothing here records anything. Total target 2 m 55 s. If it runs long, **cut
Scene 5 first**.

## Setup — do before pressing record

- [ ] Screen 1920×1080, dark theme, terminal 16 pt or larger.
- [ ] Clear the screen before each terminal scene (`clear`).
- [ ] Wallet files and anything under `packages/onchain-publish/publish/` off screen, and no
      terminal tab showing a key, a `.env`, or a credential.
- [ ] Read the script aloud once. Timer visible; stopwatch running during the take.

## Serve the workbench (exact commands)

```bash
cd ~/workspace/noema-tapeout/tapeout
npx -y pnpm@11.19.0 --filter @tapeout/web run build   # rebuild from HEAD; out/ is untracked, do not trust a stale build
cd apps/web/out
npx -y serve@14.2.1 -l 3101
# open http://localhost:3101
```

- [ ] Build completed, `serve` running on port 3101, `http://localhost:3101` loads.
- [ ] `next start` does NOT work (`output: "export"` in `next.config.ts`) — do not
      try it on camera; serve `out/` as above.

## Network check — before Scene 6

- [ ] Public X Layer endpoint answers (check `https://rpc.xlayer.tech`; it was down
      13:10 WAT and answering again by 15:00 WAT on 2026-12-07). If it does not
      answer, set `TAPEOUT_RPC_URL` to the Alchemy X Layer host
      (`xlayer-mainnet.g.alchemy.com`) via the connector's stored credential —
      never paste a key anywhere — rebuild/restart serve, and re-check.
- [ ] `/verdicts` shows all five live digits: NVDAX 0, OUSG 0, NVDAON 0, USDY 0,
      XAUT 1. If a digit stays on "evaluating in your browser…" after ~10 s, say
      so on camera, do not edit the output, do not cut to a stale screenshot.

## Scenes — tick each as recorded (base `http://localhost:3101`)

- [ ] **Scene 1 (0:00–0:15)** — Title card: eyebrow "NOEMA. VERIFIABLE ECONOMIC
      INTELLIGENCE.", tagline "Know what an asset is. Prove it." No clicks.
- [ ] **Scene 2 (0:15–0:35)** — Problem line, same card style. No clicks.
- [ ] **Scene 3 (0:35–1:10)** — `/objects` → click NVDAX →
      `/objects/obj%3Anvdax-2026` (ISIN `CH1436219195`, superseded ISIN
      CONFLICTING, 12 chains, 1,849,409 NVDAX, redemption T+5, 38 claims /
      27 evidence / 7 open exceptions, PoR gap ~947,000) → click "Document" on
      `ev:final-terms-nvdax` → `/documents/nvdax-final-terms-esma` (PDF) →
      back to `/documents` (8 documents, hashes shown) →
      `/capsules/0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212`
      (PASS on open). Optional second capsule:
      `/capsules/0x20144297bfecf11c5565bad2a12f71c12614295d3399f76c7e6bb9075fcce7f1`
      (USDY **v2**, PASS 22/22). Do NOT open the USDY **v1** page
      (`/capsules/0xd23f1f3c8656aeb5ae70db8122ce58d3c168db4559b46f388d1fb4dec4c08a81` —
      honest FAIL at schema.parse, superseded).
- [ ] **Scene 4 (1:10–1:35)** — terminal in `phase9/`:
      `npx tsx cli/replay-capsule.ts` (PASS 22/22 unpinned), then
      `npx tsx cli/demo.ts` (24/24 PASS pinned). Tamper beat — no CLI for it in
      `phase9/` (only `packages/replay-demo/tests/tamper.test.ts`); run it from `packages/replay-demo/` instead:
      `npm run replay -- --tamper=forged --pinned` (exit 1 by design: passes
      internal checks, FAILs against the pins). Say the pins still sit in this
      repository, not external.
- [ ] **Scene 5 (1:35–2:00)** — terminal in `packages/replay-demo/`: `npm run demo`, stop at
      section 2: Case A 7/7, Case B 6/6, Case C 8/8. Do not run past section 2
      on camera. **First scene to cut if long.**
- [ ] **Scene 6 (2:00–2:25)** — `/verdicts`: wait for the five live digits
      (0, 0, 0, 0, 1); point at NVDAX row (circuitId 2, block 77876365,
      "conflicts: CONFLICTING claims still open") → NVDAX object page, Evaluate
      panel. Say the zeros are verdicts, not failures; nothing signed, nothing
      sent, no fee. Optional beat instead of the Evaluate click-through:
      `/showcase` — XAUT first (verdict 1, ACCEPT), then NVDAX (verdict 0,
      REFUSE, reasons named).
- [ ] **Scene 7 (2:25–2:45)** — Slide: portfolio and risk teams, recurring fee
      for current time-stamped checks, outreach to portfolio/risk leads, "not
      tested". Do not claim any user pays, or revenue, a customer, a hosted app.
- [ ] **Scene 8 (2:45–2:55)** — Slide: open items (nothing on DeWEB yet, pins
      still in-repo, PoR gap ~947,000 unexplained, attestation signature
      UNVERIFIED, factory provenance WAIVED not PASS) + repository link. Six
      circuits live (circuitId 1 AND demo; 2–6 verdict circuits). USDY capsule
      is NOT an open item any more (v2 PASSes).

## Do not show

- [ ] USDY v1 capsule page, old `verification/demo/` live demo (XOR circuit 1, not a
      verdict), `obj:demo-custody-bond`, anything under `packages/onchain-publish/publish/`,
      a `next start` session.

## After recording

- [ ] Runtime ≤ 3:00 (target 2:55). If over, cut Scene 5 first, re-check total.
- [ ] Upload as **unlisted**.
- [ ] Paste the link into `docs/submission.md` section 8.
- [ ] State the live-verdict status as recorded in `docs/submission.md` section 11:
      the five digits (NVDAX 0, OUSG 0, NVDAON 0, USDY 0, XAUT 1) and the
      endpoint actually used (public `rpc.xlayer.tech` or the Alchemy host).
- [ ] Do NOT commit anything from this session; recording is Jason-only.

## Re-verify on the day (not proven from files alone)

- The served pages return 200 with full HTML from the fresh build (the
  15:05 WAT serve check predates HEAD `c745a94`; `out/` is untracked, so the
  rebuild in Setup is the verification).
- The five live verdict digits on `/verdicts` and `/showcase` (need a live
  X Layer endpoint; last live check in `phase12/WHATS-LEFT.md` ~16:13 WAT:
  0/0/0/0/1 at block 77,887,372).
- The browser click-through (G11) has never been run — first live run is this
  shoot; if a page misbehaves, say so on camera rather than editing it out.
