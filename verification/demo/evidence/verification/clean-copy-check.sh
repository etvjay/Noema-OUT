#!/usr/bin/env bash
# Clean-copy check for the Phase 6 package. It reads the workspace and writes nothing there.
# Usage: bash clean-copy-check.sh links|nolinks
#   links    also recreates the workspace root node_modules links, with relative paths, inside the copy
#   nolinks  no root links at all, which is the state of a fresh clone
# It copies the folders the demo needs into phase6/evidence/clean-copy (no node_modules, no key files),
# installs each package from its own lock file in the copy, runs the checks, writes logs to
# phase6/evidence/verification/clean-copy/<mode>/, and deletes the copy.
set -u
MODE="${1:-}"
case "$MODE" in links|nolinks) ;; *) echo "usage: $0 links|nolinks" >&2; exit 2 ;; esac
PHASE6_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
ROOT="$(cd "$PHASE6_DIR/.." && pwd)"
DST="$PHASE6_DIR/evidence/clean-copy"
OUT="$PHASE6_DIR/evidence/verification/clean-copy/$MODE"
SUM="$OUT/summary.txt"
EXCL=(--exclude node_modules --exclude '*.key' --exclude '.env*' --exclude wallet.key)

rm -rf "$DST" "$OUT"
mkdir -p "$DST" "$OUT"
: > "$SUM"
note() { echo "$1 EXIT=$2" >> "$SUM"; }
step() {
  label="$1"; dir="$2"; log="$3"; shift 3
  (cd "$dir" && "$@") > "$log" 2>&1
  note "$label" "$?"
}
echo "mode $MODE" >> "$SUM"
echo "start $(date -u +%FT%TZ)" >> "$SUM"
echo "node $(node --version) npm $(npm --version)" >> "$SUM"

for p in tapeout phase1 phase2 phase3 phase4 phase5; do
  rsync -a "${EXCL[@]}" "$ROOT/$p/" "$DST/$p/" > "$OUT/rsync-$p.log" 2>&1
  note "copy $p" "$?"
done
rsync -a "${EXCL[@]}" --exclude /evidence "$PHASE6_DIR/" "$DST/phase6/" > "$OUT/rsync-phase6.log" 2>&1
note "copy phase6" "$?"
mkdir -p "$DST/phase0" && cp -p "$ROOT/phase0/PHASE0.md" "$DST/phase0/PHASE0.md"
note "copy phase0/PHASE0.md (read by a phase6 test)" "$?"

find "$DST" \( -name node_modules \) -prune -o \
  \( -name '*.key' -o -name '.env*' -o -name '*.pem' -o -name '*mnemonic*' \) -print > "$OUT/copy-key-like-names.txt" 2>/dev/null
echo "key-like names in copy: $(wc -l < "$OUT/copy-key-like-names.txt")" >> "$SUM"

find "$ROOT/tapeout" "$ROOT/phase0" "$ROOT/phase1" "$ROOT/phase2" "$ROOT/phase3" "$ROOT/phase4" "$ROOT/phase5" "$PHASE6_DIR" \
  \( -name node_modules -o -path "$PHASE6_DIR/evidence" \) -prune -o \
  \( -name '*.key' -o -name '.env*' -o -name '*.pem' -o -name '*mnemonic*' \) -print > "$OUT/key-like-names.txt" 2>/dev/null
echo "key-like names listed: $(wc -l < "$OUT/key-like-names.txt")" >> "$SUM"

for p in phase1 phase2 phase3 phase4 phase5 phase6; do
  step "npm ci $p" "$DST/$p" "$OUT/npm-ci-$p.log" npm ci --no-audit --no-fund
done

if [ "$MODE" = links ]; then
  mkdir -p "$DST/node_modules/@noema" "$DST/node_modules/@tapeout"
  for pkg in canonicalization economic-kernel noema-core schemas verification; do
    ln -sfn "../../tapeout/vendor/noema/packages/$pkg" "$DST/node_modules/@noema/$pkg"
  done
  ln -sfn "../../tapeout/adapters/tapeout" "$DST/node_modules/@tapeout/adapter"
  ln -sfn "../../tapeout/packages/evidence-capsules" "$DST/node_modules/@tapeout/evidence-capsules"
  for pkg in canonicalize viem zod; do
    ln -sfn "../phase1/node_modules/$pkg" "$DST/node_modules/$pkg"
  done
  note "relative root links created" "$?"
fi

step "phase5 demo" "$DST/phase5" "$OUT/phase5-demo.log" npm run --silent demo
step "phase5 tsc" "$DST/phase5" "$OUT/phase5-tsc.log" npx tsc --noEmit
step "phase5 vitest" "$DST/phase5" "$OUT/phase5-vitest.log" npx vitest run
step "phase1 tsc" "$DST/phase1" "$OUT/phase1-tsc.log" npx tsc --noEmit
step "phase1 vitest" "$DST/phase1" "$OUT/phase1-vitest.log" npx vitest run
step "phase2 tsc" "$DST/phase2" "$OUT/phase2-tsc.log" npx tsc --noEmit
step "phase2 vitest" "$DST/phase2" "$OUT/phase2-vitest.log" npx vitest run
step "phase3 tsc" "$DST/phase3" "$OUT/phase3-tsc.log" npx tsc --noEmit
step "phase3 vitest" "$DST/phase3" "$OUT/phase3-vitest.log" npx vitest run
step "phase4 receipt verify with pins" "$DST/phase4" "$OUT/phase4-receipt-verify.log" \
  npm run --silent receipt:verify -- \
  --expect-object-root=0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd \
  --expect-capsule-root=0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9 \
  --expect-commitment=0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3
step "phase6 typecheck" "$DST/phase6" "$OUT/phase6-tsc.log" npm run --silent typecheck
step "phase6 vitest offline" "$DST/phase6" "$OUT/phase6-vitest.log" npm test
step "phase6 vitest live" "$DST/phase6" "$OUT/phase6-vitest-live.log" npm run --silent test:live
step "phase6 demo offline" "$DST/phase6" "$OUT/phase6-demo-offline.log" npm run --silent demo:offline
step "phase6 demo with live check" "$DST/phase6" "$OUT/phase6-demo-full.log" npm run --silent demo

grep -rl "$HOME/workspace" "$DST" --exclude-dir=node_modules > "$OUT/absolute-path-hits.txt" 2>/dev/null
echo "files in copy that contain an absolute workspace path: $(wc -l < "$OUT/absolute-path-hits.txt")" >> "$SUM"

rm -rf "$DST"
note "remove clean copy" "$?"
echo "end $(date -u +%FT%TZ)" >> "$SUM"
