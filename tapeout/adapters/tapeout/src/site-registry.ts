import {
  bytesToHex,
  concatHex,
  encodeFunctionData,
  hexToBytes,
  toFunctionSelector,
  type Address,
  type Hex
} from "viem";
import {
  BOOL_RETURN,
  BYTES_RETURN,
  EIP1967_IMPLEMENTATION_SLOT,
  FILE_INFO_RETURN,
  SITE_REGISTRY_ABI,
  XLAYER_SITE_REGISTRY,
  XLAYER_SITE_REGISTRY_IMPLEMENTATION
} from "./abi.js";
import { Refusal, decodeReturn, readCall, readCode, readImplementation, type TapeOutReadClient } from "./client.js";

// SPEC §B.5 reads a file in 96 KB segments, the size the TapeKit reference uses (kernel LIMITS.rangeBytes).
const RANGE_BYTES = 96 * 1024;
const ADDRESS_PATTERN = /^0x[0-9a-f]{40}$/;

// The opcodes PUSH1, PUSH4, and PUSH32. A PUSH of n bytes is followed by n bytes of data.
const PUSH1 = 0x60;
const PUSH4 = 0x63;
const PUSH32 = 0x7f;

// The selectors the adapter calls. Each is derived from its signature, so the check and the calls share one definition.
const REQUIRED_SELECTORS: readonly Hex[] = [
  toFunctionSelector("putFile(address,string,string,bytes32,bytes)"),
  toFunctionSelector("appendChunk(address,string,uint256,bytes)"),
  toFunctionSelector("fileInfo(address,string)"),
  toFunctionSelector("readRange(address,string,uint256,uint256)"),
  toFunctionSelector("isOpenedContainer(address)")
];

// A file's declared fields. chunkCount 0 means the registry holds no file at the path.
interface SiteFileInfo {
  readonly size: number;
  readonly contentType: string;
  readonly sha256: Hex;
  readonly chunkCount: bigint;
}

// A container address from a verified identity, in the form the registry's ABI takes. Anything but a lowercase
// address is malformed.
export function asAddress(value: string): Address {
  if (!ADDRESS_PATTERN.test(value)) {
    throw new Refusal("FAIL", "MALFORMED_RESULT");
  }
  return value as Address;
}

// Confirms that the registry is the pinned implementation and that its code dispatches every selector the adapter
// calls. A different implementation, or code without one of the selectors, refuses the check.
export async function readSiteRegistry(client: TapeOutReadClient): Promise<void> {
  await readCode(client, XLAYER_SITE_REGISTRY, "SITE_REGISTRY_CODE_ABSENT");
  const implementation = await readImplementation(client, XLAYER_SITE_REGISTRY, EIP1967_IMPLEMENTATION_SLOT);
  if (implementation !== XLAYER_SITE_REGISTRY_IMPLEMENTATION) {
    throw new Refusal("FAIL", "SITE_REGISTRY_IMPLEMENTATION_CHANGED");
  }
  const code = await readCode(client, XLAYER_SITE_REGISTRY_IMPLEMENTATION, "SITE_REGISTRY_IMPLEMENTATION_CODE_ABSENT");
  const dispatched = pushedSelectors(code);
  if (!REQUIRED_SELECTORS.every((selector) => dispatched.has(selector))) {
    throw new Refusal("FAIL", "SITE_REGISTRY_WRITE_SURFACE_MISSING");
  }
}

// The PUSH4 operands in the code, read opcode by opcode. Bytes inside PUSH data are skipped, so a selector that
// appears only as a constant does not count as dispatched.
function pushedSelectors(code: Hex): Set<string> {
  const bytes = hexToBytes(code);
  const found = new Set<string>();
  let offset = 0;
  while (offset < bytes.length) {
    const opcode = bytes[offset] ?? 0;
    if (opcode === PUSH4) {
      found.add(bytesToHex(bytes.subarray(offset + 1, offset + 5)));
    }
    offset += opcode >= PUSH1 && opcode <= PUSH32 ? opcode - PUSH1 + 2 : 1;
  }
  return found;
}

export async function readSiteFileInfo(
  client: TapeOutReadClient,
  container: Address,
  path: string
): Promise<SiteFileInfo> {
  const data = encodeFunctionData({ abi: SITE_REGISTRY_ABI, functionName: "fileInfo", args: [container, path] });
  const [size, contentType, sha256, , chunkCount] = decodeReturn(
    FILE_INFO_RETURN,
    await readCall(client, XLAYER_SITE_REGISTRY, data)
  );
  return { size, contentType, sha256, chunkCount };
}

// Reads the stored bytes in 96 KB segments. Callers read a file only after its declared size matched the capsule.
export async function readSiteFileBytes(
  client: TapeOutReadClient,
  container: Address,
  path: string,
  size: number
): Promise<Hex> {
  const segments: Hex[] = [];
  for (let offset = 0; offset < size; offset += RANGE_BYTES) {
    const length = Math.min(RANGE_BYTES, size - offset);
    const data = encodeFunctionData({
      abi: SITE_REGISTRY_ABI,
      functionName: "readRange",
      args: [container, path, BigInt(offset), BigInt(length)]
    });
    const [segment] = decodeReturn(BYTES_RETURN, await readCall(client, XLAYER_SITE_REGISTRY, data));
    segments.push(segment);
  }
  return concatHex(segments);
}

// Whether the registry reports the container as opened. Preparation requires it before it hands out steps.
export async function readSiteOpened(client: TapeOutReadClient, container: Address): Promise<boolean> {
  const data = encodeFunctionData({ abi: SITE_REGISTRY_ABI, functionName: "isOpenedContainer", args: [container] });
  const [opened] = decodeReturn(BOOL_RETURN, await readCall(client, XLAYER_SITE_REGISTRY, data));
  return opened;
}
