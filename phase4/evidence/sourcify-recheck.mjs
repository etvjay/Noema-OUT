// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Read-only: HTTP GET only, to Sourcify. Re-checks whether a verified source binds the X Layer factory implementation.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "sourcify-recheck-output.json");
const ADDRESS = "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a";
const TIMEOUT_MS = 45000;
const REQUESTS = [
  { id: "chains", url: "https://sourcify.dev/server/chains" },
  { id: "full-match-metadata", url: `https://repo.sourcify.dev/contracts/full_match/196/${ADDRESS}/metadata.json` },
  { id: "partial-match-metadata", url: `https://repo.sourcify.dev/contracts/partial_match/196/${ADDRESS}/metadata.json` }
];

async function get(entry) {
  const target = new URL(entry.url);
  const record = { id: entry.id, scheme: target.protocol.replace(":", ""), host: target.host, path: target.pathname, httpStatus: null, error: null, bodyBytes: null, chain196Listed: null };
  const started = Date.now();
  try {
    const res = await fetch(entry.url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    record.httpStatus = res.status;
    const body = await res.text();
    record.bodyBytes = body.length;
    if (entry.id === "chains") {
      const list = JSON.parse(body);
      record.chain196Listed = Array.isArray(list) ? list.some((c) => String(c.chainId) === "196") : null;
    }
  } catch (error) {
    record.error = String(error?.cause?.message ?? error?.message ?? error).slice(0, 160);
  }
  record.ms = Date.now() - started;
  return record;
}

const calls = [];
for (const entry of REQUESTS) calls.push(await get(entry));
const out = {
  schemaVersion: "phase4-sourcify-recheck/v1",
  label: "Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).",
  runAt: new Date().toISOString(),
  chainId: 196,
  address: ADDRESS,
  method: "HTTP GET only (no keys, no signing, no transactions)",
  timeoutMs: TIMEOUT_MS,
  calls
};
writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(calls.map((c) => ({ id: c.id, httpStatus: c.httpStatus, error: c.error, chain196Listed: c.chain196Listed }))));
