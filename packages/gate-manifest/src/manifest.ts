// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Deployment manifest for Phases 0 to 3. buildManifest digests every listed file, locates every cited text, and reads the recorded
// on-chain values from the Phase 4 evidence files. verifyManifest repeats each check against the files as they are now. Neither
// function uses the network or writes a file; the CLI writes the manifest only after it passes verifyManifest.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { ADDRESS, BLOCK, INPUT, OUTPUT, PHASE4_LABEL, TAP21_PINS, TX } from "./constants";
import { linesOf } from "./gate";
import { digestFile, readJson, readText, type FileDigest } from "./io";
import { REPO_ROOT, repoPath } from "./paths";
import type { ProofAvailabilityReceipt } from "./proof";
import {
  addressOfWord,
  agreedValue,
  loadRecheck,
  parseReceiptValue,
  wordValue,
  type AgreedRead,
  type ReceiptFields
} from "./rpc-evidence";

type Json = Record<string, unknown>;

export const MANIFEST_SCHEMA = "phase4-deployment-manifest/v1";

export const STATUS_RULES = {
  verified: "confirmed by an on-chain read or a recomputation, or a file digest or text count recomputed at build time",
  simulated: "result of a dry run only (eth_call or eth_estimateGas); nothing was broadcast, signed, or spent",
  blocked: "a mismatch, missing evidence, or an open blocker stops this item",
  waived: "the user accepted this gap in the waiver record, and the record is cited",
  recorded: "a Phase 0 to 3 data file records it, and no artifact gives its role. Phase 4 did not re-read it or assign it a role. Not a publication blocker by itself",
  unverified: "named in a Phase 0 to 3 text file or script, but no artifact gives its role and no result file records it. Phase 4 did not check it. Not a publication blocker by itself"
} as const;
export type Status = keyof typeof STATUS_RULES;
export const STATUSES = Object.keys(STATUS_RULES) as Status[];
/** Most restrictive first. A value that several artifacts name takes the first of these that any of them has. */
export const SEVERITY: readonly Status[] = ["blocked", "waived", "unverified", "recorded", "simulated", "verified"];

export const GROUPS = ["phase0", "phase1", "phase2", "phase3", "prompt", "input", "phase4"] as const;
export type Group = (typeof GROUPS)[number];

/** Never read, hashed, or scanned. Its name appears in the manifest and nowhere else. */
const KEY_PATH = "phase2/publish/wallet.key";
/** Written after the manifest or alongside it, so the manifest does not list them. */
const SELF_PATHS: ReadonlySet<string> = new Set(["phase4/DEPLOYMENT-MANIFEST.json", "phase4/PHASE4.md", "phase4/PHASE4-EXIT.md"]);
/** Files outside phases 0 to 3 that the citations rely on. Hashed, not scanned. */
const INPUT_FILES: readonly string[] = [
  "tapeout/AGENTS.md",
  "noema-private/AGENTS.md",
  INPUT.waiverRecord,
  INPUT.tap21,
  INPUT.hashingSpec,
  "noema-private/docs/adr/0002-canonical-json-hashing.md",
  INPUT.handoff,
  INPUT.vendoredCanonicalization
];

/** Paths the manifest cites. Each cited path is listed under files. */
const P = {
  phase0: INPUT.phase0Doc,
  phase1Exit: INPUT.phase1Exit,
  phase1Capsule: INPUT.phase1Capsule,
  phase1Read: "phase1/xlayer-read-result.json",
  phase1Record: "phase1/capsule-record.ts",
  phase2Blockers: INPUT.phase2Blockers,
  phase2Exit: "phase2/PHASE2-EXIT.md",
  wallet: "phase2/publish/wallet-address.json",
  sweep: INPUT.phase2Sweep,
  transistorsProbe: "phase2/publish/probe-transistors-xlayer-result.json",
  finalCostsJs: "phase2/publish/final-costs.mjs",
  finalCosts: "phase2/publish/final-costs-result.json",
  bemJs: "phase2/create-processor/probe-bem.mjs",
  bemProbe: INPUT.phase2BemProbe,
  factoryProbe: "phase2/create-processor/probe-factory-result.json",
  createProcessor: "phase2/create-processor/CREATE-PROCESSOR.md",
  darwinJs: "phase2/create-processor/simulate-tapeout-darwin.mjs",
  darwin: "phase2/create-processor/simulate-tapeout-darwin-result.json",
  scan: "phase2/create-processor/scan-processors-result.json",
  feeConfirm: INPUT.phase2FeeConfirm,
  feeProbe: "phase2/fee-resolution/xlayer-fee-probe-result.json",
  netlist: "phase2/and-circuit-netlist.json",
  countProbe: "phase2/alternatives/count-probe-result.json",
  phase3Capsule: INPUT.phase3Capsule,
  phase3Exit: INPUT.phase3Exit,
  phase3Constants: "phase3/src/constants.ts",
  tokenChase: "phase2/token-chase/TOKEN-CHASE.md",
  feeResolution: "phase2/fee-resolution/FEE-RESOLUTION.md",
  publishDoc: "phase2/publish/PUBLISH.md",
  transistorsProbeJs: "phase2/publish/probe-transistors-xlayer.mjs",
  simulateTapeoutDarwinJs: "phase2/create-processor/simulate-tapeout-darwin.mjs",
  decodeCreateCpu: "phase2/create-processor/decode-createcpu-tx-result.json",
  probeNewProcessor: "phase2/create-processor/probe-new-processor-result.json",
  simulateCreateCpu: "phase2/create-processor/simulate-createcpu-result.json",
  verifyCandidateResult: "phase2/token-chase/verify-candidate-addresses-result.json",
  transistorsGetterProbe: "phase2/token-chase/transistors-getter-probe-result.json",
  bytecodeScan: "phase2/token-chase/bytecode-scan-result.json",
  findMintLogs: "phase2/token-chase/find-mint-logs-result.json",
  bemOverrideTest: "phase2/token-chase/bem-override-test-result.json",
  burnProbe: "phase2/fee-resolution/xlayer-transistor-burn-probe-result.json",
  phase1TruthTable: "phase1/xlayer-onchain-truth-table.json",
  phase1CircuitNote: INPUT.phase1CircuitNote,
  handoff: INPUT.handoff,
  tap21: INPUT.tap21,
  waiver: INPUT.waiverRecord,
  hashingSpec: INPUT.hashingSpec,
  vendored: INPUT.vendoredCanonicalization,
  recheck: INPUT.rpcRecheck,
  proofLatest: INPUT.proofLatest,
  sourcify: INPUT.sourcifyRecheck,
  gate: OUTPUT.gate,
  proof: OUTPUT.proofAvailability,
  commitment: OUTPUT.capsuleReceipt,
  hashing: OUTPUT.hashingAnalysis
} as const;

/** Values this file cites directly. Each one is located in its cited files at build time, and checked again on verification. */
const VALUE = {
  tapekitPin: "0xb41c1e7602eb5734be2430b72178ccb814a5293d",
  publishWallet: "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46",
  bemToken: "0x60e62efa9405d6873c5deabd4e6cc91c25363952",
  transistors: "0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D",
  bnbFactory: "0xa68cCF4931d98ad0A4BE15eE40542eDc0DEc6422",
  deadProbe: "0x000000000000000000000000000000000000dEaD",
  darwinCreator: "0x0b1867f2f78adbc77d6efedb58d7a46533d5484c",
  createCpuTx: "0xe752fd38fd3a7bfb39578382ee8f87c511c481ece6fce53041eb349d90c5ca79",
  netlist: "0x0000000200000300000004000004",
  tapeoutFeeWei: "1300000000000000",
  historicalBlock: 75368047
} as const;

export interface FileEntry extends FileDigest {
  path: string;
  group: Group;
  status: "verified";
}

export interface SourceCite {
  path: string;
  needle: string;
  lines: number[];
}

export interface Artifact {
  id: string;
  kind: string;
  value: string;
  block: number | null;
  status: Status;
  basis: string;
  sources: SourceCite[];
}

export interface BlockEntry {
  number: number;
  hex: string;
  status: Status;
  role: string;
  sources: SourceCite[];
}

export interface PublicationBlocker {
  id: "B1" | "B2" | "B3";
  title: string;
  status: "blocked";
  chain: string;
  token: string | null;
  amount: string;
  recipient: string | null;
  call: string | null;
  holder: string;
  unblockedBy: string;
  sources: SourceCite[];
}

/** One address-shaped or 32-byte hex value in the Phase 0 to 3 files: every occurrence counted, with its files and its status. */
export interface IdentifierEntry {
  value: string;
  occurrences: number;
  files: Array<{ path: string; count: number }>;
  artifacts: string[];
  status: Status;
  basis: string;
}

export interface PhaseExitSummary {
  phase: "1" | "2" | "3";
  path: string;
  rows: number;
  byStatus: Record<string, number>;
  notPass: Array<{ criterion: number; status: string; text: string }>;
}

export interface Finding {
  id: string;
  title: string;
  status: Status;
  statement: string;
  sources: SourceCite[];
  emptyFiles: Array<{ path: string; bytes: number }>;
}

export interface NodeModulesEntry {
  directory: string;
  host: string;
  hostPackageJson: (FileDigest & { path: string }) | null;
  hostPackageLock: (FileDigest & { path: string }) | null;
}

export interface Phase4Results {
  gate: {
    file: string;
    result: string;
    neverPass: boolean;
    checks: number;
    byResult: Record<string, number>;
    notCountedInWaived: string[];
    mismatches: string[];
  };
  proof: {
    file: string;
    pinnedBlock: number;
    pinnedBlockHex: string;
    proofAttempts: number;
    proofsServed: number;
    latestObservation: string;
    latestVerifiedBlocks: number[];
  };
  commitment: {
    file: string;
    commitmentDigest: string;
    objectRoot: string;
    capsuleRoot: string;
    asOfIso: string;
    decision: string;
    replayOverall: string;
    externalPinPublished: boolean;
  };
  hashing: {
    file: string;
    payloadShapes: number;
    vendoredReproducesRecordedRoots: boolean;
    specListedReproducesRecordedRoots: boolean;
  };
}

export interface DeploymentManifest {
  schemaVersion: typeof MANIFEST_SCHEMA;
  label: string;
  scope: string;
  generatedBy: string;
  verifyWith: string;
  statusRules: typeof STATUS_RULES;
  fileStatusNote: string;
  counts: {
    files: Record<Group, number>;
    artifacts: Record<Status, number>;
    blocks: number;
    citedTexts: number;
    addresses: Record<Status, number>;
    hashes: Record<Status, number>;
  };
  rpcEndpoints: Array<{ name: string; operator: string; host: string }>;
  publicationBlockers: PublicationBlocker[];
  artifacts: Artifact[];
  blocks: BlockEntry[];
  addressIndex: IdentifierEntry[];
  hashIndex: IdentifierEntry[];
  phaseExits: PhaseExitSummary[];
  findings: Finding[];
  phase4Results: Phase4Results;
  notChecked: string[];
  excluded: Array<{ name: string; directory: string; present: boolean; opened: false; reason: string }>;
  nodeModules: NodeModulesEntry[];
  files: FileEntry[];
}

export interface ManifestCheck {
  id: string;
  result: "PASS" | "FAIL";
  detail: string;
}

export interface ManifestOutcome {
  checks: ManifestCheck[];
  failures: ManifestCheck[];
}

function asJson(value: unknown): Json {
  return (value ?? {}) as Json;
}

function expectSame(label: string, actual: string, expected: string): void {
  if (actual.toLowerCase() !== expected.toLowerCase()) {
    throw new Error(`${label}: recorded ${actual}, expected ${expected}`);
  }
}

/** The lines of a cited file that contain the needle (case-insensitive). Empty when the file or the text is absent. */
function locate(path: string, needle: string): number[] {
  const absolute = repoPath(path);
  return existsSync(absolute) ? linesOf(readText(absolute), needle) : [];
}

/** A citation and the lines it occupies now. An empty list is reported by requireCited. */
function cite(path: string, needle: string): SourceCite {
  return { path, needle, lines: locate(path, needle) };
}

/** Throws one error that names every citation whose text or file is missing, so a build reports them all at once. */
function requireCited(sources: readonly SourceCite[]): void {
  const missing = sources.filter((source) => source.lines.length === 0);
  if (missing.length > 0) {
    const list = missing.map((source) => `  ${source.path}: "${source.needle}"`).join("\n");
    throw new Error(`${missing.length} cited text(s) not found:\n${list}`);
  }
}

/** Why a recorded citation no longer matches, or null when it still matches. */
function citeProblem(source: SourceCite, listed: ReadonlySet<string>): string | null {
  if (!listed.has(source.path)) {
    return `${source.path} is not listed under files`;
  }
  if (!existsSync(repoPath(source.path))) {
    return `${source.path} does not exist`;
  }
  const lines = locate(source.path, source.needle);
  if (JSON.stringify(lines) !== JSON.stringify(source.lines)) {
    return `"${source.needle}" is at lines ${lines.join(", ") || "none"} now, recorded ${source.lines.join(", ")}`;
  }
  return null;
}

interface Listing {
  byGroup: Record<Group, string[]>;
  nodeModules: string[];
}

/** Regular files under a directory, sorted, without node_modules and without the key file. */
function listTree(dirRel: string, out: string[]): void {
  const entries = readdirSync(join(REPO_ROOT, dirRel), { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const rel = `${dirRel}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") {
        listTree(rel, out);
      }
    } else if (entry.isFile()) {
      if (rel !== KEY_PATH) {
        out.push(rel);
      }
    } else {
      throw new Error(`not a regular file or directory: ${rel}`);
    }
  }
}

/** Every node_modules directory in the repository. Their contents are not hashed file by file. */
function findNodeModules(dirRel: string, out: string[]): void {
  const absolute = dirRel === "" ? REPO_ROOT : join(REPO_ROOT, dirRel);
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === ".git") {
      continue;
    }
    const rel = dirRel === "" ? entry.name : `${dirRel}/${entry.name}`;
    if (entry.name === "node_modules") {
      out.push(rel);
    } else {
      findNodeModules(rel, out);
    }
  }
}

function listGroups(): Listing {
  const byGroup = {} as Record<Group, string[]>;
  for (const phase of ["phase0", "phase1", "phase2", "phase3"] as const) {
    const out: string[] = [];
    listTree(phase, out);
    byGroup[phase] = out;
  }
  byGroup.prompt = readdirSync(REPO_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^phase\d.*\.md$/.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  byGroup.input = [...INPUT_FILES];
  const phase4: string[] = [];
  listTree("phase4", phase4);
  byGroup.phase4 = phase4.filter((path) => !SELF_PATHS.has(path));
  const nodeModules: string[] = [];
  findNodeModules("", nodeModules);
  return { byGroup, nodeModules: nodeModules.sort() };
}

function countsByGroup(files: readonly FileEntry[]): Record<Group, number> {
  const counts = Object.fromEntries(GROUPS.map((group) => [group, 0])) as Record<Group, number>;
  for (const file of files) {
    counts[file.group] += 1;
  }
  return counts;
}

function countsByStatus(statuses: readonly Status[]): Record<Status, number> {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0])) as Record<Status, number>;
  for (const status of statuses) {
    counts[status] += 1;
  }
  return counts;
}

interface Recorded {
  recheckAt: string;
  pinnedBlock: number;
  proofPinnedBlock: number;
  pinnedProofsServed: number;
  pinnedProofAttempts: number;
  latestBlock: number;
  latestBlocks: number[];
  latestWindow: string;
  latestServedBy: string[];
  implementation: string;
  owner: string;
  sealed: boolean;
  siteStoreImplementation: string;
  processorCodeHash: string;
  circuitBeacon: string;
  beaconCodeHash: string;
  circuitImplementation: string;
  historicalBeforeUpgrade: string;
  deployReceipt: ReceiptFields;
  upgradeReceipt: ReceiptFields;
  upgradeLogTx: string;
  upgradeLogImplementation: string;
  rpcEndpoints: Array<{ name: string; operator: string; host: string }>;
  transistorsAt: string;
  sweepAt: string;
  bemProbeBlock: string;
  darwinBlock: string;
  waiver: Json;
  gateResult: string;
}

function agreed(read: AgreedRead, label: string): string {
  const value = agreedValue(read);
  if (value === null) {
    throw new Error(`${label}: no value agreed by two operators in the recheck`);
  }
  return value;
}

function readRecorded(): Recorded {
  const recheck = loadRecheck(repoPath(P.recheck));
  const reads = recheck.reads;
  const proof = readJson<ProofAvailabilityReceipt>(repoPath(P.proof));
  const latestBlocks = proof.latestObservation.verifiedBlocks;
  const latestBlock = latestBlocks[0];
  if (latestBlock === undefined) {
    throw new Error("no latest-tag proof verified against an agreed header: the manifest cannot state that item");
  }
  const logs = JSON.parse(agreed(reads.upgradedLogs, "Upgraded logs")) as unknown;
  if (!Array.isArray(logs) || !Array.isArray(logs[0])) {
    throw new Error("Upgraded logs: unexpected shape");
  }
  const [, logTx, logWord] = logs[0] as unknown[];
  const historical = reads.historical.find((item) => item.block === VALUE.historicalBlock);
  if (historical === undefined) {
    throw new Error(`no recorded read at block ${VALUE.historicalBlock}`);
  }
  return {
    recheckAt: recheck.runAt,
    pinnedBlock: recheck.pinned.block,
    proofPinnedBlock: proof.pinnedBlock.number,
    pinnedProofsServed: proof.pinnedBlock.proofsServed,
    pinnedProofAttempts: proof.pinnedBlock.proofAttempts,
    latestBlock,
    latestBlocks,
    latestWindow: `${proof.latestObservation.window.from} to ${proof.latestObservation.window.to}`,
    latestServedBy: proof.latestObservation.servedBy,
    implementation: addressOfWord(agreed(reads.factoryImplementationSlot, "factory implementation slot")),
    owner: addressOfWord(agreed(reads.factoryOwner, "factory owner")),
    sealed: wordValue(agreed(reads.factoryIsSealed, "factory isSealed")) !== 0n,
    siteStoreImplementation: addressOfWord(agreed(reads.siteStoreImplementationSlot, "site store implementation slot")),
    processorCodeHash: agreed(reads.processorCodeHash, "processor code hash"),
    circuitBeacon: addressOfWord(agreed(reads.processorBeaconSlot, "processor beacon slot")),
    beaconCodeHash: agreed(reads.beaconCodeHash, "beacon code hash"),
    circuitImplementation: addressOfWord(agreed(reads.beaconImplementationSlot1, "beacon implementation slot 1")),
    historicalBeforeUpgrade: addressOfWord(agreed(historical.factoryImplementationSlot, `slot at block ${VALUE.historicalBlock}`)),
    deployReceipt: parseReceiptValue(agreed(reads.deployReceipt, "deploy receipt")),
    upgradeReceipt: parseReceiptValue(agreed(reads.upgradeReceipt, "upgrade receipt")),
    upgradeLogTx: String(logTx),
    upgradeLogImplementation: addressOfWord(String(logWord)),
    rpcEndpoints: recheck.endpoints.map((endpoint) => ({ name: endpoint.name, operator: endpoint.operator, host: endpoint.host })),
    transistorsAt: String(readJson<Json>(repoPath(P.transistorsProbe)).at),
    sweepAt: String(readJson<Json>(repoPath(P.sweep)).at),
    bemProbeBlock: String(readJson<Json>(repoPath(P.bemProbe)).block),
    darwinBlock: String(readJson<Json>(repoPath(P.darwin)).block),
    waiver: readJson<Json>(repoPath(P.waiver)),
    gateResult: String(readJson<Json>(repoPath(P.gate)).result)
  };
}

/** Recorded values must match the values this manifest states. A mismatch stops the build. */
function checkRecorded(rec: Recorded): void {
  if (rec.proofPinnedBlock !== rec.pinnedBlock) {
    throw new Error(`proof receipt pins block ${rec.proofPinnedBlock}, but the recheck pins block ${rec.pinnedBlock}`);
  }
  expectSame("factory owner", rec.owner, ADDRESS.factoryOwnerSafe);
  expectSame("site store implementation", rec.siteStoreImplementation, TAP21_PINS.siteStoreImplementation);
  expectSame("processor code hash", rec.processorCodeHash, TAP21_PINS.processorCodeHash);
  expectSame("circuit beacon", rec.circuitBeacon, TAP21_PINS.circuitBeacon);
  expectSame("beacon code hash", rec.beaconCodeHash, TAP21_PINS.beaconCodeHash);
  expectSame("circuit implementation", rec.circuitImplementation, TAP21_PINS.circuitImplementation);
  expectSame("slot at block 75368047", rec.historicalBeforeUpgrade, VALUE.tapekitPin);
  expectSame("upgrade log transaction", rec.upgradeLogTx, TX.factoryUpgrade);
  expectSame("upgrade log implementation", rec.upgradeLogImplementation, rec.implementation);
  if (rec.deployReceipt.status !== 1 || parseInt(rec.deployReceipt.blockHex, 16) !== BLOCK.factoryDeploy) {
    throw new Error("deploy receipt: not status 1 at the recorded block");
  }
  if (rec.upgradeReceipt.status !== 1 || parseInt(rec.upgradeReceipt.blockHex, 16) !== BLOCK.factoryUpgrade) {
    throw new Error("upgrade receipt: not status 1 at the recorded block");
  }
  if (rec.bemProbeBlock !== String(BLOCK.phase2Bem) || rec.darwinBlock !== String(BLOCK.phase2Darwin)) {
    throw new Error("probe blocks differ from the blocks this manifest cites");
  }
}

interface Draft {
  id: string;
  kind: string;
  value: string;
  block: number | null;
  status: Status;
  basis: string;
  cites: Array<[string, string]>;
}

function artifactDrafts(rec: Recorded): Draft[] {
  const pinned = rec.pinnedBlock;
  const user = asJson(rec.waiver.userWaiver);
  const waiverBasis = `waiver decided ${String(user.decidedOn)} by ${String(user.decidedBy)}`;
  return [
    {
      id: "factory-proxy",
      kind: "contract",
      value: ADDRESS.factoryProxy,
      block: pinned,
      status: "verified",
      basis: `Factory proxy. Its implementation slot and owner were read at block ${pinned} and agreed by two operators.`,
      cites: [
        [P.phase0, ADDRESS.factoryProxy],
        [P.phase2Blockers, ADDRESS.factoryProxy],
        [P.recheck, ADDRESS.factoryProxy]
      ]
    },
    {
      id: "factory-implementation-live",
      kind: "contract",
      value: rec.implementation,
      block: pinned,
      status: "verified",
      basis: `Live implementation in the EIP-1967 slot at block ${pinned}, agreed by two operators. This is the value read, not a provenance result: see factory-implementation-provenance.`,
      cites: [
        [P.phase0, rec.implementation],
        [P.phase1Capsule, rec.implementation],
        [P.phase3Capsule, rec.implementation],
        [P.phase3Constants, rec.implementation],
        [P.recheck, rec.implementation]
      ]
    },
    {
      id: "factory-implementation-provenance",
      kind: "waiver",
      value: "not established: no first-party record binds this implementation",
      block: null,
      status: "waived",
      basis: `Gate result ${rec.gateResult} (never PASS). Scope: the X Layer factory implementation ${rec.implementation}. Waived checks: factoryImplementationSourceVerification, factoryInitializerNumericSemantics. ${waiverBasis}.`,
      cites: [
        [P.waiver, "factoryImplementationSourceVerification"],
        [P.waiver, "factoryInitializerNumericSemantics"],
        [P.phase0, "**`WAIVED`, not `PASS`**"],
        [P.gate, '"result": "WAIVED"']
      ]
    },
    {
      id: "factory-owner-safe",
      kind: "address",
      value: ADDRESS.factoryOwnerSafe,
      block: pinned,
      status: "verified",
      basis: `Owner read at block ${pinned} and agreed by two operators. The waiver record names it a 3-of-5 Safe; its signers are not verified here.`,
      cites: [
        [P.phase0, ADDRESS.factoryOwnerSafe],
        [P.waiver, ADDRESS.factoryOwnerSafe]
      ]
    },
    {
      id: "factory-sealed",
      kind: "value",
      value: rec.sealed ? "isSealed() = 1 (sealed)" : "isSealed() = 0 (not sealed)",
      block: pinned,
      status: rec.sealed ? "verified" : "blocked",
      basis: rec.sealed
        ? `Sealed at block ${pinned}.`
        : `Not sealed at block ${pinned}, so the owner Safe can change the implementation again. Publication Blocker 3. The waiver accepts this risk for provenance only; it does not unblock publication.`,
      cites: [
        [P.phase2Blockers, "Factory / processor not sealed"],
        [P.phase2Blockers, "isSealed() == 0"],
        [P.waiver, "factory is not sealed"]
      ]
    },
    {
      id: "factory-deploy-transaction",
      kind: "transaction",
      value: TX.factoryDeploy,
      block: BLOCK.factoryDeploy,
      status: "verified",
      basis: `Receipt status 1 at block ${BLOCK.factoryDeploy}, read in Phase 4. A contract creation: the created address is not recorded.`,
      cites: [[P.waiver, TX.factoryDeploy]]
    },
    {
      id: "factory-upgrade-transaction",
      kind: "transaction",
      value: TX.factoryUpgrade,
      block: BLOCK.factoryUpgrade,
      status: "verified",
      basis: `Receipt status 1 at block ${BLOCK.factoryUpgrade}, sent to the owner Safe. Its Upgraded event names the live implementation (read in Phase 4). Initializer selector and numeric arguments: see waiver-initializer-numeric-semantics.`,
      cites: [
        [P.waiver, TX.factoryUpgrade],
        [P.phase0, String(BLOCK.factoryUpgrade)]
      ]
    },
    {
      id: "factory-implementation-before-upgrade",
      kind: "address",
      value: rec.historicalBeforeUpgrade,
      block: VALUE.historicalBlock,
      status: "verified",
      basis: `Historical read at block ${VALUE.historicalBlock}, the block before the upgrade. It equals the TapeKit pin, not the live implementation.`,
      cites: [
        [P.recheck, String(VALUE.historicalBlock)],
        [P.waiver, VALUE.tapekitPin]
      ]
    },
    {
      id: "tapekit-pin",
      kind: "pin",
      value: VALUE.tapekitPin,
      block: pinned,
      status: "blocked",
      basis: `MISMATCH: the live implementation at block ${pinned} is ${rec.implementation}, not this pin. TapeKit's config pins the implementation that block ${BLOCK.factoryUpgrade} replaced. Its mainnet test is recorded in the waiver record and was not run here.`,
      cites: [
        [P.waiver, VALUE.tapekitPin],
        [P.phase0, "0xb41c1e76"]
      ]
    },
    {
      id: "tap21-factory-pin",
      kind: "pin",
      value: TAP21_PINS.factoryImplementation,
      block: pinned,
      status: "blocked",
      basis: `MISMATCH: TAP-21 pins this value for X Layer. The live implementation at block ${pinned} is ${rec.implementation}. TAP-21 is a Draft, and its pin was the implementation at block ${BLOCK.tap21Historical}.`,
      cites: [
        [P.tap21, TAP21_PINS.factoryImplementation],
        [P.waiver, "0x74956236"]
      ]
    },
    {
      id: "site-store-implementation-pin",
      kind: "pin",
      value: TAP21_PINS.siteStoreImplementation,
      block: pinned,
      status: "verified",
      basis: `Implementation slot of the site store proxy, read at block ${pinned}. Equal to the TAP-21 pin.`,
      cites: [
        [P.tap21, TAP21_PINS.siteStoreImplementation],
        [P.waiver, "0xa85c4143"]
      ]
    },
    {
      id: "site-store-proxy",
      kind: "contract",
      value: ADDRESS.siteStoreProxy,
      block: pinned,
      status: "verified",
      basis: `Its implementation slot was read at block ${pinned} and returns the TAP-21 site store implementation.`,
      cites: [[P.tap21, ADDRESS.siteStoreProxy]]
    },
    {
      id: "evaluation-processor",
      kind: "contract",
      value: ADDRESS.evalProcessor,
      block: pinned,
      status: "verified",
      basis: `Exists at block ${pinned}. Its code hash equals the TAP-21 processor code hash (processor-code-hash). Its behavior is a separate item.`,
      cites: [
        [P.phase2Blockers, ADDRESS.evalProcessor],
        [P.phase1Exit, ADDRESS.evalProcessor]
      ]
    },
    {
      id: "evaluation-processor-behavior",
      kind: "value",
      value: "XOR: input 0x01 gives output 0x01 (recorded read)",
      block: BLOCK.phase1Read,
      status: "blocked",
      basis: "Phase 1 criterion 8 is FAIL: the deployed circuit is XOR, not the AND model. Phase 4 does not change this. Publication of the AND circuit runs through this processor (Blocker 2).",
      cites: [
        [P.phase1Exit, "Deployed circuit matches local AND model"],
        [P.phase1Read, String(BLOCK.phase1Read)]
      ]
    },
    {
      id: "processor-code-hash",
      kind: "digest",
      value: TAP21_PINS.processorCodeHash,
      block: pinned,
      status: "verified",
      basis: `Code hash of the evaluation processor read at block ${pinned}, equal to the TAP-21 value.`,
      cites: [
        [P.tap21, TAP21_PINS.processorCodeHash],
        [P.recheck, rec.processorCodeHash]
      ]
    },
    {
      id: "circuit-beacon",
      kind: "contract",
      value: TAP21_PINS.circuitBeacon,
      block: pinned,
      status: "verified",
      basis: `The processor's beacon slot points here at block ${pinned}. Equal to the TAP-21 pin.`,
      cites: [[P.tap21, TAP21_PINS.circuitBeacon]]
    },
    {
      id: "beacon-code-hash",
      kind: "digest",
      value: TAP21_PINS.beaconCodeHash,
      block: pinned,
      status: "verified",
      basis: `Code hash of the circuit beacon read at block ${pinned}, equal to the TAP-21 value.`,
      cites: [
        [P.tap21, TAP21_PINS.beaconCodeHash],
        [P.recheck, rec.beaconCodeHash]
      ]
    },
    {
      id: "circuit-implementation",
      kind: "contract",
      value: TAP21_PINS.circuitImplementation,
      block: pinned,
      status: "verified",
      basis: `Implementation slot 1 of the circuit beacon, read at block ${pinned}. Equal to the TAP-21 pin.`,
      cites: [
        [P.tap21, TAP21_PINS.circuitImplementation],
        [P.feeProbe, TAP21_PINS.circuitImplementation]
      ]
    },
    {
      id: "phase1-container",
      kind: "contract",
      value: ADDRESS.phase1Container,
      block: null,
      status: "blocked",
      basis: "Not opened. The waiver record lists containerOpened as NOT_IMPLEMENTED and does not cover it.",
      cites: [
        [P.phase1Exit, ADDRESS.phase1Container],
        [P.phase1Capsule, ADDRESS.phase1Container],
        [P.waiver, "containerOpened"]
      ]
    },
    {
      id: "transistors-erc1155",
      kind: "contract",
      value: VALUE.transistors,
      block: null,
      status: "verified",
      basis: `supplyCap and minted both read as 100000 at ${rec.transistorsAt} (no block recorded). Id 0 cannot be minted, so publication needs existing tokens.`,
      cites: [
        [P.phase2Blockers, VALUE.transistors],
        [P.transistorsProbe, VALUE.transistors],
        [P.phase3Constants, VALUE.transistors]
      ]
    },
    {
      id: "bem-token",
      kind: "contract",
      value: VALUE.bemToken,
      block: BLOCK.phase2Bem,
      status: "verified",
      basis: `BEM token for Blocker 1. Balances were read at block ${rec.bemProbeBlock}.`,
      cites: [
        [P.phase2Blockers, VALUE.bemToken],
        [P.bemJs, VALUE.bemToken]
      ]
    },
    {
      id: "deployer",
      kind: "address",
      value: ADDRESS.deployer,
      block: BLOCK.phase2Bem,
      status: "verified",
      basis: `Holds 41764512395 base units of BEM (417.64512395 BEM) at block ${rec.bemProbeBlock}, and 99989 of Transistors id 0 (probe read at ${rec.sweepAt}). Holder for Blockers 1 and 2.`,
      cites: [
        [P.phase2Blockers, ADDRESS.deployer],
        [P.bemJs, ADDRESS.deployer],
        [P.bemProbe, '"baseUnits": "41764512395"'],
        [P.sweep, '"deployer_id0": "99989"']
      ]
    },
    {
      id: "publish-wallet",
      kind: "address",
      value: VALUE.publishWallet,
      block: BLOCK.phase2Bem,
      status: "verified",
      basis: `Recipient for Blockers 1 and 2. Holds 0 BEM at block ${rec.bemProbeBlock}. The address is taken from phase2/publish/wallet-address.json; the key file was not opened, so its derivation is not verified here.`,
      cites: [
        [P.wallet, VALUE.publishWallet],
        [P.phase2Blockers, VALUE.publishWallet]
      ]
    },
    {
      id: "dead-probe-address",
      kind: "address",
      value: VALUE.deadProbe,
      block: BLOCK.phase2Bem,
      status: "verified",
      basis: `Probe address. Its BEM balance was 88100000 base units (0.881 BEM) at block ${rec.bemProbeBlock}. Observed only: it is not a holder for either blocker.`,
      cites: [
        [P.bemJs, VALUE.deadProbe],
        [P.bemProbe, '"baseUnits": "88100000"']
      ]
    },
    {
      id: "darwin-creator",
      kind: "address",
      value: VALUE.darwinCreator,
      block: BLOCK.createCpu,
      status: "verified",
      basis: `Sender of the createCPU transaction recorded by the Phase 2 factory probe (block ${BLOCK.createCpu}), and the creator in the Darwin simulation.`,
      cites: [
        [P.factoryProbe, VALUE.darwinCreator],
        [P.darwinJs, VALUE.darwinCreator]
      ]
    },
    {
      id: "create-cpu-transaction",
      kind: "transaction",
      value: VALUE.createCpuTx,
      block: BLOCK.createCpu,
      status: "verified",
      basis: `createCPU call from the Darwin creator to the factory proxy at block ${BLOCK.createCpu}, recorded by the Phase 2 factory probe (read only).`,
      cites: [
        [P.factoryProbe, VALUE.createCpuTx],
        [P.createProcessor, VALUE.createCpuTx]
      ]
    },
    {
      id: "and-netlist",
      kind: "netlist",
      value: VALUE.netlist,
      block: null,
      status: "verified",
      basis: "Netlist of the 2-NAND AND circuit. Phase 3 replay checks the program netlist (program:netlist-hex).",
      cites: [
        [P.netlist, VALUE.netlist],
        [P.phase3Capsule, VALUE.netlist]
      ]
    },
    {
      id: "tapeout-simulation-circuit-107",
      kind: "simulation",
      value: "circuit id 107 (next id 106); not published",
      block: BLOCK.phase2Final,
      status: "simulated",
      basis: `eth_call dry run at block ${BLOCK.phase2Final}: ok, returnedCircuitId 107, gas 235461. Not broadcast; the capsule records published false.`,
      cites: [
        [P.finalCosts, String(BLOCK.phase2Final)],
        [P.phase3Capsule, String(BLOCK.phase2Final)]
      ]
    },
    {
      id: "tapeout-fee",
      kind: "fee",
      value: `${VALUE.tapeoutFeeWei} wei (0.0013 OKB)`,
      block: BLOCK.feeConfirm,
      status: "simulated",
      basis: `TAPEOUT_FEE found through selector 0xadfb2b69 and confirmed only by dry runs (block ${BLOCK.feeConfirm}). Not paid.`,
      cites: [
        [P.finalCostsJs, VALUE.tapeoutFeeWei],
        [P.feeConfirm, VALUE.tapeoutFeeWei],
        [P.phase2Blockers, "0.0013 OKB"]
      ]
    },
    {
      id: "darwin-tapeout-simulation",
      kind: "simulation",
      value: "returns circuit id 11 (0x0b)",
      block: BLOCK.phase2Darwin,
      status: "simulated",
      basis: `eth_call dry run at block ${BLOCK.phase2Darwin} with the transistor balance override: ok, returns 0x0b (11). Not published.`,
      cites: [
        [P.darwin, '"block": "77375912"'],
        [P.darwin, "0x000000000000000000000000000000000000000000000000000000000000000b"]
      ]
    },
    {
      id: "darwin-circuit-id",
      kind: "value",
      value: "circuit id 10 in CREATE-PROCESSOR.md; 11 in the recorded result",
      block: null,
      status: "blocked",
      basis: "Open (PHASE3-EXIT row 38). Phase 4 cannot resolve it from the recorded dry runs. No Phase 4 claim uses the Darwin id.",
      cites: [
        [P.createProcessor, "returning `circuitId = 10`"],
        [P.darwinJs, "returning circuit id 10"],
        [P.phase3Exit, "Darwin circuit id"]
      ]
    },
    {
      id: "blocker-1-bem",
      kind: "blocker",
      value: "11000000 base units = 0.11 BEM to the publish wallet",
      block: null,
      status: "blocked",
      basis: "Publication Blocker 1. See publicationBlockers for the call and the holder.",
      cites: [
        [P.phase2Blockers, "11,000,000"],
        [P.phase2Blockers, VALUE.publishWallet]
      ]
    },
    {
      id: "blocker-2-transistors-id0",
      kind: "blocker",
      value: "2 of Transistors token id 0 to the publish wallet",
      block: null,
      status: "blocked",
      basis: "Publication Blocker 2. See publicationBlockers for the call and the holder.",
      cites: [
        [P.phase2Blockers, "exactly 2 of token id"],
        [P.phase2Blockers, "safeTransferFrom(<holder>"]
      ]
    },
    {
      id: "pinned-block-proof-availability",
      kind: "proof",
      value: `${rec.pinnedProofsServed} of ${rec.pinnedProofAttempts} eth_getProof attempts served at block ${pinned}`,
      block: pinned,
      status: "blocked",
      basis: "Proof-unavailable under TAP-21 section 8.2. No read at the pinned block is proof-verified, and none is claimed.",
      cites: [
        [P.proof, "proof-unavailable"],
        [P.proof, '"proofsServed": 0']
      ]
    },
    {
      id: "latest-tag-proof-observation",
      kind: "proof",
      value: `verified at the agreed header, block ${rec.latestBlocks.join(", ")} (served by ${rec.latestServedBy.join(", ")})`,
      block: rec.latestBlock,
      status: "verified",
      basis: `Window ${rec.latestWindow}. Not the pinned block, and not a proof for block ${pinned}.`,
      cites: [
        [P.proof, "verified-at-agreed-header"],
        [P.proofLatest, String(rec.latestBlock)]
      ]
    },
    {
      id: "waiver-sourcify-gap",
      kind: "waiver",
      value: "no Sourcify full or partial match for the factory implementation",
      block: null,
      status: "waived",
      basis: `Accepted under the waiver record (factoryImplementationSourceVerification). ${waiverBasis}.`,
      cites: [
        [P.waiver, "factoryImplementationSourceVerification"],
        [P.sourcify, "full-match-metadata"]
      ]
    },
    {
      id: "waiver-initializer-numeric-semantics",
      kind: "waiver",
      value: "numeric arguments of initializeV2 have no established meaning",
      block: BLOCK.factoryUpgrade,
      status: "waived",
      basis: `Accepted under the waiver record (factoryInitializerNumericSemantics). ${waiverBasis}.`,
      cites: [[P.waiver, "factoryInitializerNumericSemantics"]]
    },
    {
      id: "waiver-legal-notice-v2",
      kind: "waiver",
      value: "official site says v2.0 is not deployed, which conflicts with the live upgrade",
      block: null,
      status: "waived",
      basis: `Accepted under the waiver record (acceptedRisks). ${waiverBasis}.`,
      cites: [[P.waiver, "official site says v2.0 is not deployed"]]
    },
    {
      id: "factory-implementation-compatibility",
      kind: "value",
      value: "BLOCKED as recorded; not covered by the waiver",
      block: null,
      status: "blocked",
      basis: "The waiver record lists factoryImplementationCompatibility under notCoveredByWaiver. The gate records it as BLOCKED and does not count it in the WAIVED result (decision for the user).",
      cites: [[P.waiver, "factoryImplementationCompatibility"]]
    },
    {
      id: "overall-feasibility-gate",
      kind: "value",
      value: "BLOCKED as recorded",
      block: null,
      status: "blocked",
      basis: "The waiver record keeps overallFeasibilityGate BLOCKED. No Phase 4 result changes it.",
      cites: [[P.waiver, "overallFeasibilityGate"]]
    },
    {
      id: "phase1-object-root",
      kind: "root",
      value: "0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd",
      block: null,
      status: "verified",
      basis: "Phase 1 synthetic object root. Phase 3 replay recomputes it (subject:object-root PASS), and Phase 4 recomputes it for the commitment.",
      cites: [
        [P.phase1Capsule, "0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd"],
        [P.phase3Capsule, "0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd"]
      ]
    },
    {
      id: "phase1-evidence-root",
      kind: "root",
      value: "0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a",
      block: null,
      status: "verified",
      basis: "Phase 1 evidence root. Phase 3 replay recomputes it (subject:evidence-root PASS).",
      cites: [
        [P.phase1Capsule, "0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a"],
        [P.phase3Capsule, "0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a"]
      ]
    },
    {
      id: "phase1-capsule-root",
      kind: "root",
      value: "0x34e63f94f231724c12980926548d8c87a8069acf426e4a161ca1a08ffb5d0f1a",
      block: null,
      status: "verified",
      basis: "Phase 1 capsule root. Phase 4 recomputed it with the Phase 1 formula (phase1/capsule-record.ts lines 132 and 133) and it matches.",
      cites: [
        [P.phase1Capsule, "0x34e63f94f231724c12980926548d8c87a8069acf426e4a161ca1a08ffb5d0f1a"],
        [P.phase1Record, "phase1:capsule-record:v1"]
      ]
    },
    {
      id: "phase3-capsule-root",
      kind: "root",
      value: "0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9",
      block: null,
      status: "verified",
      basis: "Phase 3 capsule root. Phase 4 recomputed it (capsule without integrity, Phase 3 domain) and it matches the recorded value and the Phase 3 replay.",
      cites: [
        [P.phase3Capsule, "0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9"],
        [P.commitment, "0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9"]
      ]
    },
    {
      id: "phase3-decision",
      kind: "value",
      value: "BLOCK",
      block: BLOCK.phase2Final,
      status: "verified",
      basis: "Policy decision in the Phase 3 capsule. The local evaluation matches it (matchesPolicyDecision true), and the decision receipt re-derives (policy:decision-receipt PASS).",
      cites: [
        [P.phase3Capsule, '"decision": "BLOCK"'],
        [P.phase3Capsule, '"matchesPolicyDecision": true']
      ]
    },
    {
      id: "phase3-decision-receipt-hash",
      kind: "digest",
      value: "0xe147e24bcc25e9e2baf960574598fbac780497d5d56787fcaa5079b07de5b9df",
      block: null,
      status: "verified",
      basis: "Decision receipt hash. The Phase 3 replay re-derives it (policy:decision-receipt PASS).",
      cites: [[P.phase3Capsule, "0xe147e24bcc25e9e2baf960574598fbac780497d5d56787fcaa5079b07de5b9df"]]
    },
    {
      id: "phase3-verification-receipt",
      kind: "digest",
      value: "0x87065c4696f023fe2d07740ee930c8f37952e4608f9d1438010490f8c0d50bdb (overallStatus FAIL)",
      block: null,
      status: "blocked",
      basis: "Recorded verifier output: overallStatus FAIL, because NAV evidence is 60 days old. Replay does not re-run the verifier. The BLOCK decision agrees with this FAIL.",
      cites: [
        [P.phase3Capsule, "0x87065c4696f023fe2d07740ee930c8f37952e4608f9d1438010490f8c0d50bdb"],
        [P.phase3Capsule, '"overallStatus": "FAIL"'],
        [P.phase3Capsule, "NAV evidence is 60 days old"]
      ]
    },
    {
      id: "phase3-snapshot",
      kind: "value",
      value: "snap:phase1-custody-bond-2026@v1, as of 2026-12-01T10:00:00.000Z (1796119200000 ms)",
      block: null,
      status: "verified",
      basis: "Snapshot time in the capsule. The commitment record repeats it, and verify-receipt compares the two.",
      cites: [
        [P.phase3Capsule, "snap:phase1-custody-bond-2026@v1"],
        [P.phase3Capsule, "2026-12-01T10:00:00.000Z"],
        [P.phase3Capsule, "1796119200000"]
      ]
    },
    {
      id: "phase3-commitment-digest",
      kind: "digest",
      value: "0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3",
      block: null,
      status: "verified",
      basis: "Phase 4 commitment over the object root, evidence root, capsule root, as-of time, decision BLOCK, hashingVersion, and the two receipt hashes. Recomputed by verify-receipt.",
      cites: [[P.commitment, "0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3"]]
    },
    {
      id: "phase3-capsule-provenance",
      kind: "waiver",
      value: "provenance.state WAIVED, verified false",
      block: null,
      status: "waived",
      basis: "The capsule labels factory provenance WAIVED and not verified. The gate result is WAIVED, never PASS.",
      cites: [
        [P.phase3Capsule, '"state": "WAIVED"'],
        [P.phase3Capsule, '"verified": false']
      ]
    },
    {
      id: "xlayer-transistors-beacon",
      kind: "contract",
      value: "0x1059ad62cabb6a6925bb65aa617300556c60a51b",
      block: null,
      status: "unverified",
      basis: "Beacon of the X Layer Transistors proxy, as TOKEN-CHASE.md states it. No result file records it, and Phase 4 did not read it.",
      cites: [[P.tokenChase, "0x1059ad62cabb6a6925bb65aa617300556c60a51b"]]
    },
    {
      id: "xlayer-transistors-implementation",
      kind: "contract",
      value: "0x265bf10fab9ddec0ee0a649c6b9db845f1b9a06b",
      block: 77373875,
      status: "verified",
      basis: "Implementation behind the X Layer Transistors proxy. The Phase 2 probe reads code at this address (XLAYER_IMPL in probe-transistors-xlayer.mjs). Its result records implCodeLength 9265 at block 77373875, but not the address.",
      cites: [
        [P.tokenChase, "0x265bf10fab9ddec0ee0a649c6b9db845f1b9a06b"],
        [P.publishDoc, "0x265bf10fab9ddec0ee0a649c6b9db845f1b9a06b"],
        [P.transistorsProbeJs, "0x265bf10fab9ddec0ee0a649c6b9db845f1b9a06b"],
        [P.transistorsProbe, '"implCodeLength": 9265']
      ]
    },
    {
      id: "bnb-circuits-implementation",
      kind: "contract",
      value: "0x8e1d125def6d3826c278299273a0760d47626068",
      block: null,
      status: "unverified",
      basis: "BNB Smart Chain Circuits implementation. TOKEN-CHASE.md says Phase 2 fetched its verified source from BscScan, and reports a direct transistors() call here that returned 0x0. No result file records that call. Outside the X Layer scope.",
      cites: [
        [P.tokenChase, "0x8E1D125Def6d3826C278299273a0760D47626068"],
        [P.feeResolution, "0x8E1D125Def6d3826C278299273a0760D47626068"],
        [P.transistorsGetterProbe, "https://bscscan.com/address/0x8E1D125Def6d3826C278299273a0760D47626068"]
      ]
    },
    {
      id: "bnb-proxy-instance",
      kind: "contract",
      value: "0x09a92833377d742464895cc6a819e4c418d69029",
      block: null,
      status: "unverified",
      basis: "BNB proxy instance that TOKEN-CHASE.md says returned a BNB-specific transistors() address. No result file records the call. Outside the X Layer scope.",
      cites: [[P.tokenChase, "0x09a92833377d742464895cC6A819E4c418D69029"]]
    },
    {
      id: "bnb-transistors",
      kind: "contract",
      value: "0x8a2634d845787447e89ec973a2d6c27a28fe697b",
      block: null,
      status: "unverified",
      basis: "BNB Smart Chain Transistors, the address TOKEN-CHASE.md reports from transistors() through a BNB proxy instance. No result file records it. Outside the X Layer scope.",
      cites: [[P.tokenChase, "0x8a2634d845787447e89ec973a2d6c27a28fe697b"]]
    },
    {
      id: "bnb-transistors-implementation",
      kind: "contract",
      value: "0x4cab2266bcba1033e1784432cb01ff5ddfff0688",
      block: null,
      status: "unverified",
      basis: "Verified BNB Transistors implementation, named in the header of probe-transistors-xlayer.mjs (per BscScan). No result file records it, and Phase 4 did not read it.",
      cites: [[P.transistorsProbeJs, "0x4CAB2266bCbA1033E1784432cB01fF5DdFff0688"]]
    },
    {
      id: "bnb-transistors-beacon",
      kind: "contract",
      value: "0x5e74688d4c4f9a11b0d541bdf3992b17830be4d9",
      block: null,
      status: "unverified",
      basis: "Beacon of the BNB Transistors implementation, named in the header of probe-transistors-xlayer.mjs (per BscScan). No result file records it.",
      cites: [[P.transistorsProbeJs, "0x5E74688d4c4F9a11b0d541Bdf3992B17830bE4D9"]]
    },
    {
      id: "bnb-bem-token",
      kind: "contract",
      value: "0x5ce033b2bfca3af30b3e8c8457deaf776a8b695a",
      block: null,
      status: "unverified",
      basis: "BEM token on BNB Smart Chain, as CREATE-PROCESSOR.md cites it (TAP-11 section 3.3). The BNB Transistors implementation hardcodes it as the payment token. No BNB read is recorded, and this route is outside the X Layer wallet's scope.",
      cites: [
        [P.createProcessor, "0x5ce033B2bFCa3Af30b3e8C8457DeaF776A8b695a"],
        [P.transistorsProbeJs, "0x5ce033B2bFCa3Af30b3e8C8457DeaF776A8b695a"]
      ]
    },
    {
      id: "fee-treasury",
      kind: "contract",
      value: "0xebecedea36e598b64e17f8d519eb77441c539f76",
      block: 77372799,
      status: "verified",
      basis: "Fee treasury and fee-sweep destination. TREASURY() on X Layer returned this address at block 77372799. It is not the transistor token.",
      cites: [
        [P.tokenChase, "0xebecedea36e598b64e17f8d519eb77441c539f76"],
        [P.transistorsGetterProbe, "0xEBeceDeA36e598b64E17f8d519EB77441C539F76"]
      ]
    },
    {
      id: "no-code-address",
      kind: "address",
      value: "0x14d4d513d4914c97d5d492551157d19052531151",
      block: 77372207,
      status: "verified",
      basis: "Embedded address that Phase 2 ruled out. eth_getCode returned no code at block 77372207. The bytes are part of a revert string.",
      cites: [
        [P.tokenChase, "0x14d4d513d4914c97d5d492551157d19052531151"],
        [P.verifyCandidateResult, '"address": "0x14d4d513d4914c97d5d492551157d19052531151"']
      ]
    },
    {
      id: "darwin-cpu",
      kind: "contract",
      value: "0xe438c515597a446f305ce52d5aa240ca00db2143",
      block: 77375650,
      status: "verified",
      basis: "CPU of the Darwin processor, labeled Circuits proxy in probe-new-processor.mjs. The createCPU transaction at block 77363383 emitted it, and the Phase 2 probe reads it as cpuAt(466) at block 77375650.",
      cites: [
        [P.decodeCreateCpu, "0xe438c515597a446f305ce52d5aa240ca00db2143"],
        [P.factoryProbe, '"blockNumber": 77363383'],
        [P.probeNewProcessor, "e438c515597a446f305ce52d5aa240ca00db2143"]
      ]
    },
    {
      id: "darwin-transistors",
      kind: "contract",
      value: "0x70154796718422206e153ddc1913a2e597384b59",
      block: 77375650,
      status: "verified",
      basis: "Transistors proxy of the Darwin processor. The createCPU transaction at block 77363383 emitted it, and the Phase 2 probe reads it as the processor's transistors() at block 77375650.",
      cites: [
        [P.decodeCreateCpu, "0x70154796718422206e153ddc1913a2e597384b59"],
        [P.factoryProbe, '"blockNumber": 77363383'],
        [P.probeNewProcessor, "70154796718422206e153ddc1913a2e597384b59"]
      ]
    },
    {
      id: "new-transistors-implementation",
      kind: "contract",
      value: "0x44ebf3345bcf9ab329e7a28e53fd8ecfad1a5efe",
      block: null,
      status: "unverified",
      basis: "Named in simulate-tapeout-darwin.mjs as the new Transistors implementation. The script reads its code with eth_getCode, but no result file records that read.",
      cites: [[P.simulateTapeoutDarwinJs, "0x44ebf3345bcf9aB329e7a28E53fd8EcfAd1a5EFE"]]
    }
  ];
}

function blockDrafts(rec: Recorded): Array<{ number: number; status: Status; role: string; cites: Array<[string, string]> }> {
  return [
    { number: BLOCK.tap21Historical, status: "verified", role: "TAP-21 pin block for the factory implementation (historical)", cites: [[P.tap21, String(BLOCK.tap21Historical)]] },
    { number: BLOCK.factoryDeploy, status: "verified", role: "factory deployment (receipt status 1)", cites: [[P.waiver, String(BLOCK.factoryDeploy)]] },
    { number: VALUE.historicalBlock, status: "verified", role: "factory slot read just before the upgrade", cites: [[P.recheck, String(VALUE.historicalBlock)]] },
    { number: BLOCK.factoryUpgrade, status: "verified", role: "factory upgrade (receipt status 1; Upgraded event)", cites: [[P.phase0, String(BLOCK.factoryUpgrade)]] },
    { number: BLOCK.createCpu, status: "verified", role: "createCPU transaction recorded by the Phase 2 factory probe", cites: [[P.factoryProbe, String(BLOCK.createCpu)]] },
    { number: BLOCK.phase1Read, status: "verified", role: "Phase 1 X Layer read of the evaluation processor", cites: [[P.phase1Read, String(BLOCK.phase1Read)]] },
    { number: BLOCK.feeConfirm, status: "simulated", role: "fee discovery dry run", cites: [[P.feeConfirm, String(BLOCK.feeConfirm)]] },
    { number: BLOCK.phase2Final, status: "simulated", role: "tapeout dry run (circuit 107, not published)", cites: [[P.finalCosts, String(BLOCK.phase2Final)]] },
    { number: BLOCK.phase2Bem, status: "verified", role: "BEM and Transistors balance probe", cites: [[P.bemProbe, String(BLOCK.phase2Bem)]] },
    { number: BLOCK.phase2Darwin, status: "simulated", role: "Darwin tapeout dry run (returns 11)", cites: [[P.darwin, String(BLOCK.phase2Darwin)]] },
    { number: rec.pinnedBlock, status: "verified", role: `Phase 4 pinned block: two operators agree on the header; ${rec.pinnedProofsServed} of ${rec.pinnedProofAttempts} proofs served`, cites: [[P.recheck, String(rec.pinnedBlock)]] },
    { number: rec.latestBlock, status: "verified", role: "latest-tag proof verified against the agreed header", cites: [[P.proofLatest, String(rec.latestBlock)]] },
    { number: 77369565, status: "unverified", role: "Phase 1 X Layer read named in PHASE1-EXIT.md; no result file records it", cites: [[P.phase1Exit, "77369565"]] },
    { number: 77369582, status: "unverified", role: "Phase 1 X Layer read named in PHASE1-EXIT.md; no result file records it", cites: [[P.phase1Exit, "77369582"]] },
    { number: 77369600, status: "unverified", role: "Phase 1 X Layer read named in PHASE1-EXIT.md; no result file records it", cites: [[P.phase1Exit, "77369600"]] },
    { number: 77369623, status: "unverified", role: "Phase 1 X Layer read named in PHASE1-EXIT.md; no result file records it", cites: [[P.phase1Exit, "77369623"]] },
    { number: 77369643, status: "unverified", role: "Phase 1 X Layer read named in PHASE1-EXIT.md; no result file records it", cites: [[P.phase1Exit, "77369643"]] },
    { number: 77369722, status: "verified", role: "Phase 1 truth table read, input 0x00", cites: [[P.phase1TruthTable, "77369722"]] },
    { number: 77369729, status: "verified", role: "Phase 1 truth table read, input 0x01", cites: [[P.phase1TruthTable, "77369729"]] },
    { number: 77369735, status: "verified", role: "Phase 1 truth table read, input 0x02", cites: [[P.phase1TruthTable, "77369735"]] },
    { number: 77369742, status: "verified", role: "Phase 1 truth table read, input 0x03", cites: [[P.phase1TruthTable, "77369742"]] },
    { number: 77369748, status: "verified", role: "Phase 1 circuit note read, input 0x01", cites: [[P.phase1CircuitNote, "77369748"]] },
    { number: 77371734, status: "verified", role: "Phase 2 fee probe: code checks at the processor and its implementation", cites: [[P.feeProbe, "77371734"]] },
    { number: 77371944, status: "simulated", role: "Phase 2 exact-fee eth_call probes for the transistor burn", cites: [[P.burnProbe, "0x49c9a28"]] },
    { number: 77372178, status: "verified", role: "Phase 2 bytecode scan: eth_getCode reads", cites: [[P.bytecodeScan, "77372178"]] },
    { number: 77372207, status: "verified", role: "Phase 2 candidate address check: eth_getCode and eth_call reads", cites: [[P.verifyCandidateResult, "77372207"]] },
    { number: 77372262, status: "verified", role: "Phase 2 log search: latest block the search read", cites: [[P.findMintLogs, "77372262"]] },
    { number: 77372483, status: "simulated", role: "Phase 2 BEM override test: eth_call with state overrides", cites: [[P.bemOverrideTest, "77372483"]] },
    { number: 77372799, status: "verified", role: "Phase 2 Transistors getter probe: eth_call reads on X Layer", cites: [[P.transistorsGetterProbe, "77372799"]] },
    { number: 77373875, status: "verified", role: "Phase 2 Transistors probe: code and getter reads on X Layer", cites: [[P.transistorsProbe, "77373875"]] },
    { number: 77375533, status: "verified", role: "Phase 2 factory probe reads", cites: [[P.factoryProbe, "77375533"]] },
    { number: 77375650, status: "verified", role: "Phase 2 reads of the Darwin processor and its Transistors", cites: [[P.probeNewProcessor, "77375650"]] },
    { number: 77375837, status: "simulated", role: "Phase 2 createCPU dry run", cites: [[P.simulateCreateCpu, "77375837"]] },
    { number: 77376043, status: "verified", role: "Phase 2 processor scan: on-chain reads", cites: [[P.scan, "77376043"]] }
  ];
}

function findingDrafts(rec: Recorded): Array<{ id: string; title: string; status: Status; statement: string; cites: Array<[string, string]>; empty?: string }> {
  return [
    {
      id: "hashing-version-four-payloads",
      title: "hashingVersion: four payloads differ from HASHING_SPEC.md",
      status: "blocked",
      statement:
        "The vendored code differs from HASHING_SPEC.md in four payload shapes, not three as PHASE3-EXIT rows 16 and 37 say: the object projection (domain key and hashingVersion), the evidence leaf (hashingVersion, and absent locator and freshness hashed as null and UNKNOWN, which the spec does not define), the Merkle pair (hashingVersion), and the empty evidence set (hashingVersion). The vendored rule reproduces the recorded objectRoot, evidenceRoot, and capsuleRoot, and the Phase 1 capsuleRoot. The spec-listed rule reproduces none of them. Recommendation: keep the roots as computed and amend HASHING_SPEC.md upstream. Phase 1 and Phase 3 roots do not change. Handoff section 14.1 requires HASHING_SPEC.md to define a version tag; it does not yet.",
      cites: [
        [P.phase3Exit, "omits `hashingVersion` in three payloads"],
        [P.hashingSpec, "noema:economic-object:v1"],
        [P.vendored, "hashingVersion: HASHING_VERSION"],
        [P.handoff, "version tag/domain separator"]
      ]
    },
    {
      id: "darwin-circuit-id-conflict",
      title: "Darwin circuit id: 10 in the doc, 11 in the recorded result",
      status: "blocked",
      statement: "CREATE-PROCESSOR.md says the Darwin test returns circuitId = 10. The recorded dry run at block 77375912 returns 0x0b (11). Left open by Phase 3 (row 38).",
      cites: [
        [P.createProcessor, "returning `circuitId = 10`"],
        [P.darwin, "0x000000000000000000000000000000000000000000000000000000000000000b"]
      ]
    },
    {
      id: "phase3-verifier-fail",
      title: "Phase 3 verification receipt records FAIL",
      status: "blocked",
      statement: "The capsule records verificationReceipt.overallStatus FAIL, because NAV evidence is 60 days old. Replay does not re-run the verifier. The BLOCK decision agrees with it.",
      cites: [
        [P.phase3Capsule, '"overallStatus": "FAIL"'],
        [P.phase3Capsule, "NAV evidence is 60 days old"]
      ]
    },
    {
      id: "phase1-criterion-8-fail",
      title: "Phase 1 criterion 8 is FAIL: the live circuit is XOR",
      status: "blocked",
      statement: "PHASE1-EXIT criterion 8 is FAIL. The deployed circuit behaves as XOR, not the AND model (input 0x01, output 0x01 at block 77369716).",
      cites: [[P.phase1Exit, "Deployed circuit matches local AND model"]]
    },
    {
      id: "eth-getproof-not-served",
      title: "eth_getProof not served at the pinned block",
      status: "blocked",
      statement: `${rec.pinnedProofsServed} of ${rec.pinnedProofAttempts} attempts served a proof at block ${rec.pinnedBlock}. OKX returned -32601 (not whitelisted); dRPC returned 'First available state is 1'. Every target is proof-unavailable under TAP-21 section 8.2. The latest-tag proof verifies only for block ${rec.latestBlocks.join(", ")}, which is not the pinned block.`,
      cites: [
        [P.proof, "proof-unavailable"],
        [P.proof, '"proofsServed": 0']
      ]
    },
    {
      id: "count-probe-empty",
      title: "phase2/alternatives/count-probe-result.json is empty",
      status: "blocked",
      statement: "The file is 0 bytes, so no count probe result is recorded in it. Nothing in Phases 0 to 3 depends on its contents, and Phase 4 does not cite it.",
      cites: [],
      empty: P.countProbe
    },
    {
      id: "tap21-draft-pins",
      title: "TAP-21 is a Draft; its factory pin does not match the live implementation",
      status: "blocked",
      statement: "TAP-21 is marked Draft and requires TAP-10. The pins it lists are cited as Draft values. The factory pin is a MISMATCH against the live implementation.",
      cites: [[P.tap21, "Draft"]]
    },
    {
      id: "external-pin-not-published",
      title: "No external pin is published for the Phase 3 commitment",
      status: "blocked",
      statement: "Internal checks cannot detect a consistent rewrite of the capsule, its roots, and the receipt together. Until the commitment digest is published or recorded outside this repository, a second party cannot detect that rewrite.",
      cites: [[P.commitment, '"published": false']]
    }
  ];
}

function publicationBlockers(rec: Recorded): PublicationBlocker[] {
  const pinned = rec.pinnedBlock;
  return [
    {
      id: "B1",
      title: "0.11 BEM to the publish wallet (createCPU route)",
      status: "blocked",
      chain: "X Layer (196)",
      token: `${VALUE.bemToken} (BEM, 8 decimals)`,
      amount: "11000000 base units = 0.11 BEM",
      recipient: VALUE.publishWallet,
      call: `transfer(${VALUE.publishWallet}, 11000000)`,
      holder: `deployer ${ADDRESS.deployer} holds 41764512395 base units (417.64512395 BEM) at block ${rec.bemProbeBlock}`,
      unblockedBy: "The user (send or buy 0.11 BEM), or the TapeOut team or the BEM holder. Phase 2 found no free or authorized route.",
      sources: [
        cite(P.phase2Blockers, "11,000,000"),
        cite(P.phase2Blockers, VALUE.publishWallet),
        cite(P.phase2Blockers, VALUE.bemToken),
        cite(P.bemProbe, '"bem": 417.64512395')
      ]
    },
    {
      id: "B2",
      title: "2 Transistors id 0 to the publish wallet (evaluation-processor route)",
      status: "blocked",
      chain: "X Layer (196)",
      token: `${VALUE.transistors} (Transistors, ERC-1155)`,
      amount: "2 of token id 0",
      recipient: VALUE.publishWallet,
      call: `safeTransferFrom(<holder>, ${VALUE.publishWallet}, 0, 2, 0x)`,
      holder: `deployer ${ADDRESS.deployer} holds 99989 of id 0 (probe read at ${rec.sweepAt}). supplyCap and minted are both 100000, so id 0 cannot be minted.`,
      unblockedBy: "The TapeOut team, the deployer, or the user if they hold id 0. Only one of Blockers 1 and 2 needs to clear.",
      sources: [
        cite(P.phase2Blockers, "exactly 2 of token id"),
        cite(P.phase2Blockers, VALUE.transistors),
        cite(P.phase2Blockers, "safeTransferFrom(<holder>"),
        cite(P.sweep, '"deployer_id0": "99989"')
      ]
    },
    {
      id: "B3",
      title: "Factory not sealed",
      status: "blocked",
      chain: "X Layer (196)",
      token: null,
      amount: "not a transfer: the TapeOut protocol owner must seal the factory",
      recipient: null,
      call: null,
      holder: `owner Safe ${ADDRESS.factoryOwnerSafe} (3-of-5); factory proxy ${ADDRESS.factoryProxy}; isSealed() = ${rec.sealed ? 1 : 0} at block ${pinned}`,
      unblockedBy: "The TapeOut protocol owner, through the owner Safe. No action by this phase's actors.",
      sources: [cite(P.phase2Blockers, "Factory / processor not sealed"), cite(P.phase2Blockers, "isSealed() == 0")]
    }
  ];
}

function phaseExitRows(text: string): Array<{ criterion: number; text: string; status: string }> {
  const rows: Array<{ criterion: number; text: string; status: string }> = [];
  for (const line of text.split("\n")) {
    if (!line.startsWith("|")) {
      continue;
    }
    const cells = line.split("|").map((cell) => cell.trim());
    if (cells.length < 4 || cells[1] === undefined || cells[1] === "") {
      continue;
    }
    const criterion = Number(cells[1]);
    if (!Number.isInteger(criterion)) {
      continue;
    }
    const cell = (cells[3] ?? "").replace(/\*/g, "").trim();
    const match = /^(PASS|FAIL|PARTIAL|OPEN|CLOSED IN PHASE 3|CARRIED|RECORDED|NOT CITED)\b/.exec(cell);
    rows.push({ criterion, text: cells[2] ?? "", status: match?.[1] ?? `UNCLASSIFIED: ${cell}` });
  }
  return rows;
}

function phaseExitSummary(phase: "1" | "2" | "3", path: string): PhaseExitSummary {
  const rows = phaseExitRows(readText(repoPath(path)));
  const byStatus: Record<string, number> = {};
  for (const row of rows) {
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
  }
  return {
    phase,
    path,
    rows: rows.length,
    byStatus,
    notPass: rows.filter((row) => row.status !== "PASS").map((row) => ({ criterion: row.criterion, status: row.status, text: row.text }))
  };
}

const ADDRESS_PATTERN = /\b0x[0-9a-fA-F]{40}\b/g;
const HASH_PATTERN = /\b0x[0-9a-fA-F]{64}\b/g;
/** A decimal block number: 7 to 9 digits, not part of a longer number, and not a decimal part such as 417.64512395. */
const DECIMAL_BLOCK_PATTERN = /(?<![\w.])(\d{7,9})(?![\w]|\.\d)/g;
/** A hex block number: 0x and 6 or 7 hex digits. Eight digits is a 4-byte selector, so it is left out. */
const HEX_BLOCK_PATTERN = /\b0x([0-9a-fA-F]{6,7})\b/g;

/** The Phase 0 to 3 files the coverage rules read. Phase 4 and the input files are outside them. */
function inCoverage(file: FileEntry): boolean {
  return ["phase0", "phase1", "phase2", "phase3"].includes(file.group) || (file.group === "prompt" && !file.path.startsWith("phase4"));
}

/** Block numbers on each line that mentions a block, so a number is read beside the word that names it. */
function mentionedBlocks(text: string): number[] {
  const found: number[] = [];
  for (const line of text.split("\n")) {
    if (!/block/i.test(line)) {
      continue;
    }
    for (const match of line.matchAll(DECIMAL_BLOCK_PATTERN)) {
      found.push(Number(match[1]));
    }
    for (const match of line.matchAll(HEX_BLOCK_PATTERN)) {
      found.push(parseInt(match[1] ?? "", 16));
    }
  }
  return found;
}

/** JSON keys whose values are bytecode scan windows (rawAddressLikeRuns and its sample). The scan labels them unconfirmed, so they are not indexed. */
const isWindowKey = (key: string): boolean => key.startsWith("rawAddressLikeRuns");

/** The strings a file holds: each JSON key and string value, except scan windows. Other files are read as their whole text. */
function recordedStrings(text: string, path: string): string[] {
  if (!path.endsWith(".json")) {
    return [text];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [text];
  }
  const out: string[] = [];
  const walk = (value: unknown): void => {
    if (typeof value === "string") {
      out.push(value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        walk(item);
      }
    } else if (value !== null && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if (!isWindowKey(key)) {
          out.push(key);
          walk(item);
        }
      }
    }
  };
  walk(parsed);
  return out;
}

/** The most restrictive status among those given. */
function mostRestrictive(statuses: readonly Status[]): Status {
  const found = SEVERITY.find((candidate) => statuses.includes(candidate));
  if (found === undefined) {
    throw new Error("no status to compare");
  }
  return found;
}

function byText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Every address-shaped value (or 32-byte hex value) in the Phase 0 to 3 files, once, with the files and counts it appears in. A value
 * that an artifact names takes that artifact's status, the most restrictive one when several name it. Otherwise it is recorded when a
 * JSON data file holds it, and unverified when only text names it. Phase 4 gives no role to a value that no artifact names.
 */
export function indexIdentifiers(files: readonly FileEntry[], artifacts: readonly Artifact[], pattern: RegExp): IdentifierEntry[] {
  const found = new Map<string, { occurrences: number; files: Map<string, number>; inJson: boolean }>();
  for (const file of files.filter(inCoverage)) {
    const inJson = file.path.endsWith(".json");
    for (const chunk of recordedStrings(readText(repoPath(file.path)), file.path)) {
      for (const match of chunk.match(pattern) ?? []) {
        const value = match.toLowerCase();
        const entry = found.get(value) ?? { occurrences: 0, files: new Map<string, number>(), inJson: false };
        entry.occurrences += 1;
        entry.files.set(file.path, (entry.files.get(file.path) ?? 0) + 1);
        entry.inJson = entry.inJson || inJson;
        found.set(value, entry);
      }
    }
  }
  return [...found.entries()]
    .sort(([a], [b]) => byText(a, b))
    .map(([value, entry]) => {
      const fileList = [...entry.files].sort(([a], [b]) => byText(a, b)).map(([path, count]) => ({ path, count }));
      const named = artifacts.filter((item) => item.value.toLowerCase() === value);
      if (named.length > 0) {
        const ids = named.map((item) => item.id);
        return {
          value,
          occurrences: entry.occurrences,
          files: fileList,
          artifacts: ids,
          status: mostRestrictive(named.map((item) => item.status)),
          basis:
            ids.length === 1
              ? `Named by artifact ${ids[0]}, whose status it takes.`
              : `Named by artifacts ${ids.join(", ")}. The status is the most restrictive of theirs.`
        };
      }
      if (entry.inJson) {
        return {
          value,
          occurrences: entry.occurrences,
          files: fileList,
          artifacts: [],
          status: "recorded" as const,
          basis: `Recorded in ${fileList.length} Phase 0 to 3 file(s), including a JSON data file. No artifact gives its role, and Phase 4 did not re-read it or assign it one.`
        };
      }
      return {
        value,
        occurrences: entry.occurrences,
        files: fileList,
        artifacts: [],
        status: "unverified" as const,
        basis: `Named in ${fileList.length} Phase 0 to 3 text file(s). No artifact gives its role, and no result file records it. Phase 4 did not check it.`
      };
    });
}

/** Why a recorded identifier index differs from its recount, or null when they match. */
function indexProblem(recorded: readonly IdentifierEntry[], recount: readonly IdentifierEntry[]): string | null {
  const have = new Map(recorded.map((item) => [item.value, JSON.stringify(item)] as const));
  const want = new Map(recount.map((item) => [item.value, JSON.stringify(item)] as const));
  const missing = [...want.keys()].filter((value) => !have.has(value));
  const extra = [...have.keys()].filter((value) => !want.has(value));
  const changed = [...want.keys()].filter((value) => have.has(value) && have.get(value) !== want.get(value));
  const parts: string[] = [];
  if (missing.length > 0) {
    parts.push(`missing ${missing.length}: ${missing.slice(0, 5).join(", ")}`);
  }
  if (extra.length > 0) {
    parts.push(`not in the files ${extra.length}: ${extra.slice(0, 5).join(", ")}`);
  }
  if (changed.length > 0) {
    parts.push(`changed ${changed.length}: ${changed.slice(0, 5).join(", ")}`);
  }
  return parts.length === 0 ? null : parts.join("; ");
}

export interface CoverageProblems {
  addresses: string[];
  hashes: string[];
  blocks: string[];
}

/**
 * What the Phase 0 to 3 text names that the manifest does not cover. Prose and scripts must name each address and 32-byte hash in an
 * artifact or in notChecked, and each block number in the blocks list. JSON data files are indexed instead (indexIdentifiers).
 */
export function coverageProblems(input: {
  files: readonly FileEntry[];
  artifacts: readonly Artifact[];
  blocks: readonly BlockEntry[];
  notChecked: readonly string[];
}): CoverageProblems {
  const covered = [
    ...input.artifacts.map((item) => `${item.value}\n${item.sources.map((source) => source.needle).join("\n")}`),
    ...input.notChecked
  ]
    .join("\n")
    .toLowerCase();
  const listed = new Set(input.blocks.map((item) => item.number));
  const addresses = new Map<string, Set<string>>();
  const hashes = new Map<string, Set<string>>();
  const blocks = new Map<number, Set<string>>();
  const note = <K>(map: Map<K, Set<string>>, key: K, path: string): void => {
    const paths = map.get(key) ?? new Set<string>();
    paths.add(path);
    map.set(key, paths);
  };
  for (const file of input.files.filter(inCoverage)) {
    const text = readText(repoPath(file.path));
    if (!file.path.endsWith(".json")) {
      for (const match of text.match(ADDRESS_PATTERN) ?? []) {
        const address = match.toLowerCase();
        if (!covered.includes(address)) {
          note(addresses, address, file.path);
        }
      }
      if (file.path.endsWith(".md")) {
        for (const match of text.match(HASH_PATTERN) ?? []) {
          const hash = match.toLowerCase();
          if (!covered.includes(hash)) {
            note(hashes, hash, file.path);
          }
        }
      }
    }
    for (const number of mentionedBlocks(text)) {
      if (!listed.has(number)) {
        note(blocks, number, file.path);
      }
    }
  }
  const render = <K>(map: Map<K, Set<string>>): string[] =>
    [...map].map(([key, paths]) => `${String(key)} in ${[...paths].sort().join(", ")}`).sort();
  return { addresses: render(addresses), hashes: render(hashes), blocks: render(blocks) };
}

function nodeModulesEntry(directory: string): NodeModulesEntry {
  const host = directory === "node_modules" ? "." : directory.replace(/\/node_modules$/, "");
  const digestOf = (path: string): (FileDigest & { path: string }) | null => {
    const absolute = repoPath(path);
    return existsSync(absolute) ? { path, ...digestFile(absolute) } : null;
  };
  const prefix = host === "." ? "" : `${host}/`;
  return {
    directory,
    host,
    hostPackageJson: digestOf(`${prefix}package.json`),
    hostPackageLock: digestOf(`${prefix}package-lock.json`)
  };
}

export function phase4Results(): Phase4Results {
  const gate = readJson<Json>(repoPath(P.gate));
  const checks = (gate.checks as Json[]).map((check) => ({
    id: String(check.id),
    result: String(check.result),
    required: check.required === true
  }));
  const byResult: Record<string, number> = {};
  for (const check of checks) {
    byResult[check.result] = (byResult[check.result] ?? 0) + 1;
  }
  const proof = readJson<Json>(repoPath(P.proof));
  const pinned = asJson(proof.pinnedBlock);
  const latest = asJson(proof.latestObservation);
  const receipt = readJson<Json>(repoPath(P.commitment));
  const commitment = asJson(receipt.commitment);
  const hashing = readJson<Json>(repoPath(P.hashing));
  const conclusion = asJson(hashing.conclusion);
  return {
    gate: {
      file: P.gate,
      result: String(gate.result),
      neverPass: gate.neverPass === true,
      checks: checks.length,
      byResult,
      notCountedInWaived: checks.filter((check) => !check.required && check.result !== "PASS" && check.result !== "INFO").map((check) => check.id),
      mismatches: checks.filter((check) => check.result === "MISMATCH").map((check) => check.id)
    },
    proof: {
      file: P.proof,
      pinnedBlock: Number(pinned.number),
      pinnedBlockHex: String(pinned.hex),
      proofAttempts: Number(pinned.proofAttempts),
      proofsServed: Number(pinned.proofsServed),
      latestObservation: String(latest.observation),
      latestVerifiedBlocks: (latest.verifiedBlocks as number[]) ?? []
    },
    commitment: {
      file: P.commitment,
      commitmentDigest: String(commitment.commitmentDigest),
      objectRoot: String(commitment.objectRoot),
      capsuleRoot: String(commitment.capsuleRoot),
      asOfIso: String(commitment.asOfIso),
      decision: String(commitment.decision),
      replayOverall: String(asJson(receipt.replay).overall),
      externalPinPublished: asJson(receipt.externalPin).published === true
    },
    hashing: {
      file: P.hashing,
      payloadShapes: ((hashing.payloadShapes as unknown[]) ?? []).length,
      vendoredReproducesRecordedRoots:
        conclusion.vendoredReproducesRecordedObjectRoot === true &&
        conclusion.vendoredReproducesRecordedEvidenceRoot === true &&
        conclusion.vendoredReproducesRecordedCapsuleRoot === true,
      specListedReproducesRecordedRoots:
        conclusion.specListedReproducesRecordedObjectRoot === true && conclusion.specListedReproducesRecordedEvidenceRoot === true
    }
  };
}

const NOT_CHECKED: string[] = [
  `BNB Smart Chain factory ${VALUE.bnbFactory}: named in tap-TAP-21.md and tapeout/qa. Outside the X Layer gate, and not read by Phase 4.`,
  "Sourcify lookups are not block-based. They ran at the time recorded in sourcify-recheck-output.json.",
  "eth_getProof at the 'safe' finality tag: not requested.",
  "TapeKit mainnet test: recorded in the waiver record, not run.",
  "The created address of the factory deployment transaction: not recorded in the evidence.",
  "phase2/token-chase/bytecode-scan-result.json: holds bytecode. Its rawAddressLikeRuns and rawAddressLikeRunsSample are sliding 20-byte windows over the bytecode, which the scan labels unconfirmed, so they are not indexed. Its push20Addrs and push32Matches are indexed as recorded values. They are literals in the bytecode, not confirmed addresses or claims.",
  "Cambrian and OKX Onchain OS keys: not used. Deferred.",
  "Signing, broadcasting, deployment, container opening, and fee spending: none performed."
];

function fileEntries(listing: Listing): FileEntry[] {
  const entries: FileEntry[] = [];
  for (const group of GROUPS) {
    for (const path of listing.byGroup[group]) {
      const digest = digestFile(repoPath(path));
      entries.push({ path, group, sha256: digest.sha256, bytes: digest.bytes, status: "verified" });
    }
  }
  return entries;
}

export function buildManifest(): DeploymentManifest {
  const rec = readRecorded();
  checkRecorded(rec);
  const listing = listGroups();
  const files = fileEntries(listing);
  const listed = new Set(files.map((file) => file.path));

  const artifacts: Artifact[] = artifactDrafts(rec).map((draft) => ({
    id: draft.id,
    kind: draft.kind,
    value: draft.value,
    block: draft.block,
    status: draft.status,
    basis: draft.basis,
    sources: draft.cites.map(([path, needle]) => cite(path, needle))
  }));
  const blocks: BlockEntry[] = blockDrafts(rec).map((draft) => ({
    number: draft.number,
    hex: `0x${draft.number.toString(16)}`,
    status: draft.status,
    role: draft.role,
    sources: draft.cites.map(([path, needle]) => cite(path, needle))
  }));
  const findings: Finding[] = findingDrafts(rec).map((draft) => ({
    id: draft.id,
    title: draft.title,
    status: draft.status,
    statement: draft.statement,
    sources: draft.cites.map(([path, needle]) => cite(path, needle)),
    emptyFiles: draft.empty === undefined ? [] : [{ path: draft.empty, bytes: statSync(repoPath(draft.empty)).size }]
  }));
  const blockers = publicationBlockers(rec);
  const addressIndex = indexIdentifiers(files, artifacts, ADDRESS_PATTERN);
  const hashIndex = indexIdentifiers(files, artifacts, HASH_PATTERN);
  const phaseExits = [
    phaseExitSummary("1", P.phase1Exit),
    phaseExitSummary("2", P.phase2Exit),
    phaseExitSummary("3", P.phase3Exit)
  ];

  const sources = [
    ...artifacts.flatMap((item) => item.sources),
    ...blocks.flatMap((item) => item.sources),
    ...findings.flatMap((item) => item.sources),
    ...blockers.flatMap((item) => item.sources)
  ];
  requireCited(sources);
  for (const source of sources) {
    if (!listed.has(source.path)) {
      throw new Error(`cited file is not in the listing: ${source.path}`);
    }
  }
  for (const path of INPUT_FILES) {
    if (!existsSync(repoPath(path))) {
      throw new Error(`input file missing: ${path}`);
    }
  }
  const coverage = coverageProblems({ files, artifacts, blocks, notChecked: NOT_CHECKED });
  const uncovered = [...coverage.addresses, ...coverage.hashes, ...coverage.blocks];
  if (uncovered.length > 0) {
    throw new Error(`${uncovered.length} item(s) in the Phase 0 to 3 text have no artifact, block, or notChecked entry:\n  ${uncovered.join("\n  ")}`);
  }

  const manifest: DeploymentManifest = {
    schemaVersion: MANIFEST_SCHEMA,
    label: PHASE4_LABEL,
    scope:
      "Phases 0 to 3 of Noema on TapeOut, as they stand at the Phase 4 build. Read-only: nothing was signed, broadcast, deployed, opened, or spent. Factory provenance is WAIVED, not PASS.",
    generatedBy: "phase4/cli/build-manifest.ts (npm run manifest:build)",
    verifyWith: "phase4/cli/verify-manifest.ts (npm run manifest:verify)",
    statusRules: STATUS_RULES,
    fileStatusNote:
      "A file entry is verified when its sha256 and byte count were recomputed at build time and match on verification. This vouches for the bytes, not for their content.",
    counts: {
      files: countsByGroup(files),
      artifacts: countsByStatus(artifacts.map((item) => item.status)),
      blocks: blocks.length,
      citedTexts: [...artifacts, ...blocks, ...findings].reduce((sum, item) => sum + item.sources.length, 0) + blockers.reduce((sum, item) => sum + item.sources.length, 0),
      addresses: countsByStatus(addressIndex.map((item) => item.status)),
      hashes: countsByStatus(hashIndex.map((item) => item.status))
    },
    rpcEndpoints: rec.rpcEndpoints,
    publicationBlockers: blockers,
    artifacts,
    blocks,
    addressIndex,
    hashIndex,
    phaseExits,
    findings,
    phase4Results: phase4Results(),
    notChecked: NOT_CHECKED,
    excluded: [
      {
        name: "wallet.key",
        directory: "phase2/publish",
        present: existsSync(repoPath(KEY_PATH)),
        opened: false,
        reason: "Private key file. Excluded from hashing, scanning, and reading. Named only."
      }
    ],
    nodeModules: listing.nodeModules.map((directory) => nodeModulesEntry(directory)),
    files
  };
  return manifest;
}

/** Re-checks a manifest against the files as they are now. Every check is listed; failures are the checks with result FAIL. */
export function verifyManifest(manifest: DeploymentManifest): ManifestOutcome {
  const checks: ManifestCheck[] = [];
  const add = (id: string, problem: string | null, okDetail: string): void => {
    checks.push(problem === null ? { id, result: "PASS", detail: okDetail } : { id, result: "FAIL", detail: problem });
  };

  add(
    "schema",
    manifest.schemaVersion === MANIFEST_SCHEMA && manifest.label === PHASE4_LABEL ? null : `schemaVersion ${String(manifest.schemaVersion)}`,
    `schema ${MANIFEST_SCHEMA}`
  );

  const listed = new Set<string>();
  for (const entry of manifest.files) {
    listed.add(entry.path);
    const absolute = repoPath(entry.path);
    let problem: string | null = null;
    if (!existsSync(absolute)) {
      problem = "listed file does not exist";
    } else {
      const digest = digestFile(absolute);
      if (digest.sha256 !== entry.sha256 || digest.bytes !== entry.bytes) {
        problem = `digest is ${digest.sha256} (${digest.bytes} bytes), manifest ${entry.sha256} (${entry.bytes} bytes)`;
      }
    }
    add(`file:${entry.path}`, problem, "exists, digest matches");
  }

  const listing = listGroups();
  const onDisk = GROUPS.flatMap((group) => listing.byGroup[group]);
  const unlisted = onDisk.filter((path) => !listed.has(path));
  add(
    "files:complete",
    unlisted.length === 0 ? null : `on disk but not listed: ${unlisted.join(", ")}`,
    `all ${onDisk.length} files on disk are listed`
  );
  add("files:key-not-listed", listed.has(KEY_PATH) ? `${KEY_PATH} is listed` : null, "the key file is not listed");

  const expectedCounts = countsByGroup(manifest.files);
  add(
    "counts:files",
    JSON.stringify(expectedCounts) === JSON.stringify(manifest.counts.files) ? null : "per-group file counts differ from the listing",
    "per-group file counts match"
  );

  for (const artifact of manifest.artifacts) {
    const problems = artifact.sources
      .map((source) => citeProblem(source, listed))
      .filter((problem): problem is string => problem !== null);
    const statusOk = STATUSES.includes(artifact.status);
    add(
      `artifact:${artifact.id}`,
      problems.length > 0 ? problems.join("; ") : statusOk ? null : `status ${String(artifact.status)} is not in the vocabulary`,
      `${artifact.sources.length} cited text(s) at the recorded lines; status ${artifact.status}`
    );
  }
  for (const block of manifest.blocks) {
    const problems = block.sources
      .map((source) => citeProblem(source, listed))
      .filter((problem): problem is string => problem !== null);
    add(`block:${block.number}`, problems.length > 0 ? problems.join("; ") : null, `cited at the recorded lines; status ${block.status}`);
  }
  for (const blocker of manifest.publicationBlockers) {
    const problems = blocker.sources
      .map((source) => citeProblem(source, listed))
      .filter((problem): problem is string => problem !== null);
    add(`blocker:${blocker.id}`, problems.length > 0 ? problems.join("; ") : blocker.status === "blocked" ? null : "status is not blocked", "cited; status blocked");
  }
  const blockerIds = manifest.publicationBlockers.map((blocker) => blocker.id).join(",");
  add("blockers:present", blockerIds === "B1,B2,B3" ? null : `blockers listed: ${blockerIds}`, "B1, B2, and B3 are listed");

  for (const finding of manifest.findings) {
    const problems = finding.sources
      .map((source) => citeProblem(source, listed))
      .filter((problem): problem is string => problem !== null);
    for (const empty of finding.emptyFiles) {
      if (!existsSync(repoPath(empty.path))) {
        problems.push(`${empty.path} does not exist`);
      } else if (statSync(repoPath(empty.path)).size !== empty.bytes) {
        problems.push(`${empty.path} is ${statSync(repoPath(empty.path)).size} bytes, recorded ${empty.bytes}`);
      }
    }
    add(`finding:${finding.id}`, problems.length > 0 ? problems.join("; ") : null, "cited text and file sizes match");
  }

  const addressRecount = indexIdentifiers(manifest.files, manifest.artifacts, ADDRESS_PATTERN);
  add(
    "index:addresses",
    indexProblem(manifest.addressIndex, addressRecount),
    `${manifest.addressIndex.length} address-shaped values in the Phase 0 to 3 files, with file counts and status; recount matches`
  );
  const hashRecount = indexIdentifiers(manifest.files, manifest.artifacts, HASH_PATTERN);
  add(
    "index:hashes",
    indexProblem(manifest.hashIndex, hashRecount),
    `${manifest.hashIndex.length} 32-byte hex values in the Phase 0 to 3 files, with file counts and status; recount matches`
  );
  const recountCounts = [countsByStatus(addressRecount.map((item) => item.status)), countsByStatus(hashRecount.map((item) => item.status))];
  add(
    "counts:indexes",
    JSON.stringify(recountCounts) === JSON.stringify([manifest.counts.addresses, manifest.counts.hashes])
      ? null
      : "address or hash status counts differ from the recount",
    "address and hash status counts match the recount"
  );

  const coverage = coverageProblems(manifest);
  add(
    "coverage:addresses",
    coverage.addresses.length === 0 ? null : coverage.addresses.join("; "),
    "every address in the Phase 0 to 3 prose and scripts is an artifact or is listed in notChecked"
  );
  add(
    "coverage:hashes",
    coverage.hashes.length === 0 ? null : coverage.hashes.join("; "),
    "every 32-byte hash in the Phase 0 to 3 documents is an artifact or is listed in notChecked"
  );
  add(
    "coverage:blocks",
    coverage.blocks.length === 0 ? null : coverage.blocks.join("; "),
    "every block number the Phase 0 to 3 text mentions is in the blocks list"
  );
  for (const exit of manifest.phaseExits) {
    const recount = phaseExitSummary(exit.phase, exit.path);
    const ok = JSON.stringify(recount) === JSON.stringify(exit);
    add(`phase-exit:${exit.phase}`, ok ? null : "phase exit counts differ from the file", `${exit.rows} rows; ${JSON.stringify(exit.byStatus)}`);
  }

  for (const node of manifest.nodeModules) {
    const current = nodeModulesEntry(node.directory);
    const ok = JSON.stringify(current) === JSON.stringify(node);
    add(`node_modules:${node.directory}`, ok ? null : "host package files differ from the manifest", "host package.json and package-lock.json match");
  }

  const key = manifest.excluded.find((item) => item.name === "wallet.key");
  add(
    "excluded:key-file",
    key !== undefined && key.opened === false && !listed.has(KEY_PATH) ? null : "key file entry missing, or it claims to be opened",
    "key file excluded, named only"
  );

  const recomputed = phase4Results();
  add(
    "phase4-results",
    JSON.stringify(recomputed) === JSON.stringify(manifest.phase4Results) ? null : "Phase 4 results differ from the receipts on disk",
    "gate, proof, commitment, and hashing results match the receipts"
  );

  const failures = checks.filter((check) => check.result === "FAIL");
  return { checks, failures };
}
