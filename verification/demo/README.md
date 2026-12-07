# Noema on TapeOut

Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).

This is a draft submission package for TapeOut Accelerate. It is not submitted. Publication to X Layer is blocked. All sample data is synthetic.

## What it is

Noema keeps a checkable, time-stamped record of an asset. The record is the Economic Object. It has four parts:

- **Identity:** what the asset is.
- **Representation:** claims about the asset, each tied to its evidence.
- **Rights and obligations:** what attaches to holding the asset.
- **Evidence and time:** what is known, when it was observed, how old it is, and what is still open.

A mandate (ALLOW, BLOCK, or CONDITIONAL) is one reader of the object. It is labelled `CONSUMER`. This build has one, a portfolio mandate. The object does not depend on it.

The target users are portfolio and risk teams that decide whether to act on an asset they hold. The revenue model is not tested. See `verification/demo/SUBMISSION.md`.

## What is verified, simulated, and blocked

- **Verified offline.** The sample object's roots are reproduced by two independent implementations and match the recorded pins. Replay of the Phase 3 capsule passes 24 of 24 internal checks and 26 of 26 with the pins. A naive edit fails. A forgery re-sealed with new roots passes the internal checks and fails the pins.
- **Verified live, read-only.** Six checks on X Layer (chain 196): chain ID, factory code, factory implementation slot, processor code, circuit 1 arity, and circuit 1 truth table. All six pass in the latest run. This shows what the public endpoint returned at the blocks it reports. It does not show that the contracts are correct or safe.
- **Simulated.** Circuit 107 is simulated with a state-overridden `eth_call`. It is not published.
- **Blocked.** Publication needs 0.11 BEM, or 2 Transistors (id 0), in the publishing wallet. Neither is done. Nothing has been spent.
- **Known failure.** The live circuit 1 computes XOR, not AND. The object does not use circuit 1.
- **Waived.** Factory provenance. A waiver is not a check.
- **Open.** One Phase 4 manifest check fails. See `verification/demo/FROZEN.md`, item O17.

## How to run the demo

Requirements: Node.js 24 and npm 10 (tested with Node 24.22.1 and npm 10.9.4). The live check needs network access to `rpc.xlayer.tech`. The offline demo needs none.

Run the demo from a full checkout of this repository. The demo runs code in `packages/replay-demo/`, which imports `packages/object-model/` and `packages/capsule-replay/` and uses the packages in `tapeout/`. A copy that holds only `verification/demo/` will not run.

```
cd phase5 && npm ci && npm run demo -- --object
cd ../phase6 && npm ci && npm run demo
```

The second command runs the offline demo, then the live read-only check. It should end with:

```
OVERALL PASS (9/9 self-checks PASS)
...
overall: PASS
Demo path: PASS (exit 0)
```

Other commands:

- `cd phase6 && npm run demo:offline`: the offline demo only, with no network.
- `cd phase5 && npm run replay -- --pinned`: the genuine capsule. Expect `OVERALL PASS (26/26 checks passed)`.
- `cd phase5 && npm run replay -- --tamper=forged --pinned`: a re-sealed forgery. Expect `OVERALL FAIL (24/26 checks passed)`. The command exits 1 by design.
- `cd phase6 && npm test`: the offline tests. `npm run test:live` runs the live read test and needs network access.

Demo exit codes: 0 for PASS (a live DIFFERS result is reported), 1 for an offline failure or a live FAIL, 2 when the live check cannot run (the offline part still ran), and 3 for bad arguments. Each live run rewrites `verification/demo/receipts/xlayer-readonly-latest.json`.

## Tests

Every suite passes except one Phase 4 test. It fails because its manifest does not list two prompt files that are on disk. Counts are in `verification/demo/FROZEN.md`, section 3.

## Read next

- `verification/demo/SUBMISSION.md`: the submission text (draft).
- `verification/demo/VIDEO-SCRIPT.md`: the demo video script.
- `verification/demo/FROZEN.md`: frozen values and open items.
- `packages/replay-demo/PHASE5.md`: the Economic Object demo and its findings.

Licensing is not decided. See `verification/demo/SUBMISSION.md`, section 13.
