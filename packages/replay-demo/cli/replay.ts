// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { relative, resolve } from "node:path";
import { replayCapsule, type ReplayOptions, type ReplayReport } from "../../capsule-replay/replay/verify";
import {
  PINNED_OPTIONS,
  PHASE3_CAPSULE_PATH,
  TAMPER_DESCRIPTIONS,
  TAMPER_NAMES,
  isTamperName,
  loadCapsule,
  tamperCapsule,
  type LoadedCapsule,
  type TamperName
} from "../src/capsule-tamper";
import { LABEL_ARTIFACT } from "../src/labels";
import { PINS } from "../src/pins";

const USAGE = [
  "Usage: tsx cli/replay.ts [--file=PATH] [--pinned] [--expect-object-root=0x...] [--expect-capsule-root=0x...] [--tamper=NAME]",
  "  --file=PATH                    capsule to replay (default: ../capsule-replay/phase3-capsule.json)",
  "  --pinned                       compare objectRoot and capsuleRoot with the pins in phase5/src/pins.ts",
  "  --expect-object-root=0x...     compare objectRoot with a value recorded outside this repository",
  "  --expect-capsule-root=0x...    compare capsuleRoot with a value recorded outside this repository",
  `  --tamper=NAME                  edit the capsule in memory first: ${TAMPER_NAMES.join(", ")}. Nothing is written.`,
  "Exit 0: every check PASS. Exit 1: a check FAILed. Exit 2: bad arguments, or the file cannot be read."
].join("\n");

interface CliOptions {
  file: string;
  pinned: boolean;
  expectObjectRoot?: string;
  expectCapsuleRoot?: string;
  tamper?: TamperName;
}

const FLAG = /^--([a-z-]+)(?:=(.*))?$/;
const VALUED_FLAGS = ["file", "expect-object-root", "expect-capsule-root"];

/** Applies one flag. Returns an error message for a bad flag, or undefined. */
function applyFlag(options: CliOptions, name: string, value: string | undefined): string | undefined {
  if (name === "pinned") {
    options.pinned = true;
    return undefined;
  }
  if (name === "tamper") {
    if (value === undefined || !isTamperName(value)) return `--tamper needs one of: ${TAMPER_NAMES.join(", ")}`;
    options.tamper = value;
    return undefined;
  }
  if (!VALUED_FLAGS.includes(name)) return `unknown option: --${name}`;
  if (value === undefined || value === "") return `--${name} needs a value`;
  if (name === "file") options.file = resolve(process.cwd(), value);
  else if (name === "expect-object-root") options.expectObjectRoot = value;
  else options.expectCapsuleRoot = value;
  return undefined;
}

function parseArgs(args: readonly string[]): CliOptions | string {
  const options: CliOptions = { file: PHASE3_CAPSULE_PATH, pinned: false };
  for (const arg of args) {
    const match = FLAG.exec(arg);
    if (match === null) return `unexpected argument: ${arg}`;
    const error = applyFlag(options, match[1] ?? "", match[2]);
    if (error !== undefined) return error;
  }
  return options;
}

function replayOptionsOf(options: CliOptions): ReplayOptions {
  const replay: ReplayOptions = options.pinned ? { ...PINNED_OPTIONS } : {};
  if (options.expectObjectRoot !== undefined) replay.expectedObjectRoot = options.expectObjectRoot;
  if (options.expectCapsuleRoot !== undefined) replay.expectedCapsuleRoot = options.expectCapsuleRoot;
  return replay;
}

function tryLoad(path: string): LoadedCapsule | string {
  try {
    return loadCapsule(path);
  } catch (error) {
    return `cannot read ${path}: ${(error as Error).message}`;
  }
}

function describePins(replay: ReplayOptions): string {
  const pins: string[] = [];
  if (replay.expectedObjectRoot !== undefined) pins.push(`objectRoot ${replay.expectedObjectRoot}`);
  if (replay.expectedCapsuleRoot !== undefined) pins.push(`capsuleRoot ${replay.expectedCapsuleRoot}`);
  return pins.length > 0
    ? pins.join("; ")
    : "none (internal checks only; use --pinned or --expect-... to compare with recorded roots)";
}

function modeLine(options: CliOptions): string {
  if (options.tamper === undefined) return "Mode: the capsule as stored";
  return `Mode: TAMPER ${options.tamper}, applied in memory only. ${TAMPER_DESCRIPTIONS[options.tamper]} The file on disk is not changed.`;
}

function printReport(options: CliOptions, loaded: LoadedCapsule, replay: ReplayOptions, report: ReplayReport): void {
  const passed = report.checks.filter((check) => check.result === "PASS").length;
  const lines = [
    LABEL_ARTIFACT,
    `Capsule: ${relative(process.cwd(), loaded.path)}, sha256 ${loaded.sha256}`,
    `File matches recorded pin: ${loaded.sha256 === PINS.phase3CapsuleSha256 ? "yes" : "NO"}`,
    modeLine(options),
    `Pins compared: ${describePins(replay)}`,
    "",
    ...report.checks.map((check) => `${check.result}  ${check.id}  ${check.detail}`),
    "",
    "Not re-checked by replay:",
    ...report.notRechecked.map((item) => `  - ${item}`)
  ];
  const unpinned = replay.expectedObjectRoot === undefined && replay.expectedCapsuleRoot === undefined;
  if (options.tamper === "forged" && unpinned) {
    lines.push("", "Note: a re-sealed forgery passes internal checks by design. Run again with --pinned to compare with the recorded roots.");
  }
  lines.push("", `OVERALL ${report.overall} (${passed}/${report.checks.length} checks passed)`);
  console.log(lines.join("\n"));
}

/** Exit 0: every check PASS. Exit 1: a check FAILed. Exit 2: bad arguments, or the file cannot be read. */
function main(): number {
  const parsed = parseArgs(process.argv.slice(2));
  if (typeof parsed === "string") {
    console.error(`${parsed}\n${USAGE}`);
    return 2;
  }
  const loaded = tryLoad(parsed.file);
  if (typeof loaded === "string") {
    console.error(loaded);
    return 2;
  }
  const input: unknown = parsed.tamper === undefined ? loaded.capsule : tamperCapsule(parsed.tamper, loaded.capsule);
  const replay = replayOptionsOf(parsed);
  const report = replayCapsule(input, replay);
  printReport(parsed, loaded, replay, report);
  return report.overall === "PASS" ? 0 : 1;
}

process.exitCode = main();
