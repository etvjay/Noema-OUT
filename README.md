# Noema on TapeOut

Verifiable economic intelligence. Evidence-Bounded Economic Objects for tokenised assets: identity, representation, rights and obligations, evidence plus time, with live verdict circuits taped out on X Layer.

A token is a representation, not the asset. One Economic Object describes one economic thing across four dimensions: identity (what it is), representation (how it is represented), rights and obligations (what attaches to holding it), and evidence plus time (what is known, when, what is stale or revoked). The deliverable is the Economic Object itself, complete and checkable. A mandate, a verdict, or a decision model is one consumer of that information.

## Live

- Workbench: [http://64.177.224.185/](http://64.177.224.185/) and [https://noema.64-177-224-185.sslip.io/](https://noema.64-177-224-185.sslip.io/) — the five sealed objects, the collateral listing-gate showcase, and the verdict circuits.
- Agent API: `/agent` on the same host — `POST /agent/ask` answers with citations, proofs, and the driving numbers; `POST /agent/decide` returns a deterministic decision model verdict. Live on Nebius DeepSeek, rate limited to 60 requests per minute per IP.
- MCP and REST: `/mcp` — tools `resolve`, `evidence`, `verify`, `object`, digest `0xbff74c60…`. `verify` replays a capsule offline and, with `evaluate:true`, evaluates the live circuit on X Layer.
- Docs: `/docs/` on the same host.

The deployment is a Vultr VPS, not a container, and the agent and MCP cannot live on DeWEB because they are not static. The demo video is not recorded yet. The workbench source is not in this repository; it lives in the private workspace and is deployed from there.

## Fastest way to judge

No keys and no wallet. Clone this repo and run three commands.

```text
pnpm install
cd verification/demo && npm ci && npm run demo
# expected: exit 0, OVERALL PASS 9 of 9
cd ../../packages/replay-demo
npm ci && npm run replay -- --pinned
# expected: exit 0, OVERALL PASS 26 of 26
npm run replay -- --tamper=forged --pinned
# expected: exit 1, OVERALL FAIL 24 of 26 (pin:object-root, pin:capsule-root)
```

The demo checks the live X Layer state (chain id, factory code, processor code, circuit arity, XOR truth table) and the sealed records. The pinned replay passes 26 of 26 checks. The forged replay fails exactly the two pin checks, which is the point: a consistent forgery passes internal replay and fails against the published pins. The O2 replay below is the same check against the published roots.

This ran green on a fresh clone of this repo on 2026-12-07: demo 9 of 9, pinned replay 26 of 26, forged replay 24 of 26 with exit 1, O2 replay 24 of 24 with exit 0.

## The problem

A token tells you almost nothing about the asset it represents. The same ISIN names two different assets (US67066G1040 names NVDAX and NVDAON). One asset has twelve representations across twelve chains, each with its own supply, read at a different block. The issuer's proof of reserve does not match the verified supply: for NVDAX, Backed's proof of reserve was about 901,000 shares against 1,849,409.65 verified across the chains, a gap of about 948,000, still open. No single number, and no single chain, settles what the asset is. The object does: every claim in it carries its evidence, its as-of time, and its conflicts, and the whole object hashes to a root you can re-derive.

## How it works

Each object is sealed as an Evidence Capsule v3, a proposed Noema artifact, not an official TapeOut standard. The capsule holds the object, its evidence, its four-dimensional view, and its integrity roots. Replay re-derives the roots from the capsule bytes and checks them against the published pins. The verdict circuits are netlist DAGs taped out on X Layer: one bit per chain representation, a rights bit, a backing-obligation-recorded bit, and a no-conflicting-claims bit, ANDed at the top. A 0 names its reasons. Factory provenance is WAIVED, not PASS, everywhere in this repo; the factory is not sealed and its owner is a 3-of-5 Safe, and only the TapeOut owner can act.

The five sealed objects:

| Object | Version | Verified total | Verdict |
| --- | --- | --- | --- |
| NVDAX | 6 | 1,849,409.6469336185 across 12 chains | 0 |
| OUSG | 1 | 1,039,263.3306550971 on Ethereum; zero on Polygon and Solana | 0 |
| NVDAON | 1 | 246,862.677765379576793789 across 5 chains | 0 |
| USDY | 2 | 2,045,960,356.71 across 11 of 12 chains | 0 |
| XAUT | 1 | 842,364.940018 (Ethereum 827,417.63, BNB 14,947.310018) | 1 |

Totals are summed at different blocks, not a single as-of snapshot. Sui supply for USDY is UNKNOWN, not zero. Input B in a verdict means the backing obligation is recorded, not that it is proven 1:1.

## One full loop

The live XAUT ask, run against the deployed agent on 2026-12-07 and answered from the sealed records: XAUT totals 842,364.940018, Ethereum 827,417.63 plus BNB 14,947.310018, and the recorded backing obligation is stated as not proof. The live verdict eval at read blocks 77,903,051 to 77,903,080 returned NVDAX 0, OUSG 0, NVDAON 0, USDY 0, XAUT 1, all EVALUATED, matching the sealed verdicts. The collateral decision for XAUT is ACCEPT at 1500 basis points of haircut under `collateral-eligibility v1`; NVDAX is REJECT, with its two conflicts and the proof-of-reserve gap named.

The circuits were published on X Layer in one lane: processor `0x7d846A3eBEc0139047247aD7ed32e24E4885b74a`, index 496. Circuit 1, the AND mechanism demo, is transaction [0x1aa85134c3cfced6fce87784c74c9d04fa758ccf45239de016e982e4d1cb976c](https://www.okx.com/web3/explorer/xlayer/tx/0x1aa85134c3cfced6fce87784c74c9d04fa758ccf45239de016e982e4d1cb976c), block 77,871,310, spending exactly 0.11 BEM. The five verdict circuits followed in blocks 77,876,365 to 77,876,381. The poller re-reads the chains hourly and drafts new versions when a supply moves; the drafts (NVDAX v7, NVDAON v2, USDY v3) are unsealed and are not in this repo.

## Pinned roots (O2 external pins)

The sealed Evidence Capsule v3 for `obj:nvdax-2026` (NVDAX, version 6, PARTIALLY_RESOLVED), re-verified 2026-12-07 against the sealed capsule. This text supersedes every earlier pin text. A re-sealed forgery passes internal replay and fails against these pins; that is the check that matters.

```text
Noema on TapeOut — Evidence Capsule v3 (proposed Noema artifact, NOT an official
TapeOut standard. Factory provenance: WAIVED, not PASS.)

Object: obj:nvdax-2026 (NVDAX, Backed Assets (JE) Limited, version 6, PARTIALLY_RESOLVED)
Capsule: phase9/phase9-capsule.json, 135,110 bytes,
  sha256 0b3fe4ca5aba03e1275146495ef84e9dd5d715060cb6d1942107d62c544077ad
As-of: 2026-12-07T08:46:00.000Z
Decision: no mandate — the Economic Object itself is the deliverable (see Noema correction 2026-12-02)

objectRoot:   0xd999e8ca2bb596739626a2f06866eda8cde811233e937994afc859d48daa4ba6
evidenceRoot: 0x47163fe06af1640a76ed0e7bfb2a4eb0fc2c866a9961c6b56d6d718e2533b13d
capsuleRoot:  0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212
hashingVersion: noema-hashing-v1
```

Predecessor chain (for reference, not pins): v6 capsuleRoot `0x6fd8d855…` supersedes v5 `0x4898ebca…`, v4 `0x7ad5870a…`, v3 `0x9dea74a2…`, v2 `0x8bd61a4d…`.

Verify after cloning, from the repo root, against the sealed capsule in `verification/`:

```text
npx tsx packages/capsule-v6/cli/replay-capsule.ts verification/phase9-capsule.json 0xd999e8ca2bb596739626a2f06866eda8cde811233e937994afc859d48daa4ba6 0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212
```

Expected: exit 0, `overall=PASS checks=24`. Change one hex digit of the object-root pin and re-run: expected exit 1, `FAIL pins.objectRoot`.

## Layout

```text
packages/
  object-model/      object, mandate, capsule record, circuit evaluation
  onchain-publish/   processor, verdict circuits, fee resolution
  capsule-replay/    Evidence Capsule v3, replay engine, canonicalisation
  capsule-v6/        replay for the sealed NVDAX v6 capsule (the O2 pins)
  gate-manifest/     factory-gate manifest, capsule receipts
  replay-demo/       pins, replay CLI, economic-object demo
tapeout/             TapeOut adapter, evidence-capsules, vendored Noema
objects/             sealed NVDAX v6 object (the O2 pinned object)
docs/                submission, decisions, video plan, audit, frozen items, O2 pins
verification/
  demo/              the submission demo (runs replay-demo as its own process)
  phase9-capsule.json  sealed NVDAX v6 capsule, the O2 pinned capsule
```

## Verify it yourself

Each package needs its own install. TapeOut code uses pnpm; the packages use npm lockfiles. Start at the repo root so pnpm links the workspace packages and the two undeclared imports the demo needs (viem, imported by the vendored noema-core package, and canonicalize, imported by packages/capsule-replay; both are root devDependencies for that reason only).

```text
pnpm install
cd verification/demo && npm ci && npm run demo
# expected: exit 0, OVERALL PASS 9 of 9
cd ../../packages/replay-demo
npm ci && npm run replay -- --pinned
# expected: exit 0, OVERALL PASS 26 of 26
npm run replay -- --tamper=forged --pinned
# expected: exit 1, OVERALL FAIL 24 of 26 (pin:object-root, pin:capsule-root)
```

Test counts from a fresh clone on 2026-12-07: object-model 37, onchain-publish 12, capsule-replay 43, replay-demo 58, capsule-v6 2, demo 49, gate-manifest 40 of 50. The gate-manifest receipt and hashing suites pass here. Its manifest and gate suites do not, and that is documented, not hidden: they verify the full workspace build and read inputs that are not in this public repo (the TapeOut QA record, the private hashing spec, third-party doc copies, and the full phase dirs), and the manifest indexes the whole workspace. They run in the workspace, not in this repo.

The doc-path check covers the seven submission-facing documents: `node verification/demo/evidence/verification/check-doc-paths.mjs`, 57 cited paths, none missing. Historical records cite the workspace as it was and are not checked by that script.

## What is not shown

- No demo video yet (J5). The script and shot list are in `docs/`, the recording is not.
- No price, no named first teams, no validated willingness to pay (E4, J1). The revenue model is paid object checks for portfolio and risk teams; nothing is validated.
- Factory provenance is WAIVED (O8). The factory is not sealed; the TapeKit pins also mismatch live state (O6, undecided: adopt the live pin `0x336e9f0f…` with the provenance gap carried openly, or wait for the TapeOut team to publish a release binding it).
- The browser click-through of the served UI has never run in a real browser (G11). A production Chromium walkthrough passed, but it is not reconciled against the audit scope.
- MPT vectors are 348 of 375, not conformant (O16). The hashing spec PR is open (O9, PR #67).
- The poller drafts (NVDAX v7, NVDAON v2, USDY v3) are unsealed. USDY v3 is a partial-read artefact (fresh total about 54% below sealed, with Tempo unreadable, Noble 403, Sui unknown) and must not be sealed without reading the receipt.
- The container is not opened and DeWEB is not published (deferred to future work; the fee is confirmed at 0.08 OKB and the publish script is fixed and dry-run green, but the funding is not available). The access link for the event is the Vultr deployment, not a `tape://` URL.
- The submission form is not filed. The decision brief in `docs/decisions.md` is Jason's to mark; the five TODOs in `docs/submission.md` stay unfilled until he does.
- Simulations stay labelled as simulations. The demo's offline mode, the fixtures, and the simulated tapeout values are not live reads.

## Originality

Upstream Noema (`etvjay/Noema`) predates the event: created 14 August 2026, Apache-2.0, live at commit `649971f4`. The event opened 16 October 2026. Only the new work in the window is judged: the object model, the on-chain publish lane, the capsule and replay engine, the gate manifest, the demo, the agent layer, and the five sealed objects, all built in the window. The vendored Noema packages in `tapeout/vendor/noema` are the upstream code, published under Apache-2.0, and are read, not changed, by this build.

Tian (Muse) wrote much of the code and the documents, under Jason's direction; Jason set the design, approved every push and deploy, and verified the hosted agent himself. The commit history in this repo is filtered: the local workspace has 66 commits, all dated 2026-12-07 because the workspace was seeded that day, and 40 of them touched only work excluded from this repo, so they are not here.

## A note on history

This repo was created on 2026-12-07. It was first pushed as a history-free snapshot, then rebuilt with the filtered real history (27 commits), then rescaffolded from the phase directories into the component layout above (34 commits). The local 66-commit history contains excluded work (later phases, the landing, the deploy packs, internal notes, drafts) and is not in this repo. Nothing in the filtered history was rewritten after the rescaffold; the rescaffold commits sit on top of it.

## Licence

Apache-2.0. See `LICENSE`. Upstream Noema is Apache-2.0 (commit `649971f4`); the vendored copy in `tapeout/vendor/noema` is published under that licence.
