// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { EconomicObject } from "@noema/economic-kernel";
import { PHASE1_SYNTHETIC_OBJECT } from "../../object-model/synthetic-object";

export const OBJECT_ID = "obj:phase1-custody-bond-2026";
export const CUSTODY_CLAIM = "claim:phase1-custody-verified";
export const NAV_CLAIM = "claim:phase1-nav-stale";
export const RATING_CLAIM = "claim:phase1-rating-inferred";
export const CUSTODY_EVIDENCE = "ev:phase1-custody-filing";
export const NAV_EVIDENCE = "ev:phase1-nav-legacy";
export const RATING_EVIDENCE = "ev:phase1-ai-analysis";
export const NAV_WARNING = "exc:phase1-nav-stale";

/** The Phase 1 object as recorded (version 1). Never mutate it. Clone it first. */
export const BASE_OBJECT: EconomicObject = PHASE1_SYNTHETIC_OBJECT;

export function cloneObject(object: EconomicObject): EconomicObject {
  return structuredClone(object);
}
