#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null || ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 24 ? 0 : 1)'; then
  echo 'Node.js 24以上をインストールしてください。https://nodejs.org/' >&2
  exit 1
fi
exec node src/server.mjs
