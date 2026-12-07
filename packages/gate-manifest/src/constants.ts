// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).

export const PHASE4_LABEL =
  "Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).";

export const CHAIN_ID = 196;

/** Lowercase, so comparisons never depend on checksum casing. */
export const ADDRESS = {
  factoryProxy: "0x1f09daefa827f02cbb40967cc91b259763760761",
  factoryOwnerSafe: "0xb3d85b42a045c1a88d800cad0f55d2566a4d3138",
  siteStoreProxy: "0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6",
  evalProcessor: "0x839bdd6fa7a66416a609a735e11de5411b98574e",
  circuitBeacon: "0xf70d1ed4f62cf3780157b0b421b7e2f45bd0991c",
  bemToken: "0x60e62efa9405d6873c5deabd4e6cc91c25363952",
  transistorsErc1155: "0xbe0eee424c49d44592e4d498740f5b031ef8e26d",
  deployer: "0x571d447f4f24688ec35ccf07f1d6993655f6af15",
  publishWallet: "0xd8e03769d8620af7a11f485c48fc076fc15cbf46",
  phase1Container: "0xe2e5ffd861c8a0b50ce21a7bcbdd6bb5aac250ab"
} as const;

/** Values TAP-21 pins for X Layer, copied from the TAP-21 text. Phase 4 also checks that each one appears in that text. */
export const TAP21_PINS = {
  factoryImplementation: "0x74956236Ab64eD143933040B4137E8A352e4d17b",
  siteStoreImplementation: "0xa85c4143d1D4A77f54b8e4ecC9E6D1418Afea45f",
  processorCodeHash: "0x57aa306fd0be97087da3534e03398f5ff4efd533b5be4e45a405ce86fa6717d5",
  circuitBeacon: "0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C",
  beaconCodeHash: "0xc7cc9854e1465f48d6d8d6d220c04efa6509939832930be4b04ee7fe86575362",
  circuitImplementation: "0x977f217887E085D298Cb3819cDAD5A0ee35F29B2"
} as const;

export const ERC1967_IMPLEMENTATION_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
export const ERC1967_BEACON_SLOT = "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50";

export const BLOCK = {
  factoryDeploy: 75367106,
  preUpgrade: 75368047,
  factoryUpgrade: 75368048,
  tap21Historical: 72010735,
  phase1Read: 77369716,
  phase2Final: 77374023,
  phase2Bem: 77375778,
  phase2Darwin: 77375912,
  createCpu: 77363383,
  feeConfirm: 77371825
} as const;

export const TX = {
  factoryDeploy: "0xda6d1d2fe1fb76bbaac89813de10d6deef177e676c85e461c2f18ca0eb9baafd",
  factoryUpgrade: "0xdc1e1dd122e0fe295958067f0c924c01a5999715e8f5be0659f20ba56acc6368"
} as const;

/** TAP-10 pinned-block rule: Q-th highest operator head minus offset (section 5.3), agreement by operators (5.2), lag cap (2.1). */
export const PIN_RULE = { operatorQuorum: 2, offset: 2, maxLag: 300 } as const;

/** Publication blockers, from packages/onchain-publish/BLOCKERS.md. */
export const BLOCKER = {
  bemBaseUnits: "11000000",
  bemDecimals: 8,
  transistorsId: "0",
  transistorsAmount: "2"
} as const;

/** Inputs read by the gate manifest, relative to the repository root. */
export const INPUT = {
  rpcRecheck: "packages/gate-manifest/evidence/rpc-recheck-output.json",
  proofLatest: "packages/gate-manifest/evidence/proof-latest-output.json",
  sourcifyRecheck: "packages/gate-manifest/evidence/sourcify-recheck-output.json",
  tap21: "okx-tapeout-docs/tap-TAP-21.md",
  waiverRecord: "tapeout/qa/tapeout-integrity.json",
  phase0Doc: "docs/foundation.md",
  phase1Exit: "packages/object-model/PHASE1-EXIT.md",
  phase1Capsule: "packages/object-model/phase1-capsule-final.json",
  phase1CircuitNote: "packages/object-model/xlayer-onchain-circuit-note.json",
  phase2Blockers: "packages/onchain-publish/BLOCKERS.md",
  phase2FeeConfirm: "packages/onchain-publish/fee-resolution/xlayer-fee-confirm-result.json",
  phase2Sweep: "packages/onchain-publish/publish/mint-cost-sweep-result.json",
  phase2BemProbe: "packages/onchain-publish/create-processor/probe-bem-result.json",
  phase3Capsule: "packages/capsule-replay/capsule.json",
  phase3Exit: "packages/capsule-replay/PHASE3-EXIT.md",
  hashingSpec: "noema-private/HASHING_SPEC.md",
  vendoredCanonicalization: "tapeout/vendor/noema/packages/canonicalization/src/index.ts",
  handoff: "noema-private/docs/reference/noema_developer_handoff_v1.md"
} as const;

/** Outputs written by the gate-manifest CLIs, relative to the repository root. */
export const OUTPUT = {
  gate: "packages/gate-manifest/receipts/factory-provenance-gate.json",
  proofAvailability: "packages/gate-manifest/receipts/proof-availability.json",
  capsuleReceipt: "packages/gate-manifest/receipts/phase3-capsule-receipt.json",
  hashingAnalysis: "packages/gate-manifest/analysis/hashing-diff.json",
  manifest: "packages/gate-manifest/DEPLOYMENT-MANIFEST.json"
} as const;
