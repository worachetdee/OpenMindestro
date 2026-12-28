#!/bin/bash
# Use the same frozen packages for the working tree and a fresh source copy.
set -eu -o pipefail
cd "$(dirname "$0")/.."
node -e 'if (process.versions.node.split(".")[0] !== "22") throw Error("Use Node.js 22")'
[[ "$(pnpm --version)" == 10.29.2 ]] || { echo 'Use pnpm 10.29.2.' >&2; exit 1; }

tmp=$(mktemp -d "${TMPDIR:-/tmp}/openmindestro-verify.XXXXXXXX")
trap 'rm -r -- "$tmp"' EXIT
mkdir "$tmp/home" "$tmp/tmp"
store=$(pnpm store path)
corepack="${COREPACK_HOME:-${XDG_CACHE_HOME:-$HOME/.cache}/node/corepack}"
bins="$(dirname "$(command -v node)")":"$(dirname "$(command -v pnpm)")":/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin
run_clean() {
  (
    cd "$tmp/source"
    env -i HOME="$tmp/home" PATH="$bins" TMPDIR="$tmp/tmp" CI=1 \
      COREPACK_HOME="$corepack" COREPACK_ENABLE_NETWORK=0 NEXT_TELEMETRY_DISABLED=1 \
      "$@"
  )
}

echo "Checking the working tree"
pnpm typecheck
pnpm build
node scripts/audit.mjs
pnpm test

echo "Checking a fresh source package with a clean home"
node scripts/package.mjs source "$tmp/source"
run_clean node scripts/audit-public-tree.mjs --self-test
run_clean node scripts/audit-public-tree.mjs .
run_clean pnpm install --frozen-lockfile --offline --store-dir "$store"
run_clean pnpm typecheck
run_clean pnpm build
run_clean node scripts/audit.mjs

# Compare the exact portable trees, including notices and the offline manifest.
node scripts/package.mjs web "$tmp/original-web"
run_clean node scripts/package.mjs web "$tmp/rebuilt-web"
diff -qr "$tmp/original-web" "$tmp/rebuilt-web"
echo "PASS byte-identical web package rebuilt from the source package"
# The Docker CLI locates the local socket via the host's HOME. Nothing from
# that directory is mounted in the browser container.
(cd "$tmp/source" && bash scripts/test.sh)
echo "PASS complete verification in the working tree and clean source copy"
