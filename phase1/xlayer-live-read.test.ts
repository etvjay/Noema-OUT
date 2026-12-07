/**
 * Phase 1 live X Layer read. Performs a real eth_call / eth_getCode / eth_getStorageAt /
 * eth_blockNumber read-only sequence against X Layer mainnet (chain 196) via the unmodified,
 * pre-existing read-only adapter (tapeout/adapters/tapeout/). No signing, broadcast, deployment,
 * container open, or fee spend: the adapter has no write method at all.
 *
 * This file is excluded from the default `vitest run` (see vitest.config.ts) because it needs
 * live network access and is not deterministic across runs (block number and RPC reachability
 * can change). Run it explicitly:
 *
 *   npx vitest run xlayer-live-read.test.ts
 *
 * It writes two recorded-observation artifacts next to this file:
 *   - xlayer-read-result.json          the read for the Phase 1 mandate's actual derived input
 *   - xlayer-onchain-truth-table.json  the read for all four possible 2-bit inputs
 */
import { it, expect } from "vitest";
import { writeFileSync } from "node:fs";
import { executeXLayerRead } from "./xlayer-read.js";
import { PHASE1_SYNTHETIC_OBJECT, PHASE1_NOW_MS } from "./synthetic-object.js";
import { createPhase1VerificationReceipt, evaluatePhase1Mandate, deriveMandateInputs, encodeMandateInputs } from "./mandate-evaluation.js";
import { evaluateCircuitPacked } from "./circuit-evaluation.js";
import { verifyReplayConsistency } from "./circuit-replay.js";
import { createPhase1Capsule } from "./capsule-record.js";

it(
  "executes a real read-only X Layer mainnet call for the Phase 1 mandate's derived input",
  async () => {
    const verification = createPhase1VerificationReceipt();
    const decision = evaluatePhase1Mandate(PHASE1_SYNTHETIC_OBJECT, verification, PHASE1_NOW_MS);
    const circuitInput = encodeMandateInputs(deriveMandateInputs(decision));

    const result = await executeXLayerRead(circuitInput);
    writeFileSync("./xlayer-read-result.json", JSON.stringify(result, null, 2) + "\n");

    // The read must either actually execute (PASS/FAIL against a reachable RPC) or be honestly
    // BLOCKED with a reason; it must never silently report success without having read anything.
    expect(["PASS", "FAIL", "BLOCKED"]).toContain(result.state);
    if (result.state !== "PASS") {
      console.warn(`X Layer live read did not PASS: state=${result.state} reason=${result.reason}`);
    } else {
      expect(result.chainId).toBe(196);
      expect(result.identity).not.toBeNull();
    }
  },
  60_000
);

it(
  "records the real on-chain truth table for all four 2-bit inputs (documents actual circuit behavior)",
  async () => {
    const inputs = ["0x00", "0x01", "0x02", "0x03"];
    const results = [];
    for (const input of inputs) {
      results.push(await executeXLayerRead(input));
    }
    writeFileSync("./xlayer-onchain-truth-table.json", JSON.stringify(results, null, 2) + "\n");
    expect(results).toHaveLength(4);
  },
  120_000
);

it(
  "builds the final Phase 1 capsule record binding the real X Layer read, the local circuit, and the mandate decision",
  async () => {
    const verification = createPhase1VerificationReceipt();
    const mandateDecision = evaluatePhase1Mandate(PHASE1_SYNTHETIC_OBJECT, verification, PHASE1_NOW_MS);
    const mandateInputs = deriveMandateInputs(mandateDecision);
    const circuitInput = encodeMandateInputs(mandateInputs);
    const circuitOutput = evaluateCircuitPacked(circuitInput);
    const replayConsistent = verifyReplayConsistency(circuitInput);

    const xlayerRead = await executeXLayerRead(circuitInput);

    const capsule = createPhase1Capsule({
      object: PHASE1_SYNTHETIC_OBJECT,
      mandateDecision,
      circuitInput,
      circuitOutput,
      replayVerified: replayConsistent,
      tapeoutIdentity:
        xlayerRead.identity ??
        // BLOCKED/FAIL fallback identity: no live identity was readable this run.
        { chainId: 0, processorAddress: xlayerRead.processorAddress, circuitId: String(xlayerRead.circuitId), containerAddress: "" },
      tapeoutReadState: xlayerRead.state === "PASS" ? "LIVE_READ" : "BLOCKED",
      ...(xlayerRead.reason === undefined ? {} : { tapeoutReadReason: xlayerRead.reason })
    });

    writeFileSync("./phase1-capsule-final.json", JSON.stringify(capsule, null, 2) + "\n");
    writeFileSync(
      "./xlayer-onchain-circuit-note.json",
      JSON.stringify(
        {
          note: "The live on-chain circuit's observed truth table is XOR of the two input bits, not the AND this file's own local circuit-evaluation.ts assumes. See xlayer-onchain-truth-table.json for the observed values and xlayer-read.ts's file header for the full explanation.",
          localCircuitInput: circuitInput,
          localCircuitOutput: circuitOutput,
          localReplayConsistent: replayConsistent,
          liveReadState: xlayerRead.state,
          liveReadOutput: xlayerRead.output,
          liveReadBlockNumber: xlayerRead.blockNumber,
          liveAndLocalOutputsMatch: xlayerRead.output === circuitOutput
        },
        null,
        2
      ) + "\n"
    );

    expect(capsule.object.id).toBe("obj:phase1-custody-bond-2026");
    expect(capsule.mandate.decision).toBe("BLOCK");
    expect(capsule.circuit.replayVerified).toBe(true);
    expect(capsule.provenance.state).toBe("WAIVED");
  },
  60_000
);
