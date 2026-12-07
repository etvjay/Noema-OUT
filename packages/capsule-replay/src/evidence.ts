// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { Evidence, EconomicObject } from "@noema/economic-kernel";

export interface EvidenceItemView {
  id: string;
  type: string;
  source: string;
  contentHash: string;
  observedAt: number;
  fetchedAt: number;
  authority: string;
  declaredFreshness: string;
  ageAtAsOfMs: number;
  referencedBy: string[];
}

export interface ClaimView {
  id: string;
  property: string;
  value: unknown;
  state: string;
  evidenceRefs: string[];
  displayStatus: string;
}

export interface ExceptionView {
  id: string;
  type: string;
  severity: string;
  status: string;
}

export interface EvidenceSection {
  effectiveTimeBasis: string;
  observationTimeBasis: string;
  asOfMs: number;
  items: EvidenceItemView[];
  claims: ClaimView[];
  verifiedClaimIds: string[];
  notVerifiedClaimIds: string[];
  inferredClaimIds: string[];
  exceptions: ExceptionView[];
  openExceptionIds: string[];
  displayRule: string;
}

export const DISPLAY_RULE =
  "VERIFIED only when the claim state is VERIFIED and no referenced evidence is declared STALE. " +
  "INFERRED claims are never VERIFIED. Other claims show their state with the suffix _NOT_VERIFIED.";

/** Display status of one claim. Stale or inferred state stays visible, never folded into VERIFIED. */
export function displayStatus(state: string, evidenceRefs: readonly string[], evidenceById: Map<string, Evidence>): string {
  if (state === "INFERRED") return "INFERRED_NOT_VERIFIED";
  if (evidenceRefs.some((id) => evidenceById.get(id)?.freshness === "STALE")) return "STALE_NOT_VERIFIED";
  if (state === "VERIFIED") return "VERIFIED";
  return `${state}_NOT_VERIFIED`;
}

/** Evidence section: effective time (observedAt) and observation time (fetchedAt) per item, claim states. */
export function deriveEvidenceSection(object: EconomicObject, asOfMs: number): EvidenceSection {
  const evidenceById = new Map(object.evidence.map((e) => [e.id, e] as const));
  const claims: ClaimView[] = object.claims.map((claim) => ({
    id: claim.id,
    property: claim.property,
    value: claim.value,
    state: claim.state,
    evidenceRefs: [...claim.evidenceRefs],
    displayStatus: displayStatus(claim.state, claim.evidenceRefs, evidenceById)
  }));
  const items: EvidenceItemView[] = object.evidence.map((e) => ({
    id: e.id,
    type: e.type,
    source: e.source,
    contentHash: e.contentHash,
    observedAt: e.observedAt,
    fetchedAt: e.fetchedAt,
    authority: e.authority,
    declaredFreshness: e.freshness ?? "UNKNOWN",
    ageAtAsOfMs: asOfMs - e.observedAt,
    referencedBy: object.claims.filter((c) => c.evidenceRefs.includes(e.id)).map((c) => c.id)
  }));
  const exceptions = object.exceptions.map((x) => ({ id: x.id, type: x.type, severity: x.severity, status: x.status }));
  return {
    effectiveTimeBasis: "evidence.observedAt",
    observationTimeBasis: "evidence.fetchedAt",
    asOfMs,
    items,
    claims,
    verifiedClaimIds: claims.filter((c) => c.displayStatus === "VERIFIED").map((c) => c.id),
    notVerifiedClaimIds: claims.filter((c) => c.displayStatus !== "VERIFIED").map((c) => c.id),
    inferredClaimIds: claims.filter((c) => c.state === "INFERRED").map((c) => c.id),
    exceptions,
    openExceptionIds: object.exceptions.filter((x) => x.status === "OPEN").map((x) => x.id),
    displayRule: DISPLAY_RULE
  };
}
