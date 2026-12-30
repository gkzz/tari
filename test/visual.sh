#!/usr/bin/env bash
set -euo pipefail

version=$(node -p 'require("@playwright/test/package.json").version')
mkdir -p test-results/visual test/e2e/snapshots
mounts=()
for path in src public package.json node_modules playwright.config.ts test; do
  mounts+=(-v "$PWD/$path:/work/$path:ro")
done
if [[ ${1:-} == --update-snapshots=changed ]]; then
  mounts+=(-v "$PWD/test/e2e/snapshots:/work/test/e2e/snapshots:rw")
fi

docker run --rm --init --network none --shm-size=1g \
  --user "$(id -u):$(id -g)" -e HOME=/tmp -e CI -w /work \
  "${mounts[@]}" -v "$PWD/test-results:/work/test-results:rw" \
  "mcr.microsoft.com/playwright:v$version-noble" \
  node node_modules/@playwright/test/cli.js test --project=visual "$@"
