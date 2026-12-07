import { HASHING_VERSION, hashCanonical } from "@noema/canonicalization";
import type { EconomicObject, Hex as NoemaHex } from "@noema/economic-kernel";
import type { EvidenceCapsule, TapeOutIdentity } from "@tapeout/evidence-capsules";
import type { Address, Hex } from "viem";
import { XLAYER_CHAIN_ID, XLAYER_SITE_REGISTRY } from "./abi.js";
import {
  capsuleFile,
  encodeAppendChunk,
  encodePutFile,
  fitsSiteFile,
  splitIntoChunks,
  type CapsuleFile
} from "./capsule-file.js";
import { Refusal, type TapeOutReadClient } from "./client.js";
import { evaluatePolicy, type PolicyDeclaration } from "./evaluation.js";
import { readCapsuleIdentity } from "./identity.js";
import { checkCapsule, checkResume, compareStoredFile } from "./publication-verify.js";
import { asAddress, readSiteOpened, readSiteRegistry } from "./site-registry.js";

const PUBLICATION_BINDING_DOMAIN = "tapeout:publication-binding:v1";

// A request for the user's own wallet. The adapter never signs, sends, or broadcasts one.
export interface UnsignedStep {
  readonly chainId: number;
  readonly to: Address;
  readonly data: Hex;
  readonly description: string;
}

export interface PublicationRequest {
  client: TapeOutReadClient;
  capsule: EvidenceCapsule;
  object: EconomicObject;
  predecessor?: EvidenceCapsule;
  // The caller's own policy declaration. A completed evaluation in the capsule must reproduce under it.
  declaration: PolicyDeclaration;
}

export interface PublicationPreparation {
  state: "PASS" | "FAIL" | "BLOCKED";
  reason: string;
  issues: string[];
  bindingRoot: NoemaHex | null;
  steps: UnsignedStep[];
}

// Whether the factory provenance gate is open. TapeOut has not recorded provenance for the factory implementation, so
// the gate is closed for live data. Only tests open it, on a fake chain.
export interface PublicationGate {
  readonly factoryProvenanceRecorded: boolean;
}

const LIVE_GATE: PublicationGate = { factoryProvenanceRecorded: false };

// Prepares the publication of the capsule file as unsigned steps for the user's own wallet. Each step is one
// transaction. While the gate is closed, the preparation withholds the steps and reports why.
export async function prepareCapsulePublication(request: PublicationRequest): Promise<PublicationPreparation> {
  return preparePublication(request, LIVE_GATE);
}

// The checks stop at the first refusal, in this order: the capsule alone, the TapeOut identity, the recorded
// evaluation, the registry, and the file. The gate comes last, so each refusal above keeps its own reason.
export async function preparePublication(
  request: PublicationRequest,
  gate: PublicationGate
): Promise<PublicationPreparation> {
  const { client, capsule, object, predecessor, declaration } = request;
  const capsuleCheck = checkCapsule(capsule, object, predecessor);
  if (capsuleCheck !== undefined) {
    return refused(capsuleCheck.state, capsuleCheck.reason, capsuleCheck.issues);
  }
  try {
    const identity = await readCapsuleIdentity(client, capsule.tapeout);
    if (identity.state !== "PASS") {
      return refused(identity.state, identity.reason, []);
    }
    const reproduction = await reproduceEvaluation(client, capsule, declaration);
    if (reproduction !== undefined) {
      return reproduction;
    }
    const container = asAddress(identity.identity.containerAddress);
    const bindingRoot = bindingRootFor(capsule, identity.identity);
    return await planUpload({ client, capsule, container, bindingRoot, gate });
  } catch (error) {
    if (error instanceof Refusal) {
      return refused(error.state, error.reason, []);
    }
    throw error;
  }
}

interface UploadPlan {
  readonly client: TapeOutReadClient;
  readonly capsule: EvidenceCapsule;
  readonly container: Address;
  readonly bindingRoot: NoemaHex;
  readonly gate: PublicationGate;
}

// The registry decides what the capsule needs. An identical file needs no steps. A partly stored file of this capsule
// needs only the appendChunk steps after its last chunk. Any other file at the path is refused, because putFile would
// replace it. A missing file gets steps once the container is opened and the gate is open.
async function planUpload({
  client,
  capsule,
  container,
  bindingRoot,
  gate
}: UploadPlan): Promise<PublicationPreparation> {
  const file = capsuleFile(capsule);
  if (!fitsSiteFile(file.bytes.length)) {
    return refused("FAIL", "CAPSULE_TOO_LARGE", []);
  }
  await readSiteRegistry(client);
  const stored = await compareStoredFile(client, container, file);
  if (stored.state === "PASS") {
    return withheld("PASS", "ALREADY_PUBLISHED", bindingRoot);
  }
  let fromChunk = 0;
  if (stored.reason === "FILE_INCOMPLETE") {
    const resume = await checkResume(client, container, file);
    if (!resume.resumes) {
      return withheld("BLOCKED", "PATH_OCCUPIED", bindingRoot, resume.issues);
    }
    fromChunk = resume.fromChunk;
  } else if (stored.reason !== "FILE_NOT_FOUND") {
    return withheld("BLOCKED", "PATH_OCCUPIED", bindingRoot, stored.issues);
  }
  if (!(await readSiteOpened(client, container))) {
    return withheld("BLOCKED", "CONTAINER_NOT_OPENED", bindingRoot);
  }
  if (!gate.factoryProvenanceRecorded) {
    return withheld("BLOCKED", "FACTORY_PROVENANCE_UNRECORDED", bindingRoot);
  }
  return {
    state: "PASS",
    reason: "STEPS_PREPARED",
    issues: [],
    bindingRoot,
    steps: uploadSteps(file, container, fromChunk)
  };
}

// One putFile for the first chunk, then one appendChunk for each later chunk. A partly stored file continues at the
// chunk after its last, so its steps are appendChunk steps only. The user signs and sends each one.
function uploadSteps(file: CapsuleFile, container: Address, fromChunk: number): UnsignedStep[] {
  const chunks = splitIntoChunks(file.bytes);
  return chunks.slice(fromChunk).map((chunk, offset) => {
    const index = fromChunk + offset;
    return {
      chainId: XLAYER_CHAIN_ID,
      to: XLAYER_SITE_REGISTRY,
      data:
        index === 0
          ? encodePutFile({ container, path: file.path, contentType: file.contentType, sha256: file.sha256, chunk })
          : encodeAppendChunk({ container, path: file.path, expectIndex: index, chunk }),
      description: `${index === 0 ? "putFile" : "appendChunk"}: part ${index + 1} of ${chunks.length} of ${file.path}`
    };
  });
}

function bindingRootFor(capsule: EvidenceCapsule, identity: TapeOutIdentity): NoemaHex {
  return hashCanonical({
    domain: PUBLICATION_BINDING_DOMAIN,
    hashingVersion: HASHING_VERSION,
    capsuleRoot: capsule.capsuleRoot,
    predecessorRoot: capsule.predecessorRoot ?? null,
    identity: {
      chainId: identity.chainId,
      processorAddress: identity.processorAddress,
      circuitId: identity.circuitId,
      containerAddress: identity.containerAddress
    }
  });
}

// A completed evaluation is read again through the verified path under the caller's declaration. The capsule must
// record the result the chain returns, so publication never carries an evaluation the chain did not give.
// An unavailable evaluation has no result to reproduce, and it settles nothing.
async function reproduceEvaluation(
  client: TapeOutReadClient,
  capsule: EvidenceCapsule,
  declaration: PolicyDeclaration
): Promise<PublicationPreparation | undefined> {
  const { evaluation } = capsule;
  if (evaluation.state !== "COMPLETED") {
    return undefined;
  }
  if (
    declaration.policyRef !== capsule.policy.policyRef ||
    declaration.inputSchemaRef !== capsule.policy.inputSchemaRef
  ) {
    return refused("FAIL", "POLICY_MISMATCH", []);
  }
  const fresh = await evaluatePolicy({ client, declaration, input: evaluation.result.input });
  if (fresh.state !== "PASS") {
    return refused(fresh.state, fresh.reason ?? "EVALUATION_UNAVAILABLE", []);
  }
  if (fresh.evaluation.state !== "COMPLETED") {
    return refused("BLOCKED", fresh.evaluation.reason, []);
  }
  if (fresh.evaluation.resultRoot !== evaluation.resultRoot) {
    return refused("FAIL", "EVALUATION_NOT_REPRODUCED", [
      `evaluation.resultRoot: recorded ${evaluation.resultRoot} but the chain reproduces ${fresh.evaluation.resultRoot}`
    ]);
  }
  return undefined;
}

function refused(state: PublicationPreparation["state"], reason: string, issues: string[]): PublicationPreparation {
  return { state, reason, issues, bindingRoot: null, steps: [] };
}

function withheld(
  state: PublicationPreparation["state"],
  reason: string,
  bindingRoot: NoemaHex,
  issues: string[] = []
): PublicationPreparation {
  return { state, reason, issues, bindingRoot, steps: [] };
}
