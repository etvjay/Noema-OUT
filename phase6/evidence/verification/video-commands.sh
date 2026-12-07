#!/usr/bin/env bash
# Reruns the phase 5 commands that VIDEO-SCRIPT.md shows, and records each output and exit code.
# Usage: bash phase6/evidence/verification/video-commands.sh
# Needs `npm ci` in phase5/ first. Runs offline. Writes only under evidence/verification/video-commands/.
# The phase 6 demo (`npm run demo` in phase6/) is not rerun here, because it rewrites receipts/xlayer-readonly-latest.json.
set -u
PHASE6_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
ROOT="$(cd "$PHASE6_DIR/.." && pwd)"
OUT="$PHASE6_DIR/evidence/verification/video-commands"
SUM="$OUT/summary.txt"
rm -rf "$OUT"
mkdir -p "$OUT"
: > "$SUM"
echo "start $(date -u +%FT%TZ)" >> "$SUM"
echo "node $(node --version) npm $(npm --version)" >> "$SUM"
run() {
  name="$1"; shift
  (cd "$ROOT/phase5" && "$@") > "$OUT/$name.log" 2>&1
  echo "$name EXIT=$?" >> "$SUM"
}
run object-view npm run demo -- --object
run replay-pinned npm run replay -- --pinned
run replay-forged-pinned npm run replay -- --tamper=forged --pinned
run replay-forged npm run replay -- --tamper=forged
run demo-full npm run demo
echo "end $(date -u +%FT%TZ)" >> "$SUM"
