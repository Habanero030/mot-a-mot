#!/usr/bin/env bash
# Build an unsigned XPI from a clean checkout. Used by the GitHub release workflow.
set -euo pipefail

VERSION="${1:-$(node -p "require('./package.json').version")}"
OUTPUT="mot-a-mot-${VERSION}.xpi"

rm -f "$OUTPUT"

zip -r -q "$OUTPUT" \
  manifest.json \
  background.html \
  popup.html \
  options.html \
  library.html \
  styles.css \
  src \
  README.md \
  LICENSE

echo "$OUTPUT"
