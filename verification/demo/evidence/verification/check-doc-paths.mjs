// Checks that each file path cited in backticks in the live documents exists.
// Run from the repository root: node verification/demo/evidence/verification/check-doc-paths.mjs
// A cited path with a folder must exist at the repository root, unless it is in
// EXCLUDED (paths intentionally outside this public repo: the workspace-only
// phases and dirs, private files, third-party doc copies, the excluded
// workbench, and the publishing wallet key, which is never committed).
// A bare file name must exist somewhere under the repository root.
// Historical records (docs/frozen.md, docs/audit-product-truth.md,
// verification/demo/PHASE6.md, verification/demo/PHASE6-EXIT.md) cite the
// workspace as it was and are not checked here.
// Skipped: commands, addresses, URLs, absolute paths, schema IDs such as
// phase4-deployment-manifest/v1, and the repository and branch names in NOT_FILES.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const WS = process.cwd();
const DOCS = [
  "README.md",
  "docs/submission.md",
  "docs/decisions.md",
  "docs/video-script.md",
  "docs/record-checklist.md",
  "docs/o2-pins.md",
  "verification/demo/README.md",
];
const FILE_LIKE = /\.(md|json|ts|mjs|js|sh|sha256|txt|log|yml|yaml|toml)$/;
const NOT_FILES = new Set(["etvjay/Noema", "etvjay/tapeout", "agent/bootstrap-foundation"]);
const EXCLUDED = [
  "phase7/",
  "phase8/",
  "phase9/",
  "phase10/",
  "phase12/",
  "phase13-",
  "noema-private/",
  "okx-tapeout-docs/",
  "tapeout/apps/web/",
  "out/",
  "next.config.ts",
  "REQUIREMENTS.md",
  "wallet.key",
];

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
    if (NOT_FILES.has(first) || first.startsWith("/") || first.startsWith("~") || first.includes("github.com")) continue;
    if (EXCLUDED.some((prefix) => first.startsWith(prefix) || first.endsWith(prefix))) continue;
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
