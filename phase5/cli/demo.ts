// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { renderDemo, renderObjectOnly } from "../src/render";
import { runDemo } from "../src/run";

const USAGE = "Usage: tsx cli/demo.ts [--object]\n  --object  print only section 1, the Economic Object";

/** Exit 0: every self-check PASS. Exit 1: a self-check FAILed. Exit 2: bad arguments. */
function main(): number {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--object")) {
    console.error(USAGE);
    return 2;
  }
  const result = runDemo();
  const passed = result.globalChecks.every((item) => item.pass);
  if (args.includes("--object")) {
    console.log(renderObjectOnly(result.object));
    console.log(`\nSelf-checks: ${passed ? "PASS" : "FAIL"}. Run without --object for the full report.`);
  } else {
    console.log(renderDemo(result));
  }
  return passed ? 0 : 1;
}

process.exitCode = main();
