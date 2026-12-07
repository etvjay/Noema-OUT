// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildCapsule } from "../../capsule-replay/src/capsule";
import { replayCapsule, type ReplayCapsule, type ReplayReport } from "../../capsule-replay/replay/verify";
import { NAV_EVIDENCE } from "./base-object";
import { PINS } from "./pins";

export const PHASE3_CAPSULE_PATH = fileURLToPath(new URL("../../capsule-replay/capsule.json", import.meta.url));

export const TAMPER_NAMES = ["nav-freshness", "eval-output", "forged"] as const;
export type TamperName = (typeof TAMPER_NAMES)[number];

export const TAMPER_DESCRIPTIONS: Record<TamperName, string> = {
  "nav-freshness": "The NAV evidence freshness flag is changed from STALE to FRESH. Nothing is re-sealed.",
  "eval-output": "The recorded local eval output is changed from 0x00 to 0x01. Nothing is re-sealed.",
  forged: "The NAV freshness flag is changed, then the whole capsule is rebuilt and re-sealed."
};

export function isTamperName(value: string): value is TamperName {
  return (TAMPER_NAMES as readonly string[]).includes(value);
}

export interface LoadedCapsule {
  path: string;
  sha256: string;
  capsule: ReplayCapsule;
}

/** Reads a capsule file and hashes its bytes. Nothing is written. */
export function loadCapsule(path: string = PHASE3_CAPSULE_PATH): LoadedCapsule {
  const bytes = readFileSync(path);
  return {
    path,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    capsule: JSON.parse(bytes.toString("utf8")) as ReplayCapsule
  };
}

export const PHASE1_CAPSULE_PATH = fileURLToPath(new URL("../../object-model/phase1-capsule-final.json", import.meta.url));

/** sha256 of a file's bytes, lower-case hex. Nothing is written. */
export function sha256OfFile(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** The pins replay compares against: the Phase 1 object root and the Phase 3 capsule root. */
export const PINNED_OPTIONS = {
  expectedObjectRoot: PINS.objectRoot,
  expectedCapsuleRoot: PINS.phase3CapsuleRoot
} as const;

/** Naive edit: the NAV evidence freshness flag in the subject object changes from STALE to FRESH. Nothing is re-sealed. */
export function navFreshnessEdit(capsule: ReplayCapsule): ReplayCapsule {
  const edited = structuredClone(capsule);
  const item = edited.subject.object.evidence.find((evidence) => evidence.id === NAV_EVIDENCE);
  if (item === undefined) {
    throw new Error(`capsule has no evidence item ${NAV_EVIDENCE}`);
  }
  item.freshness = "FRESH";
  return edited;
}

/** Naive edit: the recorded local eval output changes from 0x00 to 0x01. Nothing is re-sealed. */
export function evalOutputEdit(capsule: ReplayCapsule): ReplayCapsule {
  const edited = structuredClone(capsule);
  edited.execution.localEval.output = "0x01";
  return edited;
}

/** Consistent forgery: the same NAV edit, then the whole capsule is rebuilt and re-sealed by the Phase 3 builder. */
export function consistentForgery(capsule: ReplayCapsule): unknown {
  return buildCapsule({ object: navFreshnessEdit(capsule).subject.object });
}

const TAMPERS: Record<TamperName, (capsule: ReplayCapsule) => unknown> = {
  "nav-freshness": navFreshnessEdit,
  "eval-output": evalOutputEdit,
  forged: consistentForgery
};

export function tamperCapsule(name: TamperName, capsule: ReplayCapsule): unknown {
  return TAMPERS[name](capsule);
}

export function replayInternal(input: unknown): ReplayReport {
  return replayCapsule(input);
}

export function replayPinned(input: unknown): ReplayReport {
  return replayCapsule(input, { ...PINNED_OPTIONS });
}

export function failedIds(report: ReplayReport): string[] {
  return report.checks.filter((row) => row.result === "FAIL").map((row) => row.id);
}
