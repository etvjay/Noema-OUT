import type { TapeOutIdentity } from "@tapeout/evidence-capsules";
import { encodeFunctionData } from "viem";
import {
  ADDRESS_RETURN,
  BOOL_RETURN,
  CIRCUIT_INFO_RETURN,
  EIP1967_IMPLEMENTATION_SLOT,
  EVALUATION_CIRCUIT,
  FACTORY_ABI,
  OPENER_ABI,
  PROCESSOR_ABI,
  REFERENCE_CIRCUIT,
  XLAYER_CHAIN_ID,
  XLAYER_FACTORY,
  XLAYER_FACTORY_IMPLEMENTATION,
  XLAYER_OPENER,
  type VerifiedCircuit
} from "./abi.js";
import {
  Refusal,
  decodeReturn,
  readCall,
  readChainId,
  readCode,
  readImplementation,
  type TapeOutReadClient
} from "./client.js";

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;
const DECIMAL_PATTERN = /^(?:0|[1-9][0-9]*)$/;
const ZERO_ADDRESS = `0x${"00".repeat(20)}`;

export interface IdentityRequest {
  client: TapeOutReadClient;
  circuit: VerifiedCircuit;
  expected?: TapeOutIdentity;
}

// PASS carries the identity the chain derives. FAIL means the chain contradicts the verified profile.
// BLOCKED means a read was unavailable or returned no code, so the state is unknown.
export type IdentityResult =
  | { state: "PASS"; reason: null; identity: TapeOutIdentity; containerOpened: boolean }
  | { state: "FAIL" | "BLOCKED"; reason: string; identity: null; containerOpened: null };

export async function readTapeOutIdentity({ client, circuit, expected }: IdentityRequest): Promise<IdentityResult> {
  try {
    const wanted = expected === undefined ? undefined : parseExpectedIdentity(expected);
    const verified = await verifyCircuit(client, circuit);
    if (wanted !== undefined && !sameIdentity(wanted, verified.identity)) {
      throw new Refusal("FAIL", "IDENTITY_MISMATCH");
    }
    return { state: "PASS", reason: null, identity: verified.identity, containerOpened: verified.containerOpened };
  } catch (error) {
    if (error instanceof Refusal) {
      return { state: error.state, reason: error.reason, identity: null, containerOpened: null };
    }
    throw error;
  }
}

// The circuit an identity names, when the adapter verifies it. Any other identity is unsupported.
function circuitFor(identity: TapeOutIdentity): VerifiedCircuit | undefined {
  return [EVALUATION_CIRCUIT, REFERENCE_CIRCUIT].find(
    (circuit) => circuit.processor === identity.processorAddress && String(circuit.circuitId) === identity.circuitId
  );
}

// Reads the identity a capsule records, through the circuit that identity names.
export async function readCapsuleIdentity(
  client: TapeOutReadClient,
  expected: TapeOutIdentity
): Promise<IdentityResult> {
  const circuit = circuitFor(expected);
  if (circuit === undefined) {
    return { state: "FAIL", reason: "UNSUPPORTED_IDENTITY", identity: null, containerOpened: null };
  }
  return readTapeOutIdentity({ client, circuit, expected });
}

async function verifyCircuit(
  client: TapeOutReadClient,
  circuit: VerifiedCircuit
): Promise<{ identity: TapeOutIdentity; containerOpened: boolean }> {
  const chainId = await readChainId(client);
  if (chainId !== XLAYER_CHAIN_ID) {
    throw new Refusal("FAIL", "WRONG_CHAIN");
  }

  await readCode(client, XLAYER_FACTORY, "FACTORY_CODE_ABSENT");
  await verifyFactoryImplementation(client);
  const [processorAtIndex] = decodeReturn(
    ADDRESS_RETURN,
    await readCall(
      client,
      XLAYER_FACTORY,
      encodeFunctionData({ abi: FACTORY_ABI, functionName: "cpuAt", args: [BigInt(circuit.processorIndex)] })
    )
  );
  if (processorAtIndex.toLowerCase() !== circuit.processor) {
    throw new Refusal("FAIL", "PROCESSOR_MISMATCH");
  }

  await readCode(client, circuit.processor, "PROCESSOR_CODE_ABSENT");
  const [nIn, nOut, nState, gateCount] = decodeReturn(
    CIRCUIT_INFO_RETURN,
    await readCall(
      client,
      circuit.processor,
      encodeFunctionData({ abi: PROCESSOR_ABI, functionName: "circuitInfo", args: [BigInt(circuit.circuitId)] })
    )
  );
  const { arity } = circuit;
  if (
    nIn !== BigInt(arity.nIn) ||
    nOut !== BigInt(arity.nOut) ||
    nState !== BigInt(arity.nState) ||
    gateCount !== BigInt(arity.gateCount)
  ) {
    throw new Refusal("FAIL", "ARITY_MISMATCH");
  }

  if (circuit.target !== undefined) {
    const [registered] = decodeReturn(
      BOOL_RETURN,
      await readCall(
        client,
        XLAYER_FACTORY,
        encodeFunctionData({ abi: FACTORY_ABI, functionName: "isCPU", args: [circuit.target.processor] })
      )
    );
    if (!registered) {
      throw new Refusal("FAIL", "REF_TARGET_UNREGISTERED");
    }
    await readCode(client, circuit.target.processor, "REF_TARGET_CODE_ABSENT");
  }

  await readCode(client, XLAYER_OPENER, "OPENER_CODE_ABSENT");
  const [container] = decodeReturn(
    ADDRESS_RETURN,
    await readCall(
      client,
      XLAYER_OPENER,
      encodeFunctionData({
        abi: OPENER_ABI,
        functionName: "accountOf",
        args: [circuit.processor, BigInt(circuit.circuitId)]
      })
    )
  );
  const containerAddress = container.toLowerCase();
  if (containerAddress === ZERO_ADDRESS) {
    throw new Refusal("FAIL", "CONTAINER_UNDERIVED");
  }

  const [containerOpened] = decodeReturn(
    BOOL_RETURN,
    await readCall(
      client,
      XLAYER_OPENER,
      encodeFunctionData({
        abi: OPENER_ABI,
        functionName: "isOpened",
        args: [circuit.processor, BigInt(circuit.circuitId)]
      })
    )
  );

  return {
    identity: {
      chainId,
      processorAddress: circuit.processor,
      circuitId: String(circuit.circuitId),
      containerAddress
    },
    containerOpened
  };
}

// The factory is an EIP-1967 proxy. A different implementation can change every registry and container read after
// this one, so the identity check stops here unless the slot holds the pinned implementation.
async function verifyFactoryImplementation(client: TapeOutReadClient): Promise<void> {
  const implementation = await readImplementation(client, XLAYER_FACTORY, EIP1967_IMPLEMENTATION_SLOT);
  if (implementation !== XLAYER_FACTORY_IMPLEMENTATION) {
    throw new Refusal("FAIL", "FACTORY_IMPLEMENTATION_CHANGED");
  }
}

// Expected identities come from callers, so they are checked before any read and compared in lowercase.
function parseExpectedIdentity(expected: TapeOutIdentity): TapeOutIdentity {
  if (
    !Number.isSafeInteger(expected.chainId) ||
    expected.chainId <= 0 ||
    !ADDRESS_PATTERN.test(expected.processorAddress) ||
    !DECIMAL_PATTERN.test(expected.circuitId) ||
    !ADDRESS_PATTERN.test(expected.containerAddress)
  ) {
    throw new Refusal("FAIL", "INVALID_EXPECTED_IDENTITY");
  }
  return {
    chainId: expected.chainId,
    processorAddress: expected.processorAddress.toLowerCase(),
    circuitId: expected.circuitId,
    containerAddress: expected.containerAddress.toLowerCase()
  };
}

function sameIdentity(wanted: TapeOutIdentity, verified: TapeOutIdentity): boolean {
  return (
    wanted.chainId === verified.chainId &&
    wanted.processorAddress === verified.processorAddress &&
    wanted.circuitId === verified.circuitId &&
    wanted.containerAddress === verified.containerAddress
  );
}
