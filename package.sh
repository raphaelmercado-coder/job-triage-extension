#!/usr/bin/env bash
# Build a clean, shareable .zip of the extension (only the files Chrome needs).
# Dev docs (CLAUDE.md, scaffold, prompt-source .md, etc.) are left out.
#
#   ./package.sh   ->  job-triage-v<version>.zip  (contains a job-triage/ folder)
#
# Recipient: unzip, then chrome://extensions -> Developer mode -> Load unpacked
# -> select the job-triage/ folder.

set -euo pipefail
cd "$(dirname "$0")"

VERSION=$(grep -o '"version"[[:space:]]*:[[:space:]]*"[^"]*"' manifest.json | head -1 | sed 's/.*"\([0-9.]*\)".*/\1/')
OUT="job-triage-v${VERSION}.zip"
STAGE="build/job-triage"

rm -rf build "$OUT"
mkdir -p "$STAGE"

# Only the shippable files.
cp manifest.json "$STAGE"/
cp README.md "$STAGE"/
cp -R src "$STAGE"/
cp -R assets "$STAGE"/

# Strip macOS cruft and internal dev docs (CONTEXT.md architecture notes).
find "$STAGE" -name '.DS_Store' -delete
find "$STAGE/src" -name '*.md' -delete

# Zip with the job-triage/ folder at the archive root.
( cd build && zip -r -X "../$OUT" job-triage >/dev/null )
rm -rf build

echo "Built $OUT"
echo "Contents:"
unzip -Z1 "$OUT"
