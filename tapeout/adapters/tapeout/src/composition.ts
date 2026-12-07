import type { TapeOutIdentity } from "@tapeout/evidence-capsules";
import { encodeFunctionData, type Hex } from "viem";
import { PROCESSOR_ABI, REFERENCE_CIRCUIT, STEP_RETURN, parseBitValue } from "./abi.js";
import { Refusal, decodeReturn, readCall, type TapeOutReadClient } from "./client.js";
import { readTapeOutIdentity } from "./identity.js";

export interface RefCompositionRequest {
  client: TapeOutReadClient;
  state: string;
  inputs?: string;
  // An earlier result the caller wants to reuse. It is confirmed against the live REF step, never trusted as is.
  expected?: { newState: string; output: string };
}

export interface RefComposition {
  state: "PASS" | "FAIL" | "BLOCKED";
  reason: string | null;
  newState: Hex | null;
  output: Hex | null;
  matchedExpected: boolean;
  identity: TapeOutIdentity | null;
}

interface RefStep {
  newState: Hex;
  output: Hex;
}

export async function evaluateRefComposition({
  client,
  state,
  inputs = "0x",
  expected
}: RefCompositionRequest): Promise<RefComposition> {
  let identity: TapeOutIdentity | null = null;
  try {
    const stateBits = parseBitValue(state, REFERENCE_CIRCUIT.arity.nState);
    if (stateBits === undefined) {
      throw new Refusal("FAIL", "STATE_INVALID");
    }
    if (inputs !== "0x") {
      throw new Refusal("FAIL", "INPUT_INVALID");
    }
    const wanted = expected === undefined ? undefined : parseExpectedResult(expected);

    const verified = await readTapeOutIdentity({ client, circuit: REFERENCE_CIRCUIT });
    if (verified.state !== "PASS") {
      return {
        state: verified.state,
        reason: verified.reason,
        newState: null,
        output: null,
        matchedExpected: false,
        identity: null
      };
    }
    identity = verified.identity;

    const step = await readRefStep(client, stateBits);
    return compareRefStep(step, wanted, identity);
  } catch (error) {
    if (error instanceof Refusal) {
      return {
        state: error.state,
        reason: error.reason,
        newState: null,
        output: null,
        matchedExpected: false,
        identity
      };
    }
    throw error;
  }
}

async function readRefStep(client: TapeOutReadClient, stateBits: Hex): Promise<RefStep> {
  const raw = await readCall(
    client,
    REFERENCE_CIRCUIT.processor,
    encodeFunctionData({
      abi: PROCESSOR_ABI,
      functionName: "step",
      args: [BigInt(REFERENCE_CIRCUIT.circuitId), stateBits, "0x"]
    })
  );
  const [newStateBytes, outputBytes] = decodeReturn(STEP_RETURN, raw);
  const newState = parseBitValue(newStateBytes, REFERENCE_CIRCUIT.arity.nState);
  const output = parseBitValue(outputBytes, REFERENCE_CIRCUIT.arity.nOut);
  if (newState === undefined || output === undefined) {
    throw new Refusal("FAIL", "MALFORMED_RESULT");
  }
  return { newState, output };
}

function compareRefStep(step: RefStep, wanted: RefStep | undefined, identity: TapeOutIdentity): RefComposition {
  if (wanted === undefined) {
    return {
      state: "PASS",
      reason: null,
      newState: step.newState,
      output: step.output,
      matchedExpected: false,
      identity
    };
  }
  const matched = step.newState === wanted.newState && step.output === wanted.output;
  return {
    state: matched ? "PASS" : "FAIL",
    reason: matched ? null : "REF_RESULT_MISMATCH",
    newState: step.newState,
    output: step.output,
    matchedExpected: matched,
    identity
  };
}

function parseExpectedResult(expected: { newState: string; output: string }): { newState: Hex; output: Hex } {
  const newState = parseBitValue(expected.newState, REFERENCE_CIRCUIT.arity.nState);
  const output = parseBitValue(expected.output, REFERENCE_CIRCUIT.arity.nOut);
  if (newState === undefined || output === undefined) {
    throw new Refusal("FAIL", "INVALID_EXPECTED_RESULT");
  }
  return { newState, output };
}
