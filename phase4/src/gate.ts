// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Factory provenance gate for the X Layer factory. The gate never returns PASS. It returns WAIVED only when every required item
// that is not PASS is covered by the user's recorded waiver, and that waiver applies to the live implementation. Otherwise it
// returns BLOCKED. Feasibility is not decided here: the waiver record keeps overallFeasibilityGate BLOCKED.
import { ADDRESS, BLOCK, INPUT, OUTPUT, PHASE4_LABEL, TAP21_PINS } from "./constants";
import type { FileRef } from "./io";
import type { PinnedObservation, ProofAvailabilityReceipt } from "./proof";
import {
  addressOfWord,
  agreedValue,
  parseReceiptValue,
  wordValue,
  type AgreedRead,
  type ReceiptFields,
  type RecheckOutput,
  type SourcifyCall,
  type SourcifyRecheck
} from "./rpc-evidence";

export type CheckResult = "PASS" | "INFO" | "BLOCKED" | "MISMATCH" | "UNAVAILABLE";
export type GateResult = "WAIVED" | "BLOCKED";

export interface GateCheck {
  id: string;
  question: string;
  required: boolean;
  block: number | null;
  source: string;
  expected: string | null;
  observed: string;
  result: CheckResult;
  /** The waiver entry that covers this item, or null when no waiver covers it. */
  coveredBy: string | null;
  reason: string;
}

export interface FirstPartyRecord {
  source: string;
  chain?: string;
  factoryImplementation?: string;
  requirement?: string;
  liveStateMatches?: boolean;
  statement?: string;
  conflictsWithOnChainUpgrade?: boolean;
}

/** The fields of the user's waiver record (tapeout/qa/tapeout-integrity.json) that this gate reads. */
export interface WaiverRecord {
  checks: Record<string, string>;
  userWaiver: {
    state: string;
    decidedBy: string;
    decidedOn: string;
    scope: string;
    waivedChecks: string[];
    acceptedRisks: string[];
    notCoveredByWaiver: string[];
  };
  runtime: {
    factory: {
      address: string;
      isSealed: boolean;
      owner: string;
      ownerThreshold: number;
      ownerCount: number;
      implementationObserved: string;
      implementationAuthority: {
        upgradeTxHash: string;
        upgradedAtBlock: number;
        initializerSelector: string;
        initializerArguments: { numericArguments: string[]; numericArgumentsSemantics: string };
      };
    };
  };
  firstPartyRecords: FirstPartyRecord[];
  thirdPartyLeads: Array<{ name: string; authoritative: boolean }>;
}

export interface CapsuleProvenance {
  role: string;
  file: FileRef;
  state: string | null;
  verified: boolean | null;
  implementation: string | null;
}

export interface PhaseEvidence {
  phase: string;
  path: string;
  needle: string;
  found: boolean;
  status: "PASS" | "FAIL" | "WAIVED" | "BLOCKED" | "NOTE";
  claim: string;
}

export interface GateInputs {
  recheck: RecheckOutput;
  sourcify: SourcifyRecheck;
  proof: ProofAvailabilityReceipt;
  waiver: WaiverRecord;
  tap21Text: string;
  capsules: CapsuleProvenance[];
  phaseEvidence: PhaseEvidence[];
  files: FileRef[];
}

export interface GateReport {
  schemaVersion: "phase4-factory-provenance-gate/v1";
  label: string;
  gate: {
    name: string;
    chain: string;
    chainId: number;
    factoryProxy: string;
    pinnedBlock: number;
    pinnedBlockHex: string;
    liveImplementation: string | null;
    owner: string | null;
    isSealed: boolean | null;
  };
  result: GateResult;
  neverPass: true;
  reasons: string[];
  waiver: {
    state: string;
    decidedBy: string;
    decidedOn: string;
    scope: string;
    scopeImplementation: string;
    appliesToLiveImplementation: boolean;
    waivedChecks: string[];
    acceptedRisks: string[];
  };
  checks: GateCheck[];
  notRun: string[];
  context: { factoryImplementationCompatibility: string; containerOpened: string; overallFeasibilityGate: string; note: string };
  capsules: CapsuleProvenance[];
  phaseEvidence: PhaseEvidence[];
  files: FileRef[];
}

interface LiveFacts {
  implementation: string | null;
  owner: string | null;
  sealed: boolean | null;
}

interface Draft extends Omit<GateCheck, "coveredBy"> {
  waiverRef: string | null;
}

const NOT_RUN: string[] = [
  "Source-level comparison of the live bytecode with a first-party release: no first-party source or release was found to compare against.",
  "Sourcify lookups at a block: Sourcify is not block-based. The lookups ran at the time recorded in the Sourcify evidence file.",
  "eth_getProof at the finality tag 'safe': not requested in Phase 4.",
  "TapeKit mainnet test: read in the waiver record, not run here.",
  "BNB Smart Chain factory: outside this gate, which covers the X Layer factory only.",
  "Created address of the deployment transaction: not recorded in the evidence (a contract creation).",
  "Cambrian and OKX Onchain OS keys: not used. No keyed endpoint was contacted.",
  "Signing, broadcasting, deployment, container opening, and fee spending: none performed."
];

/** Lines of a text (1-based) that contain the value, case-insensitively. */
export function linesOf(text: string, value: string): number[] {
  const needle = value.toLowerCase();
  const hits: number[] = [];
  text.split("\n").forEach((line, index) => {
    if (line.toLowerCase().includes(needle)) {
      hits.push(index + 1);
    }
  });
  return hits;
}

function sameHex(a: string | null, b: string): boolean {
  return a !== null && a.toLowerCase() === b.toLowerCase();
}

/** Reference to the waiver's accepted-risk entry that mentions the text, or null when none does. Case-insensitive. */
function riskRef(waiver: WaiverRecord, text: string): string | null {
  const needle = text.toLowerCase();
  const index = waiver.userWaiver.acceptedRisks.findIndex((risk) => risk.toLowerCase().includes(needle));
  return index < 0 ? null : `userWaiver.acceptedRisks[${index}]`;
}

/** Reference to a waived check, or null when the waiver does not list it. */
function waivedRef(waiver: WaiverRecord, name: string): string | null {
  return waiver.userWaiver.waivedChecks.includes(name) ? `userWaiver.waivedChecks: ${name}` : null;
}

function agreedAddress(read: AgreedRead): string | null {
  const value = agreedValue(read);
  return value === null ? null : addressOfWord(value);
}

function receiptOf(read: AgreedRead): ReceiptFields | null {
  const value = agreedValue(read);
  return value === null ? null : parseReceiptValue(value);
}

/** PASS when the observed value equals the expected one, MISMATCH when it differs, BLOCKED when no value was agreed. */
function equalityResult(observed: string | null, expected: string): CheckResult {
  if (observed === null) {
    return "BLOCKED";
  }
  return sameHex(observed, expected) ? "PASS" : "MISMATCH";
}

function liveFacts(recheck: RecheckOutput): LiveFacts {
  const sealed = agreedValue(recheck.reads.factoryIsSealed);
  return {
    implementation: agreedAddress(recheck.reads.factoryImplementationSlot),
    owner: agreedAddress(recheck.reads.factoryOwner),
    sealed: sealed === null ? null : wordValue(sealed) !== 0n
  };
}

function historicalAt(recheck: RecheckOutput, block: number): string {
  const entry = recheck.reads.historical.find((item) => item.block === block);
  const value = entry === undefined ? null : agreedAddress(entry.factoryImplementationSlot);
  return value ?? "not agreed";
}

/** The implementation named by the first Upgraded log in the agreed log list (JSON of [block, tx, word] entries). */
function upgradeLog(recheck: RecheckOutput): { block: string; tx: string; implementation: string } | null {
  const value = agreedValue(recheck.reads.upgradedLogs);
  if (value === null) {
    return null;
  }
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed) || !Array.isArray(parsed[0])) {
    return null;
  }
  const [block, tx, word] = parsed[0] as unknown[];
  if (typeof block !== "string" || typeof tx !== "string" || typeof word !== "string") {
    return null;
  }
  return { block, tx, implementation: addressOfWord(word) };
}

function firstPartyImplementations(waiver: WaiverRecord, chain: string): string[] {
  return waiver.firstPartyRecords
    .filter((record) => record.chain === chain && typeof record.factoryImplementation === "string")
    .map((record) => (record.factoryImplementation ?? "").toLowerCase());
}

function sourcifyCall(sourcify: SourcifyRecheck, id: string): SourcifyCall | undefined {
  return sourcify.calls.find((call) => call.id === id);
}

function sourcifyReason(call: SourcifyCall | undefined, kind: string): string {
  if (call === undefined) {
    return `The ${kind} lookup is not recorded.`;
  }
  if (call.httpStatus === 200) {
    return `A ${kind} source is published for the live implementation.`;
  }
  if (call.httpStatus === 404) {
    return `No ${kind} source is published for the live implementation. The waiver covers this gap.`;
  }
  return `Sourcify gave no verdict for the ${kind} lookup (${call.error ?? "no HTTP status"}).`;
}

function buildDrafts(input: GateInputs, live: LiveFacts): Draft[] {
  const { recheck, sourcify, proof, waiver, tap21Text } = input;
  const pinned = recheck.pinned.block;
  const liveText = live.implementation ?? "not agreed by two operators";
  const implPin = TAP21_PINS.factoryImplementation.toLowerCase();
  const tapekitPin =
    waiver.firstPartyRecords
      .find((record) => record.source.includes("TapeKit kernel config") && record.chain === "X Layer")
      ?.factoryImplementation?.toLowerCase() ?? null;
  const upgrade = upgradeLog(recheck);
  const upgradeReceipt = receiptOf(recheck.reads.upgradeReceipt);
  const deployReceipt = receiptOf(recheck.reads.deployReceipt);
  const numeric = waiver.runtime.factory.implementationAuthority.initializerArguments;
  const compatibilityState = waiver.checks.factoryImplementationCompatibility ?? "not recorded";
  const linesFor = (value: string): string => linesOf(tap21Text, value).join(", ");
  const full = sourcifyCall(sourcify, "full-match-metadata");
  const partial = sourcifyCall(sourcify, "partial-match-metadata");
  const chains = sourcifyCall(sourcify, "chains");
  const latestBlocks = proof.latestObservation.verifiedBlocks;
  const pinnedFactory = proof.pinnedBlock.targets.find((item) => item.target === "factory-implementation-slot");
  const pinnedObservation: PinnedObservation = pinnedFactory?.observation ?? "not-served";
  const pinCheck = (id: string, pin: string, observed: string | null, field: string): Draft => ({
    id,
    question: `Does the live ${field} equal the TAP-21 X Layer value?`,
    required: false,
    block: pinned,
    source: `${INPUT.tap21} line(s) ${linesFor(pin)}; ${INPUT.rpcRecheck} (${field})`,
    expected: pin.toLowerCase(),
    observed: observed ?? "not agreed by two operators",
    result: equalityResult(observed, pin),
    waiverRef: null,
    reason: "A TAP-21 pin for a contract the factory relies on. Recorded for completeness; it is not a factory identity check."
  });
  return [
    {
      id: "tap21-factory-implementation-pin",
      question: "Does the live factory implementation at the pinned block equal the X Layer value pinned by TAP-21?",
      required: true,
      block: pinned,
      source: `${INPUT.tap21} line(s) ${linesFor(implPin)}; ${INPUT.rpcRecheck} reads.factoryImplementationSlot`,
      expected: implPin,
      observed: liveText,
      result: equalityResult(live.implementation, implPin),
      waiverRef: riskRef(waiver, "first-party documents conflict"),
      reason:
        live.implementation !== null && sameHex(live.implementation, implPin)
          ? "The live implementation equals the TAP-21 pin."
          : `MISMATCH recorded: TAP-21 pins ${implPin}, which was the factory implementation at block ${BLOCK.tap21Historical}. The live slot holds ${liveText} at block ${pinned}. TAP-21 is a Draft, so the pin and the live state conflict; neither can be verified against the other here. The accepted risk acknowledges this conflict. It does not resolve factoryImplementationCompatibility, which stays BLOCKED.`
    },
    {
      id: "factory-implementation-agreed",
      question: "Do two operators agree on the live factory implementation at the pinned block?",
      required: true,
      block: pinned,
      source: `${INPUT.rpcRecheck} reads.factoryImplementationSlot (state ${recheck.reads.factoryImplementationSlot.state})`,
      expected: "two operators agree",
      observed: `${recheck.reads.factoryImplementationSlot.operators} operators across ${recheck.reads.factoryImplementationSlot.perEndpoint.length} endpoints: ${liveText}`,
      result: live.implementation === null ? "BLOCKED" : "PASS",
      waiverRef: null,
      reason: "A read check, not provenance. Agreement shows the operators report the same slot value; it does not bind the bytecode to a release."
    },
    {
      id: "factory-implementation-history",
      question: "What did the factory slot hold at the recorded historical blocks?",
      required: false,
      block: null,
      source: `${INPUT.rpcRecheck} reads.historical`,
      expected: null,
      observed: `${historicalAt(recheck, BLOCK.tap21Historical)} at ${BLOCK.tap21Historical}; ${historicalAt(recheck, BLOCK.preUpgrade)} at ${BLOCK.preUpgrade}; ${historicalAt(recheck, BLOCK.factoryUpgrade)} at ${BLOCK.factoryUpgrade}; ${liveText} at ${pinned}`,
      result: "INFO",
      waiverRef: null,
      reason: "Recorded history. The TAP-21 pin matches only the value read at block 72010735. The TapeKit pin matches only the value read at block 75368047. The live value is the one read at block 75368048 and at the pinned block."
    },
    {
      id: "factory-upgrade-transaction",
      question: "Does the recorded upgrade transaction succeed and emit an Upgraded event for the live implementation?",
      required: false,
      block: BLOCK.factoryUpgrade,
      source: `${INPUT.rpcRecheck} reads.upgradeReceipt and reads.upgradedLogs`,
      expected: liveText,
      observed:
        upgradeReceipt === null || upgrade === null
          ? "not agreed"
          : `status ${upgradeReceipt.status}, block ${parseInt(upgradeReceipt.blockHex, 16)}, to ${upgradeReceipt.to ?? "null"}; Upgraded event names ${upgrade.implementation}`,
      result:
        upgradeReceipt !== null && upgrade !== null && upgradeReceipt.status === 1 && upgrade.implementation === live.implementation
          ? "PASS"
          : "INFO",
      waiverRef: null,
      reason: "The transaction is sent to the factory-owner Safe, which executes the upgrade. Phase 4 checks the receipt and the event. It does not verify the Safe's signers."
    },
    {
      id: "factory-deployment-transaction",
      question: "What does the recorded deployment transaction show?",
      required: false,
      block: BLOCK.factoryDeploy,
      source: `${INPUT.rpcRecheck} reads.deployReceipt`,
      expected: null,
      observed:
        deployReceipt === null
          ? "not agreed"
          : `status ${deployReceipt.status}, block ${parseInt(deployReceipt.blockHex, 16)}, to ${deployReceipt.to ?? "null (contract creation)"}`,
      result: "INFO",
      waiverRef: null,
      reason: "A contract creation. The created address is not recorded in the Phase 4 evidence, so this check does not say which contract it created."
    },
    {
      id: "factory-owner",
      question: "Is the factory owner the 3-of-5 Safe recorded in the waiver?",
      required: false,
      block: pinned,
      source: `${INPUT.rpcRecheck} reads.factoryOwner; ${INPUT.waiverRecord} runtime.factory.owner`,
      expected: waiver.runtime.factory.owner.toLowerCase(),
      observed: live.owner ?? "not agreed by two operators",
      result: equalityResult(live.owner, waiver.runtime.factory.owner),
      waiverRef: null,
      reason: `The owner is the ${waiver.runtime.factory.ownerThreshold}-of-${waiver.runtime.factory.ownerCount} Safe named in the waiver. Its signers are not verified here.`
    },
    {
      id: "factory-not-sealed",
      question: "Is the factory sealed?",
      required: true,
      block: pinned,
      source: `${INPUT.rpcRecheck} reads.factoryIsSealed`,
      expected: null,
      observed: live.sealed === null ? "not agreed by two operators" : `isSealed() = ${live.sealed ? "true" : "false"}`,
      result: live.sealed === true ? "PASS" : "BLOCKED",
      waiverRef: riskRef(waiver, "factory is not sealed"),
      reason: "The factory is not sealed, so the 3-of-5 Safe can change the implementation again. The waiver accepts this risk."
    },
    {
      id: "sourcify-chain-listed",
      question: "Does Sourcify list chain 196?",
      required: false,
      block: null,
      source: `${INPUT.sourcifyRecheck} (chains)`,
      expected: null,
      observed: chains === undefined ? "not recorded" : `chains endpoint HTTP ${chains.httpStatus ?? "none"}, chain 196 listed ${String(chains.chain196Listed)}`,
      result: chains?.chain196Listed === true ? "PASS" : "INFO",
      waiverRef: null,
      reason: "Sourcify knows the chain. That does not mean a source is published for this factory."
    },
    {
      id: "sourcify-full-match",
      question: "Does Sourcify hold a full-match source for the live implementation?",
      required: true,
      block: null,
      source: `${INPUT.sourcifyRecheck} (full-match-metadata)`,
      expected: "HTTP 200",
      observed: full === undefined ? "not recorded" : `HTTP ${full.httpStatus ?? "none"} from ${full.host}`,
      result: full?.httpStatus === 200 ? "PASS" : full?.httpStatus === 404 ? "UNAVAILABLE" : "BLOCKED",
      waiverRef: waivedRef(waiver, "factoryImplementationSourceVerification"),
      reason: sourcifyReason(full, "full-match")
    },
    {
      id: "sourcify-partial-match",
      question: "Does Sourcify hold a partial-match source for the live implementation?",
      required: true,
      block: null,
      source: `${INPUT.sourcifyRecheck} (partial-match-metadata)`,
      expected: "HTTP 200",
      observed: partial === undefined ? "not recorded" : `HTTP ${partial.httpStatus ?? "none"} from ${partial.host}`,
      result: partial?.httpStatus === 200 ? "PASS" : partial?.httpStatus === 404 ? "UNAVAILABLE" : "BLOCKED",
      waiverRef: waivedRef(waiver, "factoryImplementationSourceVerification"),
      reason: sourcifyReason(partial, "partial-match")
    },
    {
      id: "first-party-source-or-release",
      question: "Does a first-party record, release, or source name the live implementation?",
      required: true,
      block: null,
      source: `${INPUT.waiverRecord} firstPartyRecords (X Layer)`,
      expected: liveText,
      observed: `first-party X Layer implementations: ${firstPartyImplementations(waiver, "X Layer").join(", ")}`,
      result:
        live.implementation !== null && firstPartyImplementations(waiver, "X Layer").includes(live.implementation) ? "PASS" : "BLOCKED",
      waiverRef: waivedRef(waiver, "factoryImplementationSourceVerification"),
      reason: "No first-party record binds the live implementation. The first-party records name other implementations; the waiver accepts that conflict."
    },
    {
      id: "tapekit-pin-factory-implementation",
      question: "Does the TapeKit pin equal the live implementation?",
      required: true,
      block: pinned,
      source: `${INPUT.waiverRecord} firstPartyRecords (TapeKit kernel config, X Layer)`,
      expected: tapekitPin,
      observed: liveText,
      result: tapekitPin === null ? "BLOCKED" : equalityResult(live.implementation, tapekitPin),
      waiverRef: riskRef(waiver, "first-party documents conflict"),
      reason: "MISMATCH recorded: TapeKit's 2026-10-22 config pins the implementation that the live slot replaced at block 75368048. Its mainnet test would fail against the live state (read in the waiver record, not run here)."
    },
    {
      id: "factory-implementation-compatibility",
      question: "Is the live factory implementation compatible with the first-party TapeOut records?",
      required: false,
      block: pinned,
      source: `${INPUT.waiverRecord} checks.factoryImplementationCompatibility and userWaiver.notCoveredByWaiver; ${INPUT.phase0Doc}`,
      expected: "a first-party record that names the live implementation, reconciled with the TAP-21 and TapeKit pins",
      observed: `recorded ${compatibilityState}; live implementation ${liveText}`,
      result: compatibilityState === "PASS" ? "PASS" : "BLOCKED",
      waiverRef: null,
      reason:
        "Not a provenance criterion. The waiver lists it under notCoveredByWaiver, so it stays BLOCKED until first-party evidence binds the live implementation to a release or deployment and reconciles the TAP-21 and TapeKit pins. It is recorded here and is not counted in the gate's WAIVED result."
    },
    {
      id: "initializer-numeric-semantics",
      question: "Are the meaning and units of the initializeV2 numeric arguments known?",
      required: true,
      block: BLOCK.factoryUpgrade,
      source: `${INPUT.waiverRecord} runtime.factory.implementationAuthority.initializerArguments`,
      expected: null,
      observed: `numeric arguments ${numeric.numericArguments.join(", ")}; semantics ${numeric.numericArgumentsSemantics}`,
      result: numeric.numericArgumentsSemantics === "UNRESOLVED" ? "BLOCKED" : "PASS",
      waiverRef: waivedRef(waiver, "factoryInitializerNumericSemantics"),
      reason: "The two numbers are stored in factory slots 3 and 4 and are bounded by MAX_DEPLOY_FEE and MAX_PROTOCOL_FEE. Their units and meaning are not established."
    },
    {
      id: "initializer-selector",
      question: "Which initializer selector did the upgrade call use?",
      required: false,
      block: BLOCK.factoryUpgrade,
      source: `${INPUT.waiverRecord} runtime.factory.implementationAuthority.initializerSelector`,
      expected: null,
      observed: `${waiver.runtime.factory.implementationAuthority.initializerSelector} (initializeV2)`,
      result: "INFO",
      waiverRef: null,
      reason: "Decoded in the waiver record. Phase 4 does not re-read the upgrade calldata."
    },
    {
      id: "eth-getproof-pinned-block",
      question: "Did any endpoint serve a proof for the factory slot at the pinned block, and does it verify against the adopted header?",
      required: false,
      block: pinned,
      source: `${OUTPUT.proofAvailability} pinnedBlock`,
      expected: "a proof that verifies against the adopted header and equals the agreed value",
      observed: `${proof.pinnedBlock.proofsServed} of ${proof.pinnedBlock.proofAttempts} attempts served and ${proof.pinnedBlock.proofsVerified} verified at ${recheck.pinned.hex}; factory implementation slot: ${pinnedObservation}`,
      result: pinnedObservation === "verified-at-agreed-header" ? "INFO" : pinnedObservation === "verified-value-differs" ? "MISMATCH" : "UNAVAILABLE",
      waiverRef: null,
      reason: pinnedProofReason(pinnedObservation)
    },
    {
      id: "eth-getproof-latest-observation",
      question: "Does a latest-tag proof verify against a header that two operators agree on?",
      required: false,
      block: latestBlocks[0] ?? null,
      source: `${OUTPUT.proofAvailability} latestObservation (${INPUT.proofLatest})`,
      expected: null,
      observed: `${proof.latestObservation.observation}${latestBlocks.length > 0 ? ` at block ${latestBlocks.join(", ")}` : ""}; served by ${proof.latestObservation.servedBy.join(", ") || "no endpoint"}`,
      result: proof.latestObservation.observation === "verified-at-agreed-header" ? "INFO" : "UNAVAILABLE",
      waiverRef: null,
      reason: "An observation about the block window, not a TAP-21 outcome. It does not prove the pinned read."
    },
    {
      id: "tap21-pins-present-in-text",
      question: "Are the TAP-21 X Layer values for the factory and its contracts in the TAP-21 text this gate read?",
      required: false,
      block: null,
      source: INPUT.tap21,
      expected: "every pinned value present",
      observed: Object.entries(TAP21_PINS)
        .map(([name, value]) => `${name} line(s) ${linesFor(value)}`)
        .join("; "),
      result: Object.values(TAP21_PINS).every((value) => linesOf(tap21Text, value).length > 0) ? "PASS" : "BLOCKED",
      waiverRef: null,
      reason: "The gate cites TAP-21 by line. The raw fetch is not byte-verified (TAP-21 was fetched 2026-12-01)."
    },
    pinCheck("tap21-pin-site-store-implementation", TAP21_PINS.siteStoreImplementation, agreedAddress(recheck.reads.siteStoreImplementationSlot), "site store implementation slot"),
    pinCheck("tap21-pin-processor-code-hash", TAP21_PINS.processorCodeHash, agreedValue(recheck.reads.processorCodeHash), "processor code hash"),
    pinCheck("tap21-pin-circuit-beacon-address", TAP21_PINS.circuitBeacon, agreedAddress(recheck.reads.processorBeaconSlot), "processor beacon slot"),
    pinCheck("tap21-pin-beacon-code-hash", TAP21_PINS.beaconCodeHash, agreedValue(recheck.reads.beaconCodeHash), "circuit beacon code hash"),
    pinCheck("tap21-pin-circuit-implementation", TAP21_PINS.circuitImplementation, agreedAddress(recheck.reads.beaconImplementationSlot1), "circuit beacon implementation slot"),
    {
      id: "capsule-provenance-labels",
      question: "Do the Phase 1 and Phase 3 capsules carry the WAIVED label without claiming verification?",
      required: false,
      block: null,
      source: input.capsules.map((capsule) => capsule.file.path).join("; "),
      expected: "state WAIVED, verified false",
      observed: input.capsules.map((capsule) => `${capsule.role}: state ${capsule.state ?? "missing"}, verified ${String(capsule.verified)}`).join("; "),
      result:
        input.capsules.length > 0 && input.capsules.every((capsule) => capsule.state === "WAIVED" && capsule.verified === false)
          ? "PASS"
          : "BLOCKED",
      waiverRef: null,
      reason: "The label is carried forward unchanged."
    },
    {
      id: "legal-notice-v2-not-deployed",
      question: "Does the official legal notice conflict with the live upgrade?",
      required: true,
      block: null,
      source: `${INPUT.waiverRecord} firstPartyRecords (legal notice)`,
      expected: null,
      observed: waiver.firstPartyRecords.find((record) => record.conflictsWithOnChainUpgrade === true)?.statement ?? "no conflict recorded",
      result: waiver.firstPartyRecords.some((record) => record.conflictsWithOnChainUpgrade === true) ? "BLOCKED" : "PASS",
      waiverRef: riskRef(waiver, "official site says v2.0 is not deployed"),
      reason: "A first-party conflict recorded by the waiver. The waiver accepts it as a risk."
    },
    {
      id: "third-party-leads",
      question: "Do third-party repositories name the live implementation?",
      required: false,
      block: null,
      source: `${INPUT.waiverRecord} thirdPartyLeads`,
      expected: null,
      observed: `${waiver.thirdPartyLeads.length} leads, ${waiver.thirdPartyLeads.filter((lead) => lead.authoritative).length} authoritative`,
      result: "INFO",
      waiverRef: null,
      reason: "Third-party leads are not authoritative. The waiver record notes that they predate the upgrade or do not name it."
    }
  ];
}

/** Reason text for the pinned-block proof check. None of these states is a TAP-21 outcome. */
function pinnedProofReason(observation: PinnedObservation): string {
  switch (observation) {
    case "verified-at-agreed-header":
      return "A served proof verifies against the header that two operators agree on, and its value equals the agreed value. The verifier does not yet meet TAP-21 conformance (PHASE4.md section 6), so no TAP-21 outcome is assigned.";
    case "verified-value-differs":
      return "A served proof verifies against the agreed header, but its value differs from the agreed value. It is recorded as an observation, not a TAP-21 proof-mismatch, because the verifier does not yet meet TAP-21 conformance. Investigate before relying on any read at the pinned block.";
    case "verified-no-agreed-value":
      return "A served proof verifies against the agreed header, but no value is agreed for the slot to compare it with.";
    default:
      return "TAP-21 section 8.2: proof-unavailable. Proof support is optional (TAP-21 section 2 item 1), so this does not block the gate. No read at the pinned block can be called proof-verified.";
  }
}

/** Any result other than PASS leaves a required item open. Only a waiver entry can close it. */
function isResidual(result: CheckResult): boolean {
  return result !== "PASS";
}

/** WAIVED only when a required item is open and every open required item has a waiver entry. Pure. */
export function decideGate(checks: GateCheck[]): { result: GateResult; residual: GateCheck[] } {
  const residual = checks.filter((check) => check.required && isResidual(check.result));
  const covered = residual.length > 0 && residual.every((check) => check.coveredBy !== null);
  return { result: covered ? "WAIVED" : "BLOCKED", residual };
}

function feasibilityReason(waiver: WaiverRecord): string {
  const checks = waiver.checks;
  return `Feasibility is not waived and stays as recorded: factoryImplementationCompatibility ${checks.factoryImplementationCompatibility ?? "not recorded"}, overallFeasibilityGate ${checks.overallFeasibilityGate ?? "not recorded"}, containerOpened ${checks.containerOpened ?? "not recorded"}. Publication stays blocked by Phase 2 Blockers 1 to 3.`;
}

function reasonsFor(result: GateResult, residual: GateCheck[], waiver: WaiverRecord, applies: boolean): string[] {
  if (residual.length === 0) {
    return ["Every required item is PASS, but Phase 4 defines no PASS state for factory provenance, so the result is BLOCKED."];
  }
  const items = residual.map((check) => `${check.id}: ${check.reason}`);
  if (result === "WAIVED") {
    return [
      `WAIVED, not PASS. All ${residual.length} required items that are not PASS are covered by the user's waiver (${waiver.userWaiver.decidedOn}).`,
      ...items,
      feasibilityReason(waiver)
    ];
  }
  const uncovered = residual.filter((check) => check.coveredBy === null).map((check) => check.id);
  return [
    `BLOCKED. ${applies ? "" : "The waiver does not apply to the live implementation. "}Uncovered items: ${uncovered.join(", ")}.`,
    ...items
  ];
}

/**
 * Evaluates the factory provenance gate from recorded evidence. Pure: no network access, no file access.
 * The result is WAIVED or BLOCKED. PASS cannot be returned.
 */
export function evaluateFactoryGate(input: GateInputs): GateReport {
  const live = liveFacts(input.recheck);
  const scopeImplementation = input.waiver.runtime.factory.implementationObserved.toLowerCase();
  const appliesToLiveImplementation =
    input.waiver.userWaiver.state === "WAIVED" &&
    sameHex(input.waiver.runtime.factory.address, ADDRESS.factoryProxy) &&
    live.implementation !== null &&
    sameHex(live.implementation, scopeImplementation);
  const checks: GateCheck[] = buildDrafts(input, live).map(({ waiverRef, ...check }) => ({
    ...check,
    coveredBy: appliesToLiveImplementation && waiverRef !== null ? waiverRef : null
  }));
  const { result, residual } = decideGate(checks);
  return {
    schemaVersion: "phase4-factory-provenance-gate/v1",
    label: PHASE4_LABEL,
    gate: {
      name: "Factory provenance (X Layer factory)",
      chain: "X Layer",
      chainId: 196,
      factoryProxy: ADDRESS.factoryProxy,
      pinnedBlock: input.recheck.pinned.block,
      pinnedBlockHex: input.recheck.pinned.hex,
      liveImplementation: live.implementation,
      owner: live.owner,
      isSealed: live.sealed
    },
    result,
    neverPass: true,
    reasons: reasonsFor(result, residual, input.waiver, appliesToLiveImplementation),
    waiver: {
      state: input.waiver.userWaiver.state,
      decidedBy: input.waiver.userWaiver.decidedBy,
      decidedOn: input.waiver.userWaiver.decidedOn,
      scope: input.waiver.userWaiver.scope,
      scopeImplementation,
      appliesToLiveImplementation,
      waivedChecks: input.waiver.userWaiver.waivedChecks,
      acceptedRisks: input.waiver.userWaiver.acceptedRisks
    },
    checks,
    notRun: NOT_RUN,
    context: {
      factoryImplementationCompatibility: input.waiver.checks.factoryImplementationCompatibility ?? "not recorded",
      containerOpened: input.waiver.checks.containerOpened ?? "not recorded",
      overallFeasibilityGate: input.waiver.checks.overallFeasibilityGate ?? "not recorded",
      note: "The user's waiver does not cover these three items. They stay as recorded, and this gate does not decide them."
    },
    capsules: input.capsules,
    phaseEvidence: input.phaseEvidence,
    files: input.files
  };
}
