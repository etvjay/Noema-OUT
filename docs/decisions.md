# Decisions for Jason — one pass before filing

Noema on TapeOut, 2026-12-07. Deadline: **7 Dec 2026 23:59 UTC (8 Dec 00:59 WAT)**.
This file is the only thing Jason has to approve to unblock the filing.
Each item shows the draft text exactly as it stands in `verification/demo/SUBMISSION.md`,
what is still missing, and a box to mark. Nothing here invents a price, a team
name, or a validated customer — where the draft says "not set", it stays "not
set" until Jason writes something in.

How to use it: for each item, mark **YES** (file the draft as written),
**NO** (do not file that draft — say what instead), or **EDIT** (write the
replacement text in the box). When every box is marked, the pack is filed
from this file — no further drafting round.

---

## 1. Price — SUBMISSION.md §4 (revenue model)

Draft as written:

> Paid object checks for portfolio and risk teams. A team pays a recurring
> fee to receive a current, time-stamped Economic Object for each asset it
> holds, with stale and conflicting evidence flagged. **Price: not set.**
> The billable unit as designed: a current, time-stamped object plus a live
> verdict (one `verify` with `evaluate:true` per asset, repeatable, with the
> re-reader keeping the record fresh). What is not set: the price, the
> billing cadence, and the first paying team.

What is missing: a price, a billing cadence, or an explicit "not set" for the
form. Judges do not require revenue (event FAQ), but the form asks for a
revenue model — "not set" is honest, a number is a claim.

- [ ] **YES** — file it with "Price: not set" as written.
- [ ] **NO** — do not claim a recurring-fee model; file the product without a revenue claim.
- [ ] **EDIT** — price / cadence: ________________________________________

---

## 2. First teams and channel — SUBMISSION.md §3 (target users)

Draft as written:

> Portfolio and risk teams that decide whether to act on an asset they hold;
> auditors who need to know what was known, and when; developers who
> reference assets by identifier. Reach: direct outreach to portfolio and
> risk leads at teams that hold custodied collateral or bond-like positions.
> No outreach has been done yet. Reach as built has three channels: (a) the workbench — five
> sealed objects at `/objects`, live Evaluate panel, compare view at
> `/verdicts`, hosted live at `http://64.177.224.185` (TLS mirror
> `https://noema.64-177-224-185.sslip.io`), deployed 7 Dec 2026 ~20:20 WAT
> and verified live; (b) the MCP server — `resolve` / `evidence` / `verify` /
> `object` over stdio, Streamable HTTP transport and REST mirror, deployed
> live at `http://64.177.224.185/mcp` the same day, with the agent API at
> `/agent` (`/ask`, `/decide`, live on Nebius DeepSeek since ~20:29 WAT);
> (c) the evaluator — the live verdict circuits. No DeWEB site, no
> public repo yet; a user reaches the product at the live link above, or by
> cloning the repo and running it locally. **Price, named first teams, and any validated
> willingness to pay remain unfilled — this draft names no team and no
> price.**

What is missing: confirmation of the channel, and any first teams Jason
wants named. Naming no team is honest; naming a team Jason has not spoken
to would be a false claim.

- [ ] **YES** — confirm the channel as written, name no teams.
- [ ] **NO** — the channel is wrong; the right channel is: ________________
- [ ] **EDIT** — first teams to contact: __________________________________

---

## 3. Existing-project status and entry category — SUBMISSION.md §9

Draft as written:

> Noema (upstream `etvjay/Noema`) was created 14 August 2026; the TapeOut
> Accelerate event opened 16 October 2026. Noema is therefore an existing
> project under the event rules, and only the new work in the event window
> is judged. The new work is the additions list below (Phases 0–13, 1–7
> December 2026): the Economic Object was re-created natively in TapeOut
> terms on X Layer rather than vendored in — five real assets sealed as
> Economic Objects with predecessor-chained Evidence Capsules, six live
> circuits on our own processor (one mechanism demo, five per-object
> verdicts), a live evaluator, an MCP server, and a scheduled re-reader.
> None of that existed before the event window. Category: **Tool**.

What is missing: one confirmation sentence from Jason. Filling this closes
criterion E5.

- [ ] **YES** — confirm: existing project, category Tool, new work as listed.
- [ ] **NO** — status/category is different: ________________________________
- [ ] **EDIT** — confirmation sentence: ____________________________________

---

## 4. Team and contact — SUBMISSION.md §10

Draft as written: `[TODO: Jason: team members, role of each, and a contact
method for the organizers.]` — nothing is written here yet.

- [ ] **YES** — file as: __________________________________________________
  (names, role of each, contact method for the organizers)
- [ ] **EDIT** — team is: ________________________________________________

---

## 5. Public repository — SUBMISSION.md §7 (licence / visibility / key)

Facts, verified:

- Upstream Noema is Apache-2.0, live at commit `649971f4` (4 Dec 2026).
  The vendored copy in `tapeout/vendor/noema` is a read-only snapshot of
  that licensed upstream.
- `etvjay/tapeout` is still **private**. Publishing the `tapeout/` code is
  a separate visibility decision.
- `packages/onchain-publish/publish/wallet.key` (67 bytes, mode 600) must stay out of every
  repository and every upload. The push checklist
  (`phase13-deweb/REPO-PUSH-CHECKLIST.md`) has the exclusion check
  (`find . -name wallet.key` must print nothing).
- The §7.4 subset is defined in `verification/demo/PHASE6.md` §7.4 (tapeout subset,
  `docs/PHASE0.md`, `packages/object-model/`–`packages/replay-demo/`, `verification/demo/`).

Decisions needed — three boxes, one per question:

- [ ] Repo URL (Jason creates the empty public repo; the GitHub App token
      cannot create repos): _______________________________________________
- [ ] **YES / NO** — the `tapeout/` code may be published in that repo.
- [ ] **YES** — `packages/onchain-publish/publish/wallet.key` stays excluded (non-negotiable;
      the checklist enforces it).

---

## 6. Video — SUBMISSION.md §8

Nothing is recorded yet. The shot list (`verification/demo/VIDEO-SHOT-LIST.md`,
2m 55s, scenes verified) and the single-session checklist
(`verification/demo/RECORD-CHECKLIST.md`) are ready. Recording is Jason-only.

- [ ] **YES** — I will record from the shot list, upload unlisted, and
      paste the link into §8. (About 30 minutes.)
- [ ] **NO** — file without a video (criterion J5 stays NOT MET).

---

## 7. DeWEB funding — the access link (criterion E3)

Facts, re-verified live by the DeWEB lane at block 77,888,104 (~16:30 WAT)
(see `phase13-deweb/PUBLISH-RUNBOOK.md`):

- Container opening fee: **0.08 OKB was reported at ~14:15 WAT but did NOT
  reproduce at ~16:30 WAT** — the `open` simulation now reverts with a
  different error (`0x7e273289` + 0) at every value tried, including a
  state-override simulation funding the wallet to 1 OKB, and the earlier
  error does not reproduce even at the earlier block. The opener's logic
  or state changed between ~77.85M and ~77.88M. **The fee must be
  re-established (runbook Step 0) before any payment is sent — do not pay
  on the 0.08 figure alone.** If Step 0 cannot confirm a fee, stop and ask
  the TapeOut team. `monthlyFee()`: 0 OKB (re-read live).
- Publishing wallet `0xD8E03769d8620af7a11f485C48FC076Fc15cbf46` holds
  **0.0046460 OKB**. Shortfall **≈ 0.0754 OKB**.
- On-chain name: `1.2.496.tape` → `tape://1.2.496.tape/`.
- The moment the funds land, the publish is one command sequence in the
  runbook (re-simulate fee → open container → upload landing → setFallback
  → bind → verify live → second-session check).

- [ ] **YES** — send ≈ **0.08 OKB** to the wallet above (the shortfall
      against the earlier fee reading; the exact fee is re-confirmed by
      runbook Step 0 before anything is paid), then the publish runs.
- [ ] **NO** — do not fund DeWEB; file with the public repo as the access
      link instead (item 5), and E3 rests on the repo.

---

## 8. Filing — the form itself

Form: https://forms.gle/EoDNbxQ65dev1wFd9 (needs Jason's Google sign-in;
its field labels could not be read from outside). The pack's sections
follow the event's stated requirements; match each section to the form's
field when pasting.

- [ ] **YES** — file before **7 Dec 2026 23:59 UTC (8 Dec 00:59 WAT)**,
      after items 1–7 are marked.

---

## Explicitly NOT decided tonight (do not let these block the filing)

- **Hosted MCP / REST API**: BUILT AND DEPLOYED 7 Dec 2026 ~20:20 WAT on the
  existing Vultr VPS (`http://64.177.224.185/mcp`, verified live; record in
  `phase13-vultr/VULTR-DEPLOY.md`). No longer deferred.
- **Agent layer**: BUILT AND DEPLOYED the same day — Nebius DeepSeek backend,
  live eval 13/13 with zero transient faults, decision models + `/decide`
  live at `/agent`, agent in live mode since ~20:29 WAT (key pasted on the
  box). The UI wiring to put Ask on the front page is still not built (see
  `phase10/AGENT-UI-WIRING.md`); that is a post-filing build. No longer
  deferred as a backend.
- **Issuer ask** (`phase8/ISSUER-ASK.md`): drafted, unsent, still cites v5
  roots. A reply cannot arrive before the deadline. Sending it is still
  worthwhile for the record, but it closes nothing before filing.
- **O9 PR #67, O16, G3/G4 v7 re-seal, E0 watch/notify**: open, and a v7
  re-seal tonight would invalidate the shot list's pinned roots hours
  before filming. Deferred.
- **O8 factory provenance**: WAIVED, not PASS. Outside our control;
  recorded honestly everywhere.

---

## What happens after this file is marked

1. The marked boxes are copied verbatim into `verification/demo/SUBMISSION.md`,
   replacing the five `[TODO: Jason]` fields.
2. If item 7 is YES and the OKB lands, the DeWEB publish runs and §7 is
   updated with the `tape://` link.
3. If item 5's repo exists, the §7.4 subset is pushed (checklist
   enforced), the O2 pin text is published with it, and §7 is updated
   with the repo URL.
4. If item 6 is YES and the video link is pasted, §8 is filled.
5. Jason files the form. Status line in `SUBMISSION.md` changes from
   "draft for Jason. Not submitted." to submitted, with the time.
