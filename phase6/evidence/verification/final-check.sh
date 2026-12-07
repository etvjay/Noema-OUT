#!/usr/bin/env bash
# Final verification pass for the workspace (read-only except phase6 receipts and logs under phase6/evidence).
# Runs type checks and tests for phases 1 to 5 and the phase 6 suites and demos. Logs go to
# phase6/evidence/verification/final-2/. Each step prints "<label> EXIT=<code>" to summary.txt.
set -u
PHASE6_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
WS="$(cd "$PHASE6_DIR/.." && pwd)"
OUT="$PHASE6_DIR/evidence/verification/final-2"
SUM="$OUT/summary.txt"
rm -rf "$OUT"
mkdir -p "$OUT"
: > "$SUM"
echo "start $(date -u +%FT%TZ)" >> "$SUM"
echo "node $(node --version) npm $(npm --version)" >> "$SUM"
step() {
  label="$1"; dir="$2"; log="$3"; shift 3
  (cd "$WS/$dir" && "$@") > "$OUT/$log" 2>&1
  echo "$label EXIT=$?" >> "$SUM"
}
step "phase1 tsc" phase1 phase1-tsc.log npx tsc --noEmit
step "phase1 vitest" phase1 phase1-vitest.log npx vitest run
step "phase2 tsc" phase2 phase2-tsc.log npx tsc --noEmit
step "phase2 vitest" phase2 phase2-vitest.log npx vitest run
step "phase3 tsc" phase3 phase3-tsc.log npx tsc --noEmit
step "phase3 vitest" phase3 phase3-vitest.log npx vitest run
step "phase4 tsc" phase4 phase4-tsc.log npx tsc --noEmit
step "phase4 vitest" phase4 phase4-vitest.log npx vitest run
step "phase5 tsc" phase5 phase5-tsc.log npx tsc --noEmit
step "phase5 vitest" phase5 phase5-vitest.log npx vitest run
step "phase5 demo" phase5 phase5-demo.log npm run --silent demo
step "phase6 tsc" phase6 phase6-tsc.log npm run --silent typecheck
step "phase6 vitest offline" phase6 phase6-vitest.log npm test
step "phase6 vitest live" phase6 phase6-vitest-live.log npm run --silent test:live
step "phase6 demo offline" phase6 phase6-demo-offline.log npm run --silent demo:offline
step "phase6 demo with live check" phase6 phase6-demo-full.log npm run --silent demo
echo "end $(date -u +%FT%TZ)" >> "$SUM"
