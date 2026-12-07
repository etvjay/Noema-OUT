import type { EconomicObject } from "@noema/economic-kernel";
import { economicObjectProjectionSchema } from "@noema/schemas";
import { formatZodIssues } from "./schema.js";

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUnixMillis(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

// Accepts a Noema object projection plus its two implicit timestamps, and nothing else.
export function parseEconomicObjectSnapshot(raw: unknown): EconomicObject {
  if (!isJsonObject(raw)) {
    throw new Error("economic object snapshot must be a JSON object");
  }
  const { createdAt, updatedAt, ...projection } = raw;
  if (!isUnixMillis(createdAt)) {
    throw new Error("createdAt must be a non-negative integer Unix millisecond timestamp");
  }
  if (!isUnixMillis(updatedAt)) {
    throw new Error("updatedAt must be a non-negative integer Unix millisecond timestamp");
  }
  if (updatedAt < createdAt) {
    throw new Error("updatedAt must not precede createdAt");
  }
  const parsed = economicObjectProjectionSchema.safeParse(projection);
  if (!parsed.success) {
    throw new Error(`invalid economic object snapshot: ${formatZodIssues(parsed.error)}`);
  }
  // The schema has validated every declared field. Zod types optional fields as possibly undefined, which
  // exactOptionalPropertyTypes rejects in EconomicObject, so the validated projection is cast once here.
  return { ...parsed.data, createdAt, updatedAt } as EconomicObject;
}
