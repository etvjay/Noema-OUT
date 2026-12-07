# Noema on TapeOut

Verifiable economic intelligence. Evidence-Bounded Economic Objects for tokenised assets: identity, representation, rights and obligations, evidence plus time, with live verdict circuits taped out on X Layer.

Noema is verifiable economic intelligence. A token is a representation, not the asset. One Economic Object describes one economic thing across four dimensions: identity (what it is), representation (how it is represented), rights and obligations (what attaches to holding it), and evidence plus time (what is known, when, what is stale or revoked). The deliverable is the Economic Object itself, complete and checkable. A mandate, a verdict, or a decision model is one consumer of that information.

This repository is the submission pack for the TapeOut Accelerate event (X Layer, closes 7 December 2026). It holds the object model, the on-chain publish lane, the evidence-capsule and replay engine, the factory-gate manifest, the replay demo, the TapeOut adapter, the vendored Noema packages, and the evidence-capsules package. The live deployment, the agent API, and the workbench are not in this repository; the access link for the event is the deployed workbench.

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

## Run it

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

## What does not run in this repo

The gate-manifest suite (`packages/gate-manifest`, `npm test`) verifies the full workspace build. It reads inputs that are not in this public repo (the TapeOut QA record, the private hashing spec, third-party doc copies, and the full phase dirs), and its manifest indexes the whole workspace. Its manifest and gate suites do not pass here, and that is expected: they run in the workspace, not in this repo. The receipt and hashing suites in that package do pass here. The checks that run here are the demo, the replays, the O2 replay, and the other packages' suites.

## Licence

Apache-2.0. See `LICENSE`. Upstream Noema is Apache-2.0 (commit `649971f4`); the vendored copy in `tapeout/vendor/noema` is published under that licence.
