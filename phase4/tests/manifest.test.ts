// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INPUT, OUTPUT, PHASE4_LABEL } from "../src/constants";
import { digestFile, readJson } from "../src/io";
import { repoPath } from "../src/paths";
import { MANIFEST_SCHEMA, STATUSES, verifyManifest, type DeploymentManifest } from "../src/manifest";
import { loadRecheck } from "../src/rpc-evidence";

const manifest = readJson<DeploymentManifest>(repoPath(OUTPUT.manifest));

function blockerNamed(id: string): DeploymentManifest["publicationBlockers"][number] {
  const found = manifest.publicationBlockers.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`no publication blocker ${id}`);
  }
  return found;
}

describe("deployment manifest", () => {
  it("uses the schema and label this build writes", () => {
    expect(manifest.schemaVersion).toBe(MANIFEST_SCHEMA);
    expect(manifest.label).toBe(PHASE4_LABEL);
  });

  it("every listed file exists, and its sha256 and byte count match", () => {
    const problems = manifest.files
      .filter((entry) => {
        const path = repoPath(entry.path);
        if (!existsSync(path)) {
          return true;
        }
        const digest = digestFile(path);
        return digest.sha256 !== entry.sha256 || digest.bytes !== entry.bytes;
      })
      .map((entry) => entry.path);
    expect(problems).toEqual([]);
    expect(manifest.files.length).toBeGreaterThan(100);
  });

  it("passes every verification check on the saved file", () => {
    const outcome = verifyManifest(manifest);
    expect(outcome.checks.length).toBeGreaterThan(100);
    expect(outcome.failures).toEqual([]);
  });

  it("names the key file without listing it, and records that it was not opened", () => {
    expect(manifest.files.some((entry) => entry.path.endsWith("wallet.key"))).toBe(false);
    expect(manifest.excluded).toEqual([expect.objectContaining({ name: "wallet.key", opened: false })]);
  });

  it("lists publication blockers B1, B2, and B3 with their exact amounts and addresses", () => {
    expect(manifest.publicationBlockers.map((item) => item.id)).toEqual(["B1", "B2", "B3"]);
    const b1 = blockerNamed("B1");
    expect(b1.amount).toBe("11000000 base units = 0.11 BEM");
    expect(b1.recipient).toBe("0xD8E03769d8620af7a11f485C48FC076Fc15cbf46");
    expect(b1.call).toBe("transfer(0xD8E03769d8620af7a11f485C48FC076Fc15cbf46, 11000000)");
    const b2 = blockerNamed("B2");
    expect(b2.amount).toBe("2 of token id 0");
    expect(b2.recipient).toBe("0xD8E03769d8620af7a11f485C48FC076Fc15cbf46");
    expect(b2.call).toContain("0, 2, 0x");
    const b3 = blockerNamed("B3");
    expect(b3.holder).toContain("isSealed() = 0");
    expect([b1.status, b2.status, b3.status]).toEqual(["blocked", "blocked", "blocked"]);
  });

  it("states Phase 4 results that match the receipts", () => {
    expect(manifest.phase4Results.gate.result).toBe("WAIVED");
    expect(manifest.phase4Results.gate.neverPass).toBe(true);
    expect(manifest.phase4Results.proof.pinnedBlock).toBe(loadRecheck(repoPath(INPUT.rpcRecheck)).pinned.block);
    expect(manifest.phase4Results.proof.proofsServed).toBe(0);
    expect(manifest.phase4Results.commitment.externalPinPublished).toBe(false);
    expect(manifest.phase4Results.hashing.vendoredReproducesRecordedRoots).toBe(true);
    expect(manifest.phase4Results.hashing.specListedReproducesRecordedRoots).toBe(false);
  });

  it("uses only the status vocabulary", () => {
    const statuses = [
      ...manifest.artifacts.map((item) => item.status),
      ...manifest.blocks.map((item) => item.status),
      ...manifest.addressIndex.map((item) => item.status),
      ...manifest.hashIndex.map((item) => item.status)
    ];
    expect(statuses.every((status) => STATUSES.includes(status))).toBe(true);
  });

  it("indexes an address that only a data file records, with its file and count", () => {
    const entry = manifest.addressIndex.find((item) => item.value === "0x35c6ecb626f32663ad3b11d4312cec17e6b854a6");
    expect(entry).toEqual(
      expect.objectContaining({
        status: "recorded",
        artifacts: [],
        files: [{ path: "phase2/create-processor/scan-processors-result.json", count: 3 }]
      })
    );
  });

  it("keeps the bytecode scan windows out of the address index, and gives a named address its artifact's status", () => {
    expect(manifest.addressIndex.some((item) => item.value.startsWith("0x04361015610011575f80"))).toBe(false);
    const fee = manifest.addressIndex.find((item) => item.value === "0xebecedea36e598b64e17f8d519eb77441c539f76");
    expect(fee).toEqual(expect.objectContaining({ status: "verified", artifacts: ["fee-treasury"] }));
  });

  it("fails when an address that a data file records is dropped from the index", () => {
    const changed = structuredClone(manifest);
    changed.addressIndex = changed.addressIndex.filter((item) => item.value !== "0x35c6ecb626f32663ad3b11d4312cec17e6b854a6");
    expect(verifyManifest(changed).failures.map((check) => check.id)).toContain("index:addresses");
  });

  it("fails when a recorded file digest is changed", () => {
    const changed = structuredClone(manifest);
    const entry = changed.files[0];
    if (entry === undefined) {
      throw new Error("manifest lists no files");
    }
    entry.sha256 = "0".repeat(64);
    expect(verifyManifest(changed).failures.map((check) => check.id)).toContain(`file:${entry.path}`);
  });

  it("fails when a recorded Phase 4 result is changed", () => {
    const changed = structuredClone(manifest);
    changed.phase4Results.gate.result = "PASS";
    expect(verifyManifest(changed).failures.map((check) => check.id)).toContain("phase4-results");
  });

  it("fails when a publication blocker is removed", () => {
    const changed = structuredClone(manifest);
    changed.publicationBlockers = changed.publicationBlockers.filter((item) => item.id !== "B2");
    expect(verifyManifest(changed).failures.map((check) => check.id)).toContain("blockers:present");
  });

  it("fails when a cited line moves", () => {
    const changed = structuredClone(manifest);
    const artifact = changed.artifacts[0];
    const source = artifact?.sources[0];
    if (artifact === undefined || source === undefined) {
      throw new Error("manifest has no cited artifact");
    }
    source.lines = [999999];
    expect(verifyManifest(changed).failures.map((check) => check.id)).toContain(`artifact:${artifact.id}`);
  });

  it("fails when a block named in a phase document is missing from the manifest", () => {
    const changed = structuredClone(manifest);
    changed.blocks = changed.blocks.filter((item) => item.number !== 77369722);
    expect(verifyManifest(changed).failures.map((check) => check.id)).toContain("coverage:blocks");
  });

  it("fails when an address named in a script has no artifact", () => {
    const changed = structuredClone(manifest);
    changed.artifacts = changed.artifacts.filter((item) => item.id !== "darwin-cpu");
    expect(verifyManifest(changed).failures.map((check) => check.id)).toContain("coverage:addresses");
  });
});
