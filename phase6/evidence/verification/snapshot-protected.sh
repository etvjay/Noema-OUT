#!/usr/bin/env bash
# Records sha256 of every file in the protected trees (node_modules excluded) and of the root-level files.
# Usage: snapshot-protected.sh <output-prefix>
# Writes <prefix>.trees.sha256 and <prefix>.root.sha256. Read-only with respect to the workspace.
set -u
WS="$(cd "$(dirname "$0")/../../.." && pwd)"
PREFIX="$1"
cd "$WS" || exit 1
for d in phase0 phase1 phase2 phase3 phase4 phase5 tapeout noema-private okx-tapeout-docs; do
  find "$d" \( -name node_modules -type d \) -prune -o -type f -print0
done | sort -z | xargs -0 sha256sum > "$PREFIX.trees.sha256"
find . -maxdepth 1 -type f -print0 | sort -z | xargs -0 sha256sum > "$PREFIX.root.sha256"
wc -l "$PREFIX.trees.sha256" "$PREFIX.root.sha256"
