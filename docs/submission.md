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

## 1A. Phase 8: the real object — NVDAX (`obj:nvdax-2026`, v6)

Phases 0–7 proved the machinery on a synthetic bond. Phase 8 (7 December 2026) applied the same machinery to a real asset: NVDAX, the Backed NVIDIA xStock, ISIN `CH1436219195`, issuer Backed Assets (JE) Limited. This is the object the demo video shows.

| Part | Real content (v6, sealed 2026-12-07 ~08:46 UTC) |
| --- | --- |
| Identity | TOKENIZED_EQUITY / TRACKER_CERTIFICATE. 7 identifiers, including ISIN `CH1436219195` (SOURCED from the issuer API) and contract `0xc845b2894dbddd03858fd2d643b4ef725fe0849d`. One superseded ISIN (`CH1300682775`) is kept as a CONFLICTING identifier, not deleted. |
| Representation | 12 chains, all 12 verified live by direct onchain reads: X Layer, Ethereum, Arbitrum, Optimism, BNB, Ink, HyperEVM, Monad, Mantle, Solana, Tron, TON. Verified total 1,849,409.65 NVDAX (sums reads at different blocks, not a single as-of). Each chain's contract name ("NVIDIA xStock"), symbol ("NVDAx"), decimals and code were read, not copied from an aggregator. |
| Rights and obligations | 3 rights, 1 obligation, 1 restriction, all from first-party issuer terms with verbatim quotes and hashed documents: redemption (Investor Put Option, cash by T+5, Base Prospectus §3.15.3), 1:1 backing (segregated per-product sub-accounts; custodians Alpaca Securities LLC, InCore Bank, Maerki Baumann & Co. AG; independent Security Agent able to take control and liquidate on issuer default), dividend reinvestment (no cash dividend, no voting rights, no title), eligibility (110+ countries; US, Canada, UK, Australia excluded), issuer call (whole product). Issuance is demonstrated, not just described: the first onchain mint is evidenced on Ethereum, tx `0x50ce227da99be5572b6367b9ba1edca2f286217707caa39fc2d3c06e9be717b8`, block 23217122, 10,000 NVDAX. Final Terms (ESMA, 8 May 2026, 162 pp.) add the USD 5,000 minimum, USD 500,000,000 total volume, fee caps (Investor Fees up to 0.5%, min USD 100; Management Fee up to 0.25% p.a.), and securities lending Allowed. |
| Evidence and time | 38 claims, 27 evidence rows, every claim tied to at least one evidence row. Staleness is computed at view time (FRESH ≤24h, STALE ≤7 days, EXPIRED after). A live re-read at seal time re-read X Layer and Ethereum and matched the recorded raw supplies exactly. |
| Status | PARTIALLY_RESOLVED. Verifier FAIL 47 of 49 PASS; the 2 FAILs are exactly the two recorded CONFLICTING claims, failing closed as designed. |
| Roots (v6) | objectRoot `0xd999e8ca2bb596739626a2f06866eda8cde811233e937994afc859d48daa4ba6`, evidenceRoot `0x47163fe06af1640a76ed0e7bfb2a4eb0fc2c866a9961c6b56d6d718e2533b13d`, capsuleRoot `0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212` (Evidence Capsule v3, predecessor v5 `0x4898ebca…`). |

**What the PoR figure is, honestly.** The proof-of-reserves figure is issuer-reported, not chain-verified: attestor The Network Firm, published via Chainlink PoR. The API response carries no signature, so the attestation signature is UNVERIFIED and the object records it that way (open exception `exc:attestation-unverified`; no `Attestation` object is fabricated). The PoR figure itself conflicts with the chain reads: PoR reports 901,554 shares held and 901,384.57 in circulation, against a verified per-chain total of 1,849,409.65 NVDAX — a gap of ~948,000, recorded as open exception `exc:por-circulating-mismatch`. X Layer plus Solana alone (980,011.07) already exceed the PoR circulating figure. No explanation is asserted; a draft ask to the issuer and the attestor is written (`phase8/ISSUER-ASK.md`) and awaits sending.

**What this section does not prove:** that the PoR figure is correct; that the attestor is authorized; that any chain's supply is current at the moment a reader checks it (each read is pinned to its block); that the object is complete (7 open exceptions remain, §11).

## 2. The problem

Asset records often hide stale or conflicting evidence, or drop it when a newer record arrives. A reader can then act on an outdated view without knowing it. Noema keeps the evidence, its times, and the open issues visible.

## 3. Target users and how to reach them

- **Portfolio and risk teams** that decide whether to act on an asset they hold.
- **Auditors** who need to know what was known, and when.
- **Developers** who reference assets by identifier. The sample has no identifiers yet, so this use is not shown.

How we reach them: direct outreach to portfolio and risk leads at teams that hold custodied collateral or bond-like positions. No outreach has been done yet. `[TODO: Jason: confirm this channel and name the first teams to contact, if you have any.]`

**[DRAFT — for Jason to approve; not a claim of validation.]** Reach, as built on 7 Dec 2026, has three channels in addition to direct outreach: (a) the workbench — five sealed objects browsable at `/objects`, each with a live Evaluate panel and a compare view at `/verdicts`; (b) the MCP server — `resolve` / `evidence` / `verify` / `object` over Streamable HTTP at `http://64.177.224.185/mcp`, with a REST mirror and JSON Schemas served at `/mcp/schema`, deployed 7 Dec 2026 and verified live (deploy record in `phase13-vultr/VULTR-DEPLOY.md`; stdio transport still works locally); (c) the evaluator — the live verdict circuits are the check a portfolio team, an agent, or a protocol calls before acting. The hosted access link itself is live at `http://64.177.224.185` (TLS mirror `https://noema.64-177-224-185.sslip.io`), verified 7 Dec 2026 ~20:20 WAT: MCP health ok, four tools listed, XAUT verify EVALUATED verdict 1, workbench/docs all 200, landing 301 to /, agent `/ask` and `/decide` answering (the agent went live ~20:29 WAT after the Nebius key was pasted on the box; health reports mode live, key present). What is still missing is the DeWEB site and the public repo. Price, named first teams, and any validated willingness to pay remain `[TODO: Jason]` — this draft names no team and no price.

## 4. Revenue model

One model: **paid object checks for portfolio and risk teams.** A team pays a recurring fee to receive a current, time-stamped Economic Object for each asset it holds, with stale and conflicting evidence flagged. Price: not set.

**[DRAFT — for Jason to approve; not a claim of validation.]** The channel for that model, as built, is the evaluator + MCP: a team (or its agent, or a protocol) calls `verify` with `evaluate:true` and gets a replay PASS plus a live verdict from that asset's own onchain circuit — one check per asset, repeatable, with the re-reader keeping the underlying record fresh on a schedule. That is the billable unit as designed: a current, time-stamped object plus a live verdict. What is not set: the price, the billing cadence, and the first paying team — all remain `[TODO: Jason]`.

Not claimed: willingness to pay, demand, customers, retention, or revenue. None of these has been tested.

## 5. Why users would pay and keep using it

Hypothesis, not yet tested: a reader who acts on an asset needs to see stale or conflicting evidence first, and the cost of acting on an outdated record is high. Each check would show what has gone stale, what conflicts, and what is still open. No user has been interviewed. No price has been tested.

**[DRAFT — for Jason to approve; not a claim of validation.]** Why a user would *keep* using it, as built: the record does not go stale silently. The re-reader re-checks every chain and document on a schedule and writes a dated receipt per run (NVDAX: 11 of 12 chains matched on the latest run, Solana changed by a small redemption, PoR gap recomputed at 947,102.60), and the evaluator's freshness line shows when each object was last re-read. A one-off check is a snapshot; a subscription is a record that stays true. That is still a hypothesis — no user has been interviewed and no retention has been measured.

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
| Noema processor (own, created 7 Dec 2026) | `0x7d846A3eBEc0139047247aD7ed32e24E4885b74a` | created by `createCPU("Noema","NOEMA",…)`, factory cpuCount 497 | LIVE |
| Noema Transistors (own, per-processor) | `0xBE8fa0Be40d50f8Bfb805A127B379999AD5b0eC7` | `mint(0, 2)` for circuit 1, then `mint(0, 94)` for the five verdict circuits | 96 minted in total; all burned by their tapeouts — **0 held now** (2 for circuit 1, 94 for circuits 2–6) |
| Noema circuit 1 (AND, 2 NAND gates) | circuit ID 1 on the Noema processor | `tapeout` tx `0x1aa85134c3cfced6fce87784c74c9d04fa758ccf45239de016e982e4d1cb976c`, block 77871310 | LIVE, eval verified: 0x00→0x00, 0x01→0x00, 0x02→0x00, 0x03→0x01 (AND, not XOR) |
| Noema verdict circuit 2 — NVDAX (28 gates) | circuit ID 2 on the Noema processor | `tapeout` tx `0xec592a9b5c1cf9e880ff57feeafa760ebd93febc3141d85789304a284a66395c`, block 77876365 | LIVE, eval on sealed inputs `0xff3f` → `0x00`, verdict **0** — fails exactly on the 2 CONFLICTING claims; eval on all-ones → `0x01` |
| Noema verdict circuit 3 — OUSG (12 gates) | circuit ID 3 on the Noema processor | `tapeout` tx `0x47c8ed8fb4ac15cebaee937a91384854af39a5d27b16019f64f26b2a95526116`, block 77876369 | LIVE, eval on sealed inputs `0x37` → `0x00`, verdict **0** — XRPL UNKNOWN + 1 CONFLICTING claim; eval on all-ones → `0x01` |
| Noema verdict circuit 4 — NVDAON (14 gates) | circuit ID 4 on the Noema processor | `tapeout` tx `0xd1c5e2f0c9bf4328c212f1c7c65cdb4e4d1ac6929ff6a604b9de110ed4de58d6`, block 77876372 | LIVE, eval on sealed inputs `0x7f` → `0x00`, verdict **0** — fails exactly on 1 CONFLICTING claim; eval on all-ones → `0x01` |
| Noema verdict circuit 5 — USDY (32 gates) | circuit ID 5 on the Noema processor | `tapeout` tx `0xacfc1e9814fd8a157b3637a60f801eee472a3b349649b1b3d189b4d83d15af88`, block 77876376 | LIVE, eval on sealed inputs `0xffee00` → `0x00`, verdict **0** — Sui + rUSDY UNKNOWN + 1 CONFLICTING claim; eval on all-ones → `0x01` |
| Noema verdict circuit 6 — XAUT (8 gates) | circuit ID 6 on the Noema processor | `tapeout` tx `0x20913839847366a0d02ee10e73c7e8576b3e40b015781e73e9d5a9d0a3e93c4a`, block 77876381 | LIVE, eval on sealed inputs `0x1f` → `0x01`, verdict **1** — the only passing object; eval on all-ones → `0x01` |
| Noema publishing wallet | `0xD8E03769d8620af7a11f485C48FC076Fc15cbf46` | funded by Jason with 0.13797730 BEM on 7 Dec 2026; paid 0.11 BEM for the first publish (0.1 deploy + 0.01 mint) and 0.01 BEM + 0.00653 OKB for the five verdict circuits; 0.01820642 BEM and 0.0046460 OKB remain | Publish sent; dry runs only before that |

**What the on-chain part proves.** The endpoint returned the recorded values at the blocks it reports. That is a read-only check of what the public endpoint says today.

**What it does not prove.** That the contracts are correct or safe. That the factory is verified: factory provenance stays WAIVED, not PASS. That the Economic Object depends on the chain: it does not. The evaluation processor's circuit 1 computes XOR, not AND — that is a different processor's circuit, not ours. Our circuit 1, on our own Noema processor, computes AND live (truth table above). Circuit 1 is a 2-input AND proving the verdict mechanism. The five verdict circuits (IDs 2–6, table above) evaluate the objects themselves: each takes the object's own checks — all chain representations verified, rights plus backing obligation recorded, zero unresolved CONFLICTING claims — and returns one verdict bit, verified live. The MCP `verify` evaluate step and the workbench Evaluate panel now route each object to its own live circuit. The 0 verdicts are the verdicts, not failures of the circuits: every one of the five returns 1 on all-ones inputs.

**Publication is done.** Circuit 1 is published on the Noema processor (tx `0x1aa85134…`, block 77871310, 7 Dec 2026), paid with 0.11 BEM Jason sent that day. The first `tapeout` attempt reverted on a signature error in our own script (`tapeout(bytes,uint256,uint256)`; TAP-02 §6 is `tapeout(bytes,uint32,uint32)`); it was fixed and retried, and the retry succeeded. Receipt: `packages/onchain-publish/publish/publish-b1-receipt.json`.

**Verdict circuits published.** On 7 Dec 2026, after Jason sent OKB to the publishing wallet, five verdict circuits were published on the same Noema processor, one per sealed object, each a netlist DAG of three ANDed subgraphs (all chain representations verified; rights plus backing obligation recorded; zero unresolved CONFLICTING claims): NVDAX circuit 2 (28 gates, tx `0xec592a9b…`, block 77876365, verdict 0), OUSG circuit 3 (12 gates, tx `0x47c8ed8f…`, block 77876369, verdict 0), NVDAON circuit 4 (14 gates, tx `0xd1c5e2f0…`, block 77876372, verdict 0), USDY circuit 5 (32 gates, tx `0xacfc1e98…`, block 77876376, verdict 0), XAUT circuit 6 (8 gates, tx `0x20913839…`, block 77876381, verdict 1). 94 Transistors minted and burned in full (28 + 12 + 14 + 32 + 8). Spend for this publish: 0.01 BEM + 0.00653 OKB; wallet now holds 0.01820642 BEM and 0.0046460 OKB. Every circuit was verified live after tapeout: sealed-input eval matches the expected verdict, and all-ones eval returns 1 for all five. Receipt: `packages/onchain-publish/publish/publish-verdict-circuits-receipt.json`; netlists: `phase13-circuits/outputs/circuits.json`.

**TapeOut ecosystem tools.** DeWEB, FabX, TapeCode, and TapeSend are not used. TapeKit is not used: a TapeKit configuration pin did not match the live state, so no TapeKit call is made. No container has been run.

## 7. Access link and repository

Access: live at `http://64.177.224.185` (TLS mirror `https://noema.64-177-224-185.sslip.io`), deployed 7 Dec 2026 on the existing Vultr VPS and verified live the same day: workbench at `/` (five sealed objects, live Evaluate panels, compare at `/verdicts`), docs at `/docs/`, landing redirects to `/`, MCP + REST mirror at `/mcp` (four tools: `resolve`, `evidence`, `verify`, `object`), agent API at `/agent` (`/ask`, `/decide`, `/verdicts-summary`, `/seeded-questions`, `/health`). The agent is live (Nebius DeepSeek backend, mode live, key present since ~20:29 WAT 7 Dec 2026). There is no DeWEB site yet. Deploy record: `phase13-vultr/VULTR-DEPLOY.md`.

Repository: `https://github.com/etvjay/Noema-OUT`. The three pre-publish questions are settled: the licence is Apache-2.0 (matching upstream Noema), the `tapeout/` code is published, and `packages/onchain-publish/publish/wallet.key` is excluded (gitignored, never committed). Judges need a working checkout, so the repository includes the folders the demo imports.

How to run it: see `README.md`, section "Run it".

## 8. Demo video

`[TODO: Jason: video link after you record it from VIDEO-SCRIPT.md. Three minutes or less.]`

## 9. Existing project or new work

`[TODO: Jason: confirm this status and the entry category. The public upstream repository etvjay/Noema was created on 14 August 2026, before the event opened on 16 October 2026. That makes Noema an existing project under the event rules. Confirm this, and confirm that the new work below is substantial.]`

**[DRAFT — for Jason to approve; the TODO field above stays unfilled until he confirms.]** Existing-project status, as the evidence stands: Noema (upstream `etvjay/Noema`) was created 14 August 2026; the TapeOut Accelerate event opened 16 October 2026. Noema is therefore an existing project under the event rules, and only the new work in the event window is judged. The new work is the additions list below (Phases 0–13, 1–7 December 2026): the Economic Object was re-created natively in TapeOut terms on X Layer rather than vendored in — five real assets sealed as Economic Objects with predecessor-chained Evidence Capsules, six live circuits on our own processor (one mechanism demo, five per-object verdicts), a live evaluator, an MCP server, and a scheduled re-reader. None of that existed before the event window: the pre-existing components listed below are the vendored kernel, the v2 capsule, the adapter, and the workbench shell, all read-only inputs to the new work. Category: Tool (see the one-line description and §12).

These components existed before Phase 1 began. This build reads them and does not change them (`docs/foundation.md`, section 3):

- The Economic Object reducer, schemas, and mandate logic in the upstream Noema packages, vendored from https://github.com/etvjay/Noema at commit `d8a2cc388f1d4b82d1bb71328aa366d8628c3913` (snapshot dated 16 November 2026).
- Evidence Capsule v2 and its replay (`tapeout/packages/evidence-capsules/`).
- The read-only TapeOut adapter (`tapeout/adapters/tapeout/`) and the workbench app (`tapeout/apps/web/`).

New work in this build. Files for each phase are dated 1 to 7 December 2026 (Phase 0 on 1 December; Phases 8–13 on 7 December):

- **Phase 0.** The pinned record and entry criteria (`docs/foundation.md`).
- **Phase 1.** The sample object, its evidence, and a capsule with recomputed roots. The live circuit was read, and it computes XOR.
- **Phase 2.** A local AND circuit (two NAND gates). A dry run of publication on the processor. Two publication routes, both blocked at the time. A search over all 16 legitimate input and output encodings. None makes the XOR circuit match the mandate table on all four rows; the best matches three. Unblocked 7 Dec 2026 when Jason sent 0.13797730 BEM: the B1 route ran live — own Noema processor `0x7d846A3e…`, own Transistors `0xBE8fa0Be…`, circuit 1 published (tx `0x1aa85134…`, block 77871310), live eval AND. See §6.
- **Phase 3.** Evidence Capsule v3 and a replay tool. Tamper tests: naive edit, consistent forgery, and eval-output edit.
- **Phase 4.** A deployment manifest of 199 files, factory checks, a commitment record, and a receipt verifier. Rebuilt in Phase 7: `manifest:verify` 331 checks PASS, 0 FAIL.
- **Phase 5.** The Economic Object demo: the object view, three adversarial cases, the replay command, the consumer reading, 58 tests (51 in Phase 5, plus 7 freshness tests in Phase 7), and a judge walkthrough.
- **Phase 6.** A live read-only X Layer check with its own offline tests and live suite, the demo path that runs it, and this submission package.
- **Phase 7.** Freshness source fixed to evidence age; equivalence cases D (A/B/C) and revoked case E; E0 markings; pins wording corrected; Phase 4 manifest fixed. 19 tests.
- **Phase 8.** The same machinery applied to a real asset: NVDAX (`obj:nvdax-2026`, v6), 12 chains verified live by direct onchain reads, issuer documents (Base Prospectus, Final Terms via ESMA) hashed and cited, 3 rights + 1:1 backing obligation + eligibility restriction from first-party terms, first onchain mint evidenced (Ethereum tx `0x50ce227d…`, block 23217122), capsule v3 re-sealed (capsuleRoot `0x6fd8d855…`). 38 claims, 27 evidence, 7 open exceptions. See §1A. Phase 8 closes the Phase 6 gap "object is thin" — the thin sample object is no longer the only record.
- **Phase 9.** Evidence Capsule v3 re-sealed through v6 with a predecessor chain (v3 `0x9dea74a2…` → v4 `0x7ad5870a…` → v5 `0x4898ebca…` → v6 `0x6fd8d855…`); staleness computed at view time (FRESH ≤24h, STALE ≤7d, EXPIRED after); representations in the capsule carry supply/block/decimals/codeBytes/observedAt; every claim carries `observedAt`; replay 22 of 22 unpinned, 24 of 24 pinned; a v3 reader verifies the served capsule on open in the workbench. Tests 44 of 44.
- **Phase 10.** MCP server (`resolve` / `evidence` / `verify` / `object`, stdio, pinned tool definitions) plus a usage path (`npm run usage`, ~50 ms, replay PASS 23 of 23); the store serves the sealed v6 object; `verify` with `evaluate:true` routes each object to its live verdict circuit. Tests 66 of 66 (19 new HTTP tests, incl. a LIVE_RPC=1 test that re-verified 0/0/0/0/1 from X Layer).
- **Phase 8b — OUSG.** A second real object: Ondo Short-Term US Government Bond Fund (`obj:ousg-2026`, v1, sealed 7 Dec 2026), 22 claims, 11 evidence, 4 representations (3 ACTIVE — Ethereum 1,039,263.33 OUSG at block 26,577,914; Polygon and Solana verified zero — 1 UNKNOWN, XRPL not read), capsule v1 `0x0b593bb8…`, replay PASS 24 of 24. First mint evidenced (Ethereum tx `0x4002137e…`, block 16,480,574, 2023-01-26). Key finding: fund-of-funds backing (dated portfolio 4 Dec 2026, $318,143,490 — SWEEP 47.88%, BUIDL 32.22%), not direct Treasuries; the product page's own FAQ contradicts its dated table, sealed as a CONFLICTING claim.
- **Phase 8c — NVDAON.** A third real object: Ondo NVIDIA token (`obj:nvdaon-2026`, v1, sealed 7 Dec 2026), 27 claims, 14 evidence, 5 representations (5 ACTIVE — Ethereum, BNB, HyperEVM, Robinhood Chain, Solana), verified total 246,862.68 NVDAON, capsule v1 `0x33433483…`. Issuer corrected during the build: Ondo Global Markets (BVI) Limited, a structured note — not Backed (the correction is sealed as a resolved exception).
- **Phase 8d — USDY.** A fourth real object: Ondo US Dollar Yield (`obj:usdy-2026`, v1, sealed 7 Dec 2026), 44 claims, 20 evidence, 14 representations, verified total 2,045,960,356.71 USDY over 11 of 12 chains (Sui unrecorded after 8 endpoints tried), capsule v1 `0xd23f1f3c…`. Two conflicts sealed: a third-party deep dive states the rebasing mechanics backwards versus Ondo's own docs, and Ondo's own 156.90% collateralization ratio does not reproduce from its own figures (122.5%).
- **Phase 8e — XAUT.** A fifth real object: Tether Gold (`obj:xaut-2026`, v1, sealed 7 Dec 2026), 18 claims, 11 evidence, 2 representations (2 ACTIVE — Ethereum, BNB), verified total 842,364.94 XAUT, capsule v1 `0xc9716e05…`, verifier PASS 21 of 21. Strongest cross-check: live Ethereum totalSupply 827,417.63 exactly equals the BDO 30 Sep 2026 attested figure, to the base unit. Tron is UNVERIFIED, not a representation.
- **Phase 11.** Audit of Phases 8–10: CONDITIONAL PASS as a real Economic Object record, FAIL as a complete product record — the gaps it named (G1–G11, I-2/I-5, G2 PoR) are the open items tracked in `REQUIREMENTS.md`.
- **Phase 12.** Gap closure: the 4D view rendered on the workbench object page (not a summary + link), capsule verified on open, rights/obligations rendered with citations, per-chain supply/block/decimals surfaced, staleness computed, second-session verification (fresh checkout, v6 + five objects, PASS — see `phase10/e2e-gap-check.md`), and the four audit lanes (judging criteria, closure, end-to-end, product review) in `phase12/`.
- **Phase 13.** End-to-end TapeOut immersion (7 Dec 2026): five per-object verdict circuits as netlist DAGs published live on the Noema processor (circuit IDs 2–6, tx hashes and blocks in §6; 94 Transistors minted and burned; 0.01 BEM + 0.00653 OKB spent); the evaluator upgraded to v2 (per-object live verdicts, full input breakdown, failing-input reasons, freshness from the re-reader, compare view at `/verdicts`); the re-reader container (re-reads NVDAX's 12 chains + 3 documents on a schedule — latest run 11 of 12 MATCHED, Solana changed by a small redemption, PoR gap recomputed at 947,102.60); DeWEB publish prep (landing ready to publish, workbench needs a static-export refactor, docs not yet built); hosted MCP + REST mirror (Streamable HTTP transport, four tools served, JSON Schemas served at /schema — deployed 7 Dec 2026 at `http://64.177.224.185/mcp` and verified live the same day, with the workbench, docs, landing, and agent API on the same box; deploy record in `phase13-vultr/VULTR-DEPLOY.md`). Tests: verdict circuits 14 of 14; workbench 383 of 384 (one known slow-adapter timeout flake, passes alone).

## 10. Team and contact

`[TODO: Jason: team members, role of each, and a contact method for the organizers.]`

## 11. Honest status

- **Verified, offline:** roots reproduced by two implementations; capsule v6 replay 22 of 22 unpinned and 24 of 24 pinned; the naive edit and the eval-output edit both fail replay; a re-sealed forgery passes internal checks and fails against the pins.
- **Verified, live (Phase 8, NVDAX v6):** 12 of 12 chains read live (X Layer, Ethereum, Arbitrum, Optimism, BNB, Ink, HyperEVM, Monad, Mantle, Solana, Tron, TON); first mint evidenced on Ethereum (tx `0x50ce227d…`, block 23217122); live re-read at seal time matched X Layer and Ethereum raw supplies exactly. Verifier FAIL 47 of 49 PASS, the 2 FAILs exactly the two CONFLICTING claims. Tests: phase 8 39 of 39; phase 9 44 of 44, replay 22 of 22 unpinned, 24 of 24 pinned; phase 10 45 of 45, usage replay PASS 23 of 23. Verdict circuits 14 of 14; workbench 383 of 384 (one known slow-adapter timeout flake, passes alone).
- **Open exceptions (Phase 8, v6 — 7 open of 13 recorded):** ISIN conflict (`CH1436219195` SOURCED vs superseded `CH1300682775` kept CONFLICTING, not deleted); Solana `uiAmount` conflict (now explained as the Token-2022 ScaledUiAmount multiplier — the explanation is recorded in the gap check, the claim stays CONFLICTING in v6 until it is folded into a new seal); PoR circulating-supply mismatch (~948,000 gap vs the verified 12-chain total; attestation signature UNVERIFIED); custody/Account Control/Security agreements not publicly retrievable (issuer ask drafted, unsent); PoR definition of lent shares unstated; no live lookalike demonstrated (criterion 1b); single-operator reads remain for Tron, Ink, HyperEVM.
- **Verified, live:** six of six read-only checks on X Layer, in the latest run (receipt `verification/demo/receipts/xlayer-readonly-latest.json`).
- **Tests:** phase 7 19 of 19; phase 5 58 of 58 (51 in Phase 5, plus 7 freshness tests in Phase 7); phase 6 49 of 49 offline, plus 1 live; phase 3 43 of 43; phase 1 37 of 37; phase 2 12 of 12. Phase 4 58 of 58, fixed in Phase 7 (the manifest was rebuilt; `manifest:verify` 331 checks PASS, 0 FAIL).
- **Live circuit (7 Dec 2026):** own Noema processor `0x7d846A3eBEc0139047247aD7ed32e24E4885b74a`, circuit 1 (AND, 2 NAND gates), tapeout tx `0x1aa85134c3cfced6fce87784c74c9d04fa758ccf45239de016e982e4d1cb976c` block 77871310, live eval 0x00→0x00, 0x01→0x00, 0x02→0x00, 0x03→0x01. Receipt `packages/onchain-publish/publish/publish-b1-receipt.json`. Circuit 1 proves the verdict mechanism; the five verdict circuits below evaluate the objects themselves.
- **Live verdict circuits (7 Dec 2026):** on the same Noema processor — NVDAX circuit 2 (28 gates, tx `0xec592a9b5c1cf9e880ff57feeafa760ebd93febc3141d85789304a284a66395c`, block 77876365, sealed eval 0, verdict 0 — 2 CONFLICTING claims), OUSG circuit 3 (12 gates, tx `0x47c8ed8fb4ac15cebaee937a91384854af39a5d27b16019f64f26b2a95526116`, block 77876369, verdict 0 — XRPL UNKNOWN + 1 conflict), NVDAON circuit 4 (14 gates, tx `0xd1c5e2f0c9bf4328c212f1c7c65cdb4e4d1ac6929ff6a604b9de110ed4de58d6`, block 77876372, verdict 0 — 1 conflict), USDY circuit 5 (32 gates, tx `0xacfc1e9814fd8a157b3637a60f801eee472a3b349649b1b3d189b4d83d15af88`, block 77876376, verdict 0 — Sui + rUSDY UNKNOWN + 1 conflict), XAUT circuit 6 (8 gates, tx `0x20913839847366a0d02ee10e73c7e8576b3e40b015781e73e9d5a9d0a3e93c4a`, block 77876381, verdict 1 — the only passing object). All five verified live after tapeout (`circuitInfo` arity/gates and sealed-input eval match the receipt; all-ones eval returns 1 for every circuit). Spend 0.01 BEM + 0.00653 OKB; 94 Transistors minted and burned; wallet now holds 0.01820642 BEM and 0.0046460 OKB. The 0s are the verdicts, not circuit failures. The MCP `verify` evaluate step and the workbench Evaluate panel route each object to its own live circuit. Receipt `packages/onchain-publish/publish/publish-verdict-circuits-receipt.json`; netlists `phase13-circuits/outputs/circuits.json`.
- **Simulated:** circuit 107, through a state-overridden `eth_call` at block 77374023. Not published (superseded by live circuit 1 on the Noema processor).
- **Not yet done:** pins are recorded in-repo only (`packages/replay-demo/src/pins.ts`); they are not yet published outside the repository (Phase 4 item 46). Nothing on DeWEB. No container run. Factory provenance is WAIVED, not PASS.
- **Known failure (evaluation processor, not ours):** the live circuit 1 on the evaluation processor `0x839bdd6f…` computes XOR, not AND (Phase 1 criterion 8 is FAIL). Our circuit 1 on our own processor computes AND, verified live.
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
