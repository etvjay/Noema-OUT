import type { EconomicObject } from "@noema/economic-kernel";
import { computeEvidenceCapsuleRoot } from "./builder.js";
import { parseEconomicObjectSnapshot } from "./object-snapshot.js";
import { verifyEvidenceCapsule, type CapsuleVerificationContext, type CapsuleVerificationState } from "./replay.js";
import { evidenceCapsuleSchema, formatZodIssues } from "./schema.js";
import type { EvidenceCapsule } from "./types.js";

// Untrusted input: capsules and object snapshots exactly as an importer received them.
export interface CapsuleBundle {
  capsules: unknown[];
  objects: unknown[];
}

export interface CapsuleChainLink {
  capsuleRoot: string;
  recomputedRoot: string;
  state: CapsuleVerificationState;
  issues: string[];
}

export interface CapsuleChainResult {
  state: CapsuleVerificationState;
  links: CapsuleChainLink[];
  issues: string[];
}

interface ChainWalk {
  links: CapsuleChainLink[];
  cycleAt: string | undefined;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function objectKey(id: string, version: number): string {
  return `${id}@${version}`;
}

function verifyLink(
  capsule: EvidenceCapsule,
  capsules: ReadonlyMap<string, EvidenceCapsule>,
  objects: ReadonlyMap<string, EconomicObject>
): CapsuleChainLink {
  const object = objects.get(objectKey(capsule.object.id, capsule.object.version));
  const predecessor = capsule.predecessorRoot === undefined ? undefined : capsules.get(capsule.predecessorRoot);
  const context: CapsuleVerificationContext = {
    ...(object === undefined ? {} : { object }),
    ...(predecessor === undefined ? {} : { predecessor })
  };
  const verification = verifyEvidenceCapsule(capsule, context);
  return {
    capsuleRoot: capsule.capsuleRoot,
    recomputedRoot: computeEvidenceCapsuleRoot(capsule),
    state: verification.state,
    issues: verification.issues
  };
}

function indexCapsules(rawCapsules: readonly unknown[], structural: string[]): Map<string, EvidenceCapsule> {
  const capsules = new Map<string, EvidenceCapsule>();
  rawCapsules.forEach((raw, index) => {
    const parsed = evidenceCapsuleSchema.safeParse(raw);
    if (!parsed.success) {
      structural.push(`capsules[${index}]: ${formatZodIssues(parsed.error)}`);
    } else if (capsules.has(parsed.data.capsuleRoot)) {
      structural.push(`capsules[${index}]: duplicate capsuleRoot ${parsed.data.capsuleRoot}`);
    } else {
      capsules.set(parsed.data.capsuleRoot, parsed.data);
    }
  });
  return capsules;
}

function indexObjects(rawObjects: readonly unknown[], structural: string[]): Map<string, EconomicObject> {
  const objects = new Map<string, EconomicObject>();
  rawObjects.forEach((raw, index) => {
    let object: EconomicObject;
    try {
      object = parseEconomicObjectSnapshot(raw);
    } catch (error) {
      structural.push(`objects[${index}]: ${errorMessage(error)}`);
      return;
    }
    const key = objectKey(object.id, object.version);
    if (objects.has(key)) {
      structural.push(`objects[${index}]: duplicate snapshot for ${key}`);
    } else {
      objects.set(key, object);
    }
  });
  return objects;
}

function walkChain(
  headRoot: string,
  capsules: ReadonlyMap<string, EvidenceCapsule>,
  objects: ReadonlyMap<string, EconomicObject>
): ChainWalk {
  const links: CapsuleChainLink[] = [];
  const visited = new Set<string>();
  let cursor: string | undefined = headRoot;
  while (cursor !== undefined) {
    if (visited.has(cursor)) {
      return { links, cycleAt: cursor };
    }
    visited.add(cursor);
    const capsule = capsules.get(cursor);
    if (capsule === undefined) {
      break;
    }
    links.push(verifyLink(capsule, capsules, objects));
    cursor = capsule.predecessorRoot;
  }
  return { links, cycleAt: undefined };
}

function chainState(
  structural: string[],
  cycled: boolean,
  requestedFound: boolean,
  links: CapsuleChainLink[]
): CapsuleVerificationState {
  const failed = structural.length > 0 || cycled || links.some((link) => link.state === "FAIL");
  const unresolved = !requestedFound || links.some((link) => link.state === "INDETERMINATE");
  if (failed) {
    return "FAIL";
  }
  return unresolved ? "INDETERMINATE" : "PASS";
}

// Walks from the requested capsule along recorded predecessor links, verifying each link against the supplied object
// snapshot and predecessor. The walk stops at genesis, at a predecessor the bundle does not hold, or at a cycle.
// Malformed or duplicate bundle entries fail the chain even when the walk never reaches them.
export function verifyCapsuleChain(headRoot: string, bundle: CapsuleBundle): CapsuleChainResult {
  const structural: string[] = [];
  const capsules = indexCapsules(bundle.capsules, structural);
  const objects = indexObjects(bundle.objects, structural);

  const requestedFound = capsules.has(headRoot);
  const walk: ChainWalk = requestedFound ? walkChain(headRoot, capsules, objects) : { links: [], cycleAt: undefined };
  const { links, cycleAt } = walk;

  const issues: string[] = [...structural];
  if (!requestedFound) {
    issues.push(`requested capsule ${headRoot} is not in the bundle`);
  }
  if (cycleAt !== undefined) {
    issues.push(`recorded predecessor links form a cycle at ${cycleAt}`);
  }
  for (const link of links) {
    issues.push(...link.issues.map((issue) => `${link.capsuleRoot}: ${issue}`));
  }

  const state = chainState(structural, cycleAt !== undefined, requestedFound, links);
  return { state, links, issues };
}
