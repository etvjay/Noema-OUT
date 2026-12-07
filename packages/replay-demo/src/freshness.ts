// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Phase 7 freshness rule (FROZEN O3, closed): evidence AGE is the single freshness source for the demo.
// The display, the derived status, the verifier, and the mandate all read age now. The declared freshness flag
// (evidence.freshness) is shown as a recorded field only; it decides nothing.
//
// Why age, not the flag: age is derived from observedAt and the as-of time, so it cannot be changed by editing a
// label. The flag is a label: the Phase 5 tamper case showed a one-word flag edit (STALE -> FRESH) changing the
// display while the evidence was still 60 days old.
//
// Scope limit, stated honestly: this rule lives in the demo layer. The vendored reducer (tapeout/vendor/noema)
// still reads claim states and exceptions, not evidence; Phase 7 feeds it claim states that age has already
// derived (ageNormalisedObject), so its output follows age. The vendored verifier already reads age when the flag
// is not STALE, and reads the flag first when it is STALE; on the recorded object both agree, and on a tampered
// flag the age check still FAILs. The sealed Phase 3 capsule keeps its Phase 3 flag-based displayRule text: that
// text is part of the sealed evidence section, and changing it would change the capsule root. Both rules agree on
// the recorded object (NAV STALE, custody VERIFIED, rating INFERRED_NOT_VERIFIED); they diverge only on tampered
// copies, where age now wins in the demo.
import type { Claim, EconomicObject, Evidence } from "@noema/economic-kernel";
import { reduceEconomicObject } from "@noema/noema-core";
import { AS_OF_MS, EVIDENCE_WINDOW_MS } from "./labels";
import { cloneObject } from "./base-object";

export const FRESHNESS_RULE =
  "Age is the single freshness source: evidence older than the 7-day window at the as-of time is stale, whatever its declared freshness flag says.";
export const FRESHNESS_WINDOW_DAYS = 7;

/** Age of one evidence item at the as-of time, in milliseconds. Negative when observed after as-of. */
export function evidenceAgeMs(item: Evidence, asOfMs: number = AS_OF_MS): number {
  return asOfMs - item.observedAt;
}

/** True when the evidence is within the window at the as-of time. Age only; the flag is not read. */
export function isWithinWindow(item: Evidence, asOfMs: number = AS_OF_MS, windowMs: number = EVIDENCE_WINDOW_MS): boolean {
  return evidenceAgeMs(item, asOfMs) <= windowMs;
}

/**
 * Display status of one claim, from age only. INFERRED claims are never VERIFIED. A claim whose referenced
 * evidence is past the window shows STALE_NOT_VERIFIED. The declared freshness flag is not read.
 */
export function displayStatusByAge(
  state: string,
  evidenceRefs: readonly string[],
  evidenceById: Map<string, Evidence>,
  asOfMs: number = AS_OF_MS,
  windowMs: number = EVIDENCE_WINDOW_MS
): string {
  if (state === "INFERRED") return "INFERRED_NOT_VERIFIED";
  const stale = evidenceRefs.some((id) => {
    const item = evidenceById.get(id);
    return item !== undefined && !isWithinWindow(item, asOfMs, windowMs);
  });
  if (stale) return "STALE_NOT_VERIFIED";
  if (state === "VERIFIED") return "VERIFIED";
  return `${state}_NOT_VERIFIED`;
}

/**
 * A copy of the object with claim states derived from evidence age: an OBSERVED claim whose referenced evidence
 * is past the window becomes STALE. No other state is changed, and the input object is not mutated. The recorded
 * object is never rewritten; this is the demo's derivation step before reduction.
 */
export function ageNormalisedObject(
  object: EconomicObject,
  asOfMs: number = AS_OF_MS,
  windowMs: number = EVIDENCE_WINDOW_MS
): EconomicObject {
  const next = cloneObject(object);
  const byId = new Map(next.evidence.map((item): [string, Evidence] => [item.id, item]));
  next.claims = next.claims.map((claim): Claim => {
    if (claim.state !== "OBSERVED") return claim;
    const stale = claim.evidenceRefs.some((id) => {
      const item = byId.get(id);
      return item !== undefined && !isWithinWindow(item, asOfMs, windowMs);
    });
    return stale ? { ...claim, state: "STALE" } : claim;
  });
  return next;
}

/**
 * Derived status with age as the single freshness source: age-normalise the claim states, then run the vendored
 * reducer. The vendored reducer itself is unchanged; the age derivation happens before it is called.
 */
export function reducedStatusByAge(
  object: EconomicObject,
  asOfMs: number = AS_OF_MS,
  windowMs: number = EVIDENCE_WINDOW_MS
): string {
  return reduceEconomicObject(ageNormalisedObject(object, asOfMs, windowMs)).status;
}
