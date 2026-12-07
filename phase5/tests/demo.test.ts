// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { renderDemo, renderObjectOnly } from "../src/render";
import { LABEL_ARTIFACT, LABEL_PRODUCT } from "../src/labels";
import { runDemo } from "../src/run";
import { runCli } from "./cli-support";

const OBJECT_HEADING = "1. THE ECONOMIC OBJECT";
const CASES_HEADING = "2. ADVERSARIAL CASES: WHAT HAPPENS TO THE OBJECT";
const CONSUMERS_HEADING = "3. CONSUMERS OF THE OBJECT (readers, not the product)";
const CHECKS_HEADING = "4. SELF-CHECKS";
const OUTCOME_WORD = /\b(ALLOW|BLOCK|CONDITIONAL)\b|\b[Dd]ecision\b/;
const MANDATE_OR_DECISION = /\b[Mm]andate\b|\b[Dd]ecision\b|\b(ALLOW|BLOCK|CONDITIONAL)\b/;

const result = runDemo();
const lines = renderDemo(result).split("\n");
const objectStart = lines.indexOf(OBJECT_HEADING);
const casesStart = lines.indexOf(CASES_HEADING);
const consumersStart = lines.indexOf(CONSUMERS_HEADING);
const checksStart = lines.indexOf(CHECKS_HEADING);

describe("demo self-checks", () => {
  it("runs nine self-checks, and every one passes", () => {
    expect(result.globalChecks.map((item) => item.id)).toEqual([
      "G.1", "G.2", "G.3", "G.4", "G.5", "G.6", "G.7", "G.8", "G.9"
    ]);
    expect(result.globalChecks.filter((item) => !item.pass)).toEqual([]);
  });
});

describe("the mandate is one consumer, not the product", () => {
  it("leads with the Economic Object, before any case or consumer", () => {
    expect(objectStart).toBeGreaterThanOrEqual(0);
    expect(casesStart).toBeGreaterThan(objectStart);
    expect(consumersStart).toBeGreaterThan(casesStart);
    expect(lines.indexOf(LABEL_PRODUCT)).toBeGreaterThan(objectStart);
    expect(lines.indexOf(LABEL_PRODUCT)).toBeLessThan(casesStart);
  });

  it("names no mandate, decision, or outcome in the object section", () => {
    for (const line of lines.slice(objectStart, casesStart)) {
      expect(line).not.toMatch(MANDATE_OR_DECISION);
    }
  });

  it("tags every line that states a decision outcome with CONSUMER, in sections 1 to 3", () => {
    // Section 4 names the words in its check descriptions (G.9), so the scan stops at its heading, as G.8 does.
    const body = lines.slice(0, checksStart);
    const untagged = body.filter((line) => OUTCOME_WORD.test(line) && !line.includes("CONSUMER"));
    expect(untagged).toEqual([]);
  });

  it("writes every line of the consumer section as a CONSUMER line", () => {
    const section = lines.slice(consumersStart + 1, checksStart).filter((line) => line.trim() !== "");
    expect(section.length).toBeGreaterThan(0);
    for (const line of section) expect(line.startsWith("CONSUMER")).toBe(true);
  });

  it("does not mention a mandate until the cases, after the product label", () => {
    const firstMandate = lines.findIndex((line) => /\b[Mm]andate\b/.test(line));
    expect(firstMandate).toBeGreaterThan(lines.indexOf(LABEL_PRODUCT));
    expect(firstMandate).toBeGreaterThan(objectStart);
  });

  it("keeps the object-only view free of consumer and decision lines", () => {
    const text = renderObjectOnly(result.object);
    expect(text).toContain(LABEL_ARTIFACT);
    expect(text).toContain(LABEL_PRODUCT);
    expect(text).not.toContain("CONSUMER");
    expect(text).not.toMatch(MANDATE_OR_DECISION);
  });
});

describe("cli/demo.ts", () => {
  it("exits 0, prints the label first, prints the object before the cases, and reports 9 of 9", () => {
    const run = runCli("cli/demo.ts");
    expect(run.status).toBe(0);
    expect(run.stdout.split("\n")[0]).toBe(LABEL_ARTIFACT);
    expect(run.stdout.indexOf(OBJECT_HEADING)).toBeLessThan(run.stdout.indexOf(CASES_HEADING));
    expect(run.stdout).toContain("OVERALL PASS (9/9 self-checks PASS)");
  }, 60000);

  it("--object prints section 1 only", () => {
    const run = runCli("cli/demo.ts", ["--object"]);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain(OBJECT_HEADING);
    expect(run.stdout).not.toContain(CASES_HEADING);
  }, 60000);

  it("exits 2 for an unknown argument", () => {
    expect(runCli("cli/demo.ts", ["--bogus"]).status).toBe(2);
  }, 60000);
});
