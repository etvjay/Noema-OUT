// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Reads the recorded evidence that the factory provenance gate uses. Read-only: no network calls, no writes.
import type { Hex } from "viem";
import { ADDRESS, ERC1967_IMPLEMENTATION_SLOT, INPUT } from "./constants";
import type { CapsuleProvenance, GateInputs, PhaseEvidence, WaiverRecord } from "./gate";
import { fileRef, readJson, readText, type FileRef } from "./io";
import { repoPath } from "./paths";
import { buildProofAvailability } from "./proof";
import { loadProofLatest, loadRecheck, loadSourcify } from "./rpc-evidence";

/** Text the gate cites from the earlier phases. found is false when the cited text is missing; the report records that. */
export const PHASE_TEXT: Array<Omit<PhaseEvidence, "found">> = [
  {
    phase: "0",
    path: INPUT.phase0Doc,
    needle: "Sourcify returns 404",
    status: "BLOCKED",
    claim: "Phase 0 recorded Sourcify 404 for the live factory implementation. Phase 4 re-checked it on 2026-12-02 (sourcify-recheck-output.json)."
  },
  {
    phase: "0",
    path: INPUT.phase0Doc,
    needle: "Missing from this pull",
    status: "NOTE",
    claim: "Phase 0 reported TAP-21 as missing. Superseded: the TAP-21 text is in okx-tapeout-docs and was read by this gate."
  },
  {
    phase: "0",
    path: INPUT.phase0Doc,
    needle: "**`WAIVED`, not `PASS`**",
    status: "WAIVED",
    claim: "Phase 0 labels factory provenance WAIVED, not PASS."
  },
  {
    phase: "1",
    path: INPUT.phase1Exit,
    needle: "| 9 | Factory provenance WAIVED labeling | PASS |",
    status: "PASS",
    claim: "Phase 1 criterion 9: factory provenance is labelled WAIVED, not PASS."
  },
  {
    phase: "1",
    path: INPUT.phase1Exit,
    needle: "| 8 | Deployed circuit matches local AND model | **FAIL** |",
    status: "FAIL",
    claim: "Phase 1 criterion 8 FAIL: the deployed circuit is XOR, not AND. Not a provenance item; listed for completeness."
  },
  {
    phase: "2",
    path: INPUT.phase2Blockers,
    needle: "## Blocker 3",
    status: "BLOCKED",
    claim: "Phase 2 Blocker 3: the factory is not sealed and its owner is a 3-of-5 Safe. Only the TapeOut owner can act."
  },
  {
    phase: "2",
    path: INPUT.phase2Blockers,
    needle: "## Blocker 1",
    status: "BLOCKED",
    claim: "Phase 2 Blocker 1: publication needs 11,000,000 BEM base units (0.11 BEM). Not a provenance item."
  },
  {
    phase: "2",
    path: INPUT.phase2Blockers,
    needle: "## Blocker 2",
    status: "BLOCKED",
    claim: "Phase 2 Blocker 2: publication needs 2 Transistors id 0. Not a provenance item."
  }
];

export function capsuleProvenance(role: string, path: string): CapsuleProvenance {
  const capsule = readJson<{ provenance?: { state?: unknown; verified?: unknown; implementation?: unknown } }>(repoPath(path));
  const provenance = capsule.provenance;
  return {
    role,
    file: fileRef(path),
    state: typeof provenance?.state === "string" ? provenance.state : null,
    verified: typeof provenance?.verified === "boolean" ? provenance.verified : null,
    implementation: typeof provenance?.implementation === "string" ? provenance.implementation : null
  };
}

/** Repository-relative paths of the files the gate report names, without duplicates. */
export function gateInputPaths(): string[] {
  const paths = [
    INPUT.rpcRecheck,
    INPUT.sourcifyRecheck,
    INPUT.proofLatest,
    INPUT.waiverRecord,
    INPUT.tap21,
    INPUT.phase1Capsule,
    INPUT.phase3Capsule,
    ...PHASE_TEXT.map((item) => item.path)
  ];
  return [...new Set(paths)];
}

/** Reads every gate input from disk and builds the proof-availability receipt from the recorded RPC evidence. No network calls. */
export function loadGateInputs(): GateInputs {
  const recheck = loadRecheck(repoPath(INPUT.rpcRecheck));
  const sourcify = loadSourcify(repoPath(INPUT.sourcifyRecheck));
  const latest = loadProofLatest(repoPath(INPUT.proofLatest));
  const waiver = readJson<WaiverRecord>(repoPath(INPUT.waiverRecord));
  const tap21Text = readText(repoPath(INPUT.tap21));
  const proof = buildProofAvailability({
    recheck,
    latest,
    files: { rpcRecheck: fileRef(INPUT.rpcRecheck), proofLatest: fileRef(INPUT.proofLatest) },
    target: { address: ADDRESS.factoryProxy, slot: ERC1967_IMPLEMENTATION_SLOT as Hex, what: "factory EIP-1967 implementation slot" }
  });
  const textByPath = new Map<string, string>();
  const phaseEvidence: PhaseEvidence[] = PHASE_TEXT.map((item) => {
    const text = textByPath.get(item.path) ?? readText(repoPath(item.path));
    textByPath.set(item.path, text);
    return { ...item, found: text.includes(item.needle) };
  });
  const capsules = [capsuleProvenance("phase1", INPUT.phase1Capsule), capsuleProvenance("phase3", INPUT.phase3Capsule)];
  const files: FileRef[] = gateInputPaths().map((path) => fileRef(path));
  return { recheck, sourcify, proof, waiver, tap21Text, capsules, phaseEvidence, files };
}
