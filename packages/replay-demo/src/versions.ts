// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { Claim, EconomicObject, Evidence, ResolutionException } from "@noema/economic-kernel";
import { createNextVersion } from "@noema/noema-core";
import { CUSTODY_CLAIM, CUSTODY_EVIDENCE, NAV_CLAIM, OBJECT_ID, cloneObject } from "./base-object";
import { AS_OF_MS, HOUR_MS } from "./labels";

export const DENIAL_CLAIM = "claim:phase5-custody-denied";
export const DENIAL_EVIDENCE = "ev:phase5-custodian-statement";
export const CONFLICT_EXCEPTION = "exc:phase5-custody-conflict";

/** Case A, version 2: a refresh step marks the NAV claim STALE. The warning stays open. */
export function navMarkedStale(base: EconomicObject): EconomicObject {
  const claims = base.claims.map((claim): Claim => (claim.id === NAV_CLAIM ? { ...claim, state: "STALE" } : claim));
  return createNextVersion(base, { claims }, { nowMs: AS_OF_MS, reason: "NAV evidence is past its window" });
}

/**
 * Probe only. Returns the same version with one exception removed, so the effect of the removal can be read
 * without creating a new version. The input object is not changed.
 */
export function withoutException(object: EconomicObject, exceptionId: string): EconomicObject {
  return { ...cloneObject(object), exceptions: object.exceptions.filter((item) => item.id !== exceptionId) };
}

/**
 * Case B, version 2. A SYNTHETIC custodian statement says custody is false. The case records the conflict itself,
 * because the vendored code does not detect conflicts. The custody claim moves to CONFLICTING and is not replaced.
 */
export function custodyConflictVersion(base: EconomicObject): EconomicObject {
  const claims = base.claims.map((claim): Claim => (claim.id === CUSTODY_CLAIM ? { ...claim, state: "CONFLICTING" } : claim));
  const denial: Claim = {
    id: DENIAL_CLAIM,
    subject: OBJECT_ID,
    property: "collateral.custodied",
    value: false,
    state: "CONFLICTING",
    sourceRefs: [],
    evidenceRefs: [DENIAL_EVIDENCE],
    attestationRefs: [],
    createdAt: AS_OF_MS - 2 * HOUR_MS
  };
  const statement: Evidence = {
    id: DENIAL_EVIDENCE,
    type: "ATTESTATION",
    source: "src:phase5-synthetic-custodian-statement",
    contentHash: `0x${"4".repeat(64)}`,
    observedAt: AS_OF_MS - 3 * HOUR_MS,
    fetchedAt: AS_OF_MS - 2 * HOUR_MS,
    authority: "AUTHORIZED_ATTESTOR",
    freshness: "FRESH",
    metadata: { synthetic: true, note: "SYNTHETIC: written for the Phase 5 demo. Not a real custodian statement." }
  };
  const conflict: ResolutionException = {
    id: CONFLICT_EXCEPTION,
    objectId: OBJECT_ID,
    type: "EVIDENCE_CONFLICT",
    severity: "BLOCKING",
    affectedClaims: [CUSTODY_CLAIM, DENIAL_CLAIM],
    evidence: [CUSTODY_EVIDENCE, DENIAL_EVIDENCE],
    detectedAt: AS_OF_MS,
    status: "OPEN",
    resolutionOptions: ["Obtain a current custody confirmation from the registry", "Decide which statement governs"]
  };
  return createNextVersion(
    base,
    {
      claims: [...claims, denial],
      evidence: [...base.evidence, statement],
      exceptions: [...base.exceptions, conflict]
    },
    { nowMs: AS_OF_MS, reason: "custody filing and custodian statement disagree (SYNTHETIC)" }
  );
}
