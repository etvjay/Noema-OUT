import {
  evaluationResultRoot,
  outputSupportsEquivalence,
  type TapeOutEvaluation,
  type TapeOutEvaluationResult,
  type TapeOutIdentity
} from "@tapeout/evidence-capsules";
import { encodeFunctionData, type Hex } from "viem";
import { BYTES_RETURN, EVALUATION_CIRCUIT, PROCESSOR_ABI, parseBitValue } from "./abi.js";
import { Refusal, decodeReturn, readCall, type TapeOutReadClient } from "./client.js";
import { readTapeOutIdentity } from "./identity.js";

// The verdict names the output bit that the policy treats as equivalence. Without a verdict, the adapter claims
// no equivalence: the sample circuits' output meaning is not stated in any verified source.
export interface PolicyDeclaration {
  policyRef: string;
  inputSchemaRef: string;
  verdict?: { equivalentOutput: 0 | 1 };
}

export interface PolicyEvaluationRequest {
  client: TapeOutReadClient;
  declaration: PolicyDeclaration;
  input: string;
}

export interface PolicyEvaluation {
  // The read step. PASS means the identity check and the eval read succeeded. The policy result is `evaluation`, which
  // can be UNAVAILABLE under a PASS state (for example VERDICT_UNDECLARED). Callers must check `evaluation.state`.
  state: "PASS" | "FAIL" | "BLOCKED";
  reason: string | null;
  observedOutput: Hex | null;
  evaluation: TapeOutEvaluation;
  identity: TapeOutIdentity | null;
}

export async function evaluatePolicy({
  client,
  declaration,
  input
}: PolicyEvaluationRequest): Promise<PolicyEvaluation> {
  let identity: TapeOutIdentity | null = null;
  try {
    parseDeclaration(declaration);
    const inputBits = parseBitValue(input, EVALUATION_CIRCUIT.arity.nIn);
    if (inputBits === undefined) {
      throw new Refusal("FAIL", "INPUT_INVALID");
    }

    const verified = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    if (verified.state !== "PASS") {
      return {
        state: verified.state,
        reason: verified.reason,
        observedOutput: null,
        evaluation: unavailable(verified.reason),
        identity: null
      };
    }
    identity = verified.identity;

    const raw = await readCall(
      client,
      EVALUATION_CIRCUIT.processor,
      encodeFunctionData({
        abi: PROCESSOR_ABI,
        functionName: "eval",
        args: [BigInt(EVALUATION_CIRCUIT.circuitId), inputBits]
      })
    );
    const [outputBytes] = decodeReturn(BYTES_RETURN, raw);
    const output = parseBitValue(outputBytes, EVALUATION_CIRCUIT.arity.nOut);
    if (output === undefined) {
      throw new Refusal("FAIL", "MALFORMED_RESULT");
    }

    const { verdict } = declaration;
    const evaluation: TapeOutEvaluation =
      verdict === undefined
        ? unavailable("VERDICT_UNDECLARED")
        : completed({
            policyRef: declaration.policyRef,
            inputSchemaRef: declaration.inputSchemaRef,
            input: inputBits,
            output,
            verdict: { equivalentOutput: verdict.equivalentOutput },
            identity: {
              chainId: verified.identity.chainId,
              processorAddress: verified.identity.processorAddress,
              circuitId: verified.identity.circuitId,
              containerAddress: verified.identity.containerAddress
            }
          });
    return { state: "PASS", reason: null, observedOutput: output, evaluation, identity: verified.identity };
  } catch (error) {
    if (error instanceof Refusal) {
      return {
        state: error.state,
        reason: error.reason,
        observedOutput: null,
        evaluation: unavailable(error.reason),
        identity
      };
    }
    throw error;
  }
}

function parseDeclaration(declaration: PolicyDeclaration): void {
  const { policyRef, inputSchemaRef, verdict } = declaration;
  const refsValid = isReference(policyRef) && isReference(inputSchemaRef);
  const verdictValid = verdict === undefined || verdict.equivalentOutput === 0 || verdict.equivalentOutput === 1;
  if (!refsValid || !verdictValid) {
    throw new Refusal("FAIL", "INVALID_DECLARATION");
  }
}

function isReference(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function completed(result: TapeOutEvaluationResult): TapeOutEvaluation {
  return {
    state: "COMPLETED",
    result,
    resultRoot: evaluationResultRoot(result),
    supportsEquivalence: outputSupportsEquivalence(result)
  };
}

function unavailable(reason: string): TapeOutEvaluation {
  return { state: "UNAVAILABLE", reason };
}
