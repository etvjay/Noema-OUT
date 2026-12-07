// Generates the machine-readable JSON Schema (draft 2020-12) files for the
// Economic Object snapshot and the Evidence Capsule v3, from the kernel zod
// schemas — never hand-written, so the published schema cannot drift from
// what the readers accept.
//
// Sources of truth:
// - Economic Object: economicObjectProjectionSchema (@noema/schemas) plus the
//   snapshot's two implicit timestamps (createdAt, updatedAt), the shape
//   parseEconomicObjectSnapshot accepts.
// - Evidence Capsule: noemaV3CapsuleSchema (./src/v3.ts), with
//   subject.object pinned to the Economic Object schema above (the zod
//   schema leaves it z.unknown(); the JSON Schema names the real shape).
//
// Run from this package: ../../../phase9/node_modules/.bin/tsx scripts/generate-json-schemas.ts
// Writes phase9/schemas/object.schema.json + capsule.schema.json, and the
// byte-identical workbench copies in tapeout/apps/web/public/schema/.
// Regenerate after any kernel schema change; the copies must stay identical
// (phase9/scripts/validate-schemas.py checks that).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { economicObjectProjectionSchema } from "@noema/schemas";
import { noemaV3CapsuleSchema } from "../src/v3.js";

const REPO_ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const PHASE9_SCHEMAS = join(REPO_ROOT, "phase9", "schemas");
const WEB_PUBLIC_SCHEMAS = join(REPO_ROOT, "tapeout", "apps", "web", "public", "schema");

type JsonObject = Record<string, unknown>;

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function objectAt(root: JsonObject, path: string[]): JsonObject {
  let current: unknown = root;
  for (const key of path) {
    if (!isJsonObject(current) || !(key in current)) {
      throw new Error(`generated capsule schema is missing ${path.join(".")}`);
    }
    current = current[key];
  }
  if (!isJsonObject(current)) {
    throw new Error(`generated capsule schema: ${path.join(".")} is not an object`);
  }
  return current;
}

// The snapshot shape parseEconomicObjectSnapshot accepts: the projection
// plus its two implicit timestamps. updatedAt >= createdAt is enforced by
// the reader, not expressible in JSON Schema — the description says so.
function buildObjectSchema(): JsonObject {
  const snapshotSchema = z
    .object({
      ...economicObjectProjectionSchema.shape,
      createdAt: z.number().int().nonnegative(),
      updatedAt: z.number().int().nonnegative()
    })
    .strict();
  const json = z.toJSONSchema(snapshotSchema) as JsonObject;
  json.$id = "object.schema.json";
  json.title = "Noema Economic Object (snapshot)";
  json.description =
    "A sealed Noema Economic Object snapshot: the @noema/schemas projection plus createdAt/updatedAt. " +
    "The reader additionally requires updatedAt >= createdAt. Generated from the kernel zod schemas; do not hand-edit.";
  return json;
}

function buildCapsuleSchema(objectSchema: JsonObject): JsonObject {
  const json = z.toJSONSchema(noemaV3CapsuleSchema) as JsonObject;
  json.$id = "capsule.schema.json";
  json.title = "Noema Evidence Capsule v3 (proposed)";
  json.description =
    "A sealed Noema Evidence Capsule v3 (evidence-capsule/v3-noema-proposed). Proposed Noema artifact, NOT an " +
    "official TapeOut standard. Factory provenance: WAIVED, not PASS. subject.object is the Economic Object " +
    "snapshot in object.schema.json, embedded here as $defs/economicObject. Generated from the kernel zod " +
    "schemas; do not hand-edit.";
  const subjectObject = objectAt(json, ["properties", "subject", "properties", "object"]);
  // The zod schema leaves subject.object as z.unknown(); the JSON Schema
  // pins the real shape instead of accepting anything.
  for (const key of Object.keys(subjectObject)) delete subjectObject[key];
  subjectObject.$ref = "#/$defs/economicObject";
  const defs = objectAt(json, ["$defs"]);
  const embedded = { ...objectSchema };
  delete embedded.$schema;
  delete embedded.$id;
  defs.economicObject = embedded;
  return json;
}

function writeSchema(name: string, schema: JsonObject): void {
  const text = `${JSON.stringify(schema, null, 2)}\n`;
  for (const dir of [PHASE9_SCHEMAS, WEB_PUBLIC_SCHEMAS]) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), text, "utf8");
  }
  console.log(`${name}: ${text.length} bytes (phase9/schemas + apps/web/public/schema)`);
}

function main(): void {
  const objectSchema = buildObjectSchema();
  const capsuleSchema = buildCapsuleSchema(objectSchema);
  writeSchema("object.schema.json", objectSchema);
  writeSchema("capsule.schema.json", capsuleSchema);
}

main();
