// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
/**
 * X Layer facts recorded in earlier phases. The live read-only check compares what the endpoints return with these.
 * tests/recorded.test.ts checks each value against the file it cites, so a typo here fails the suite.
 */

export const XLAYER_CHAIN_ID = 196;

/** Public mainnet endpoints listed in okx-tapeout-docs/08-xlayer-rpc-endpoints.md. Only hosts are stored in receipts. */
export const XLAYER_ENDPOINTS: readonly string[] = ["https://rpc.xlayer.tech", "https://xlayerrpc.okx.com"];

/** TapeOut factory proxy (docs/foundation.md section 1.4). */
export const FACTORY_PROXY = "0x1f09daefa827f02cbb40967cc91b259763760761";

/** EIP-1967 implementation slot (tapeout/adapters/tapeout/src/abi.ts). */
export const EIP1967_IMPLEMENTATION_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";

/** Factory implementation that two operators agreed on at block 77435233 (packages/gate-manifest/README.md section 1). */
export const FACTORY_IMPLEMENTATION = "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a";

/** Evaluation processor that holds circuit 1 (packages/object-model/xlayer-read-result.json). */
export const EVAL_PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";

/** Circuit 1 on the evaluation processor. */
export const EVAL_CIRCUIT_ID = 1n;

/** nIn, nOut, nState, gateCount (tapeout/adapters/tapeout/src/abi.ts, EVALUATION_CIRCUIT). */
export const EVAL_ARITY: readonly bigint[] = [2n, 1n, 0n, 4n];

/**
 * Input byte to output byte, as read on chain (packages/object-model/xlayer-onchain-truth-table.json and
 * packages/onchain-publish/xlayer-live-result.json). The table is XOR of the two input bits, not AND.
 */
export const EVAL_TRUTH_TABLE: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 1],
  [2, 1],
  [3, 0]
];

/** The file each recorded value came from. Printed in every check line of the receipt. */
export const RECORDED_SOURCES = {
  chainId: "docs/foundation.md section 1.3; packages/object-model/xlayer-read-result.json",
  factoryProxy: "docs/foundation.md section 1.4",
  factoryImplementation: "packages/gate-manifest/README.md section 1 (agreed at block 77435233)",
  evalProcessor: "packages/object-model/xlayer-read-result.json; packages/onchain-publish/xlayer-live-result.json",
  evalArity: "tapeout/adapters/tapeout/src/abi.ts (EVALUATION_CIRCUIT)",
  evalTruthTable: "packages/object-model/xlayer-onchain-truth-table.json; packages/onchain-publish/xlayer-live-result.json (xorTruthTable)"
} as const;
