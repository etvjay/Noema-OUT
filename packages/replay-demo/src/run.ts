// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { jcs } from "../../capsule-replay/replay/canonical";
import { BASE_OBJECT } from "./base-object";
import { PHASE1_CAPSULE_PATH, PHASE3_CAPSULE_PATH, sha256OfFile } from "./capsule-tamper";
import { check, conflictCase, staleNavCase, tamperCase, type CaseCheck, type DemoResult, type FileRecord } from "./cases";
import { portfolioMandateConsumer } from "./consumers";
import { CONSUMER_TAG, LABEL_PRODUCT } from "./labels";
import { buildObjectReport } from "./object-view";
import { PINS } from "./pins";
import { productSectionIsClean, renderBody, untaggedDecisionLines, type BodyInput } from "./render";

type CoreResult = BodyInput & { files: FileRecord[] };

function fileRecord(role: string, path: string, absolutePath: string, pinned: string): FileRecord {
  const sha256 = sha256OfFile(absolutePath);
  return { role, path, sha256, pinnedSha256: pinned, matches: sha256 === pinned };
}

/** The capsule files the demo reads from disk, each with its recorded pin. Nothing is written. */
export function fileRecords(): FileRecord[] {
  return [
    fileRecord("Phase 1 capsule", "packages/object-model/phase1-capsule-final.json", PHASE1_CAPSULE_PATH, PINS.phase1CapsuleSha256),
    fileRecord("Phase 3 capsule", "packages/capsule-replay/capsule.json", PHASE3_CAPSULE_PATH, PINS.phase3CapsuleSha256)
  ];
}

function caseChecksOf(result: CoreResult): CaseCheck[] {
  return [...result.objectCases.flatMap((item) => item.checks), ...result.replayCase.checks];
}

/** Self-checks G.1 to G.9. G.8 and G.9 read the same body text the demo prints, so a bad printout fails here. */
function selfChecksOf(result: CoreResult, unchanged: boolean): CaseCheck[] {
  const body = renderBody(result);
  const cases = caseChecksOf(result);
  const casesPassed = cases.filter((item) => item.pass).length;
  const untagged = untaggedDecisionLines(body);
  const productAt = body.indexOf(LABEL_PRODUCT);
  const firstConsumerAt = body.findIndex((line) => line.startsWith(CONSUMER_TAG));
  const filesMatching = result.files.filter((file) => file.matches).length;
  const genuineRuns = result.replayCase.runs.slice(0, 2);
  return [
    check("G.1", result.object.roots.independentAgree, "objectRoot and evidenceRoot: vendored code and independent replay code agree"),
    check("G.2", result.object.roots.matchesPins, "the version 1 object reproduces the Phase 1 pins"),
    check("G.3", filesMatching === result.files.length, `capsule files match their recorded sha256 (${filesMatching}/${result.files.length})`),
    check("G.4", genuineRuns.length === 2 && genuineRuns.every((run) => run.overall === "PASS"), "the Phase 3 capsule replays PASS, with and without pins"),
    check("G.5", casesPassed === cases.length, `adversarial case checks PASS (${casesPassed}/${cases.length})`),
    check("G.6", unchanged, "the Phase 1 object is unchanged after every case runs"),
    check("G.7", result.consumer.label.startsWith(`${CONSUMER_TAG}:`), "the mandate reading is labelled CONSUMER"),
    check(
      "G.8",
      untagged.length === 0,
      untagged.length === 0 ? "every line that states a decision outcome carries the CONSUMER tag" : `untagged: ${untagged[0] ?? ""}`
    ),
    check(
      "G.9",
      productAt >= 0 && productAt < firstConsumerAt && productSectionIsClean(body),
      "the object comes first, and its section names no mandate, decision, or outcome"
    )
  ];
}

/** Runs the three adversarial cases, the consumer reading, and the self-checks. The Phase 1 object is never changed. */
export function runDemo(): DemoResult {
  const before = jcs(BASE_OBJECT);
  const object = buildObjectReport(BASE_OBJECT);
  const consumer = portfolioMandateConsumer(BASE_OBJECT);
  const objectCases = [staleNavCase(), conflictCase()];
  const replayCase = tamperCase();
  const files = fileRecords();
  const unchanged = jcs(BASE_OBJECT) === before;
  const core: CoreResult = { object, consumer, objectCases, replayCase, files };
  return { ...core, globalChecks: selfChecksOf(core, unchanged) };
}
