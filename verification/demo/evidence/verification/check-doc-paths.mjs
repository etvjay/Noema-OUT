// Checks that each file path cited in backticks in the submission documents exists.
// Run from the repository root: node verification/demo/evidence/verification/check-doc-paths.mjs
// A cited path with a folder must exist at the repository root.
// A bare file name must exist somewhere under the repository root.
// Skipped: commands, addresses, URLs, absolute paths, schema IDs such as phase4-deployment-manifest/v1,
// and the repository and branch names in NOT_FILES.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const WS = process.cwd();
const DOCS = [
  "verification/demo/README.md",
  "docs/frozen.md",
  "docs/submission.md",
  "docs/video-script.md",
  "verification/demo/PHASE6.md",
  "verification/demo/PHASE6-EXIT.md",
];
const FILE_LIKE = /\.(md|json|ts|mjs|js|sh|sha256|txt|log|yml|yaml|toml)$/;
const NOT_FILES = new Set(["etvjay/Noema", "etvjay/tapeout", "agent/bootstrap-foundation"]);

function namesUnder(dir, out = new Set()) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".git") continue;
    out.add(entry);
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) namesUnder(p, out);
  }
  return out;
}
const rootNames = new Set(readdirSync(WS));
const repoNames = namesUnder(WS);

let checked = 0;
const missing = [];
for (const doc of DOCS) {
  const path = join(WS, doc);
  if (!existsSync(path)) continue;
  const text = readFileSync(path, "utf8");
  for (const match of text.matchAll(/`([^`\n]+)`/g)) {
    const first = match[1].trim().split(/\s+/)[0].replace(/[,;:.)]+$/, "");
    if (NOT_FILES.has(first) || first.startsWith("/") || first.includes("github.com")) continue;
    if (/[*{}<>]|\.\.\.|:\/\/|^0x|\/v\d/.test(first)) continue;
    if (first.includes("/")) {
      checked += 1;
      if (!existsSync(join(WS, first))) missing.push(`${doc}: ${first}`);
    } else if (FILE_LIKE.test(first)) {
      checked += 1;
      if (!rootNames.has(first) && !repoNames.has(first)) missing.push(`${doc}: ${first} (no file of this name in the repository)`);
    }
  }
}
console.log(`checked ${checked} cited paths in ${DOCS.length} documents`);
console.log(missing.length === 0 ? "MISSING: none" : `MISSING ${missing.length}:\n${missing.join("\n")}`);
process.exitCode = missing.length === 0 ? 0 : 1;
