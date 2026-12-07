import {
  createPublicClient,
  decodeAbiParameters,
  encodeAbiParameters,
  http,
  type AbiParameter,
  type Address,
  type Hex
} from "viem";

// The only chain access the adapter has. It offers no sign, send, or write method.
export interface TapeOutReadClient {
  getChainId(): Promise<number>;
  getCode(address: Address): Promise<Hex | undefined>;
  getStorageAt(address: Address, slot: Hex): Promise<Hex | undefined>;
  call(to: Address, data: Hex): Promise<Hex>;
}

// The four read calls createTapeOutReadClient makes. viem's PublicClient satisfies this interface, so the public API
// does not depend on viem's full client type.
export interface PublicReadClient {
  getChainId(): Promise<number>;
  getCode(args: { address: Address }): Promise<Hex | undefined>;
  getStorageAt(args: { address: Address; slot: Hex }): Promise<Hex | undefined>;
  call(args: { to: Address; data: Hex }): Promise<{ data?: Hex | undefined }>;
}

export type RefusalState = "FAIL" | "BLOCKED";

// A refusal carries a state and a fixed reason code. Provider error text is never kept: RPC errors can echo
// the endpoint, and an endpoint can carry credentials.
export class Refusal extends Error {
  readonly state: RefusalState;
  readonly reason: string;

  constructor(state: RefusalState, reason: string) {
    super(reason);
    this.name = "Refusal";
    this.state = state;
    this.reason = reason;
  }
}

export function createTapeOutReadClient(publicClient: PublicReadClient): TapeOutReadClient {
  return {
    getChainId: () => publicClient.getChainId(),
    getCode: (address) => publicClient.getCode({ address }),
    getStorageAt: (address, slot) => publicClient.getStorageAt({ address, slot }),
    async call(to, data) {
      const result = await publicClient.call({ to, data });
      return result.data ?? "0x";
    }
  };
}

export function createHttpReadClient(rpcUrl: string): TapeOutReadClient {
  return createTapeOutReadClient(createPublicClient({ transport: http(rpcUrl, { timeout: 15_000 }) }));
}

function isHex(value: unknown): value is Hex {
  return typeof value === "string" && /^0x(?:[0-9a-fA-F]{2})*$/.test(value);
}

export async function readChainId(client: TapeOutReadClient): Promise<number> {
  const chainId = await unavailable(() => client.getChainId());
  if (!Number.isSafeInteger(chainId) || chainId <= 0) {
    throw new Refusal("FAIL", "MALFORMED_RESULT");
  }
  return chainId;
}

// Code that is absent from the chain blocks the check: the provider may be behind, so the state is unknown.
export async function readCode(client: TapeOutReadClient, address: Address, absentReason: string): Promise<Hex> {
  const code = await unavailable(() => client.getCode(address));
  if (code === undefined || code === "0x") {
    throw new Refusal("BLOCKED", absentReason);
  }
  if (!isHex(code)) {
    throw new Refusal("FAIL", "MALFORMED_RESULT");
  }
  return code;
}

export async function readCall(client: TapeOutReadClient, to: Address, data: Hex): Promise<Hex> {
  const result = await unavailable(() => client.call(to, data));
  if (!isHex(result)) {
    throw new Refusal("FAIL", "MALFORMED_RESULT");
  }
  return result;
}

// A storage word is 32 bytes. A missing word is an unavailable read, and a word of any other shape is malformed.
async function readStorage(client: TapeOutReadClient, address: Address, slot: Hex): Promise<Hex> {
  const word = await unavailable(() => client.getStorageAt(address, slot));
  if (word === undefined) {
    throw new Refusal("BLOCKED", "READ_FAILED");
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(word)) {
    throw new Refusal("FAIL", "MALFORMED_RESULT");
  }
  return word;
}

// An EIP-1967 implementation slot holds one address in its low 20 bytes. The high 12 bytes must be zero.
export async function readImplementation(client: TapeOutReadClient, proxy: Address, slot: Hex): Promise<Address> {
  const word = await readStorage(client, proxy, slot);
  if (!/^0{24}$/.test(word.slice(2, 26))) {
    throw new Refusal("FAIL", "MALFORMED_RESULT");
  }
  return `0x${word.slice(26).toLowerCase()}`;
}

// Decodes returned ABI data. The decoded values must re-encode to the exact bytes returned, so padding,
// trailing bytes, and dirty address bits all fail.
export function decodeReturn<const P extends readonly AbiParameter[]>(params: P, raw: Hex) {
  const values = malformedOnError(() => decodeAbiParameters(params, raw));
  // The values come from decodeAbiParameters with the same parameter list. TypeScript cannot match the two
  // generic conditional types, so the re-encode input is cast; the runtime check is unchanged.
  const canonical = malformedOnError(() => encodeAbiParameters(params, values as never));
  if (canonical.toLowerCase() !== raw.toLowerCase()) {
    throw new Refusal("FAIL", "MALFORMED_RESULT");
  }
  return values;
}

async function unavailable<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch {
    throw new Refusal("BLOCKED", "READ_FAILED");
  }
}

function malformedOnError<T>(decode: () => T): T {
  try {
    return decode();
  } catch {
    throw new Refusal("FAIL", "MALFORMED_RESULT");
  }
}
