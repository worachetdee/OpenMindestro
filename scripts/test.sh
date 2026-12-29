#!/bin/bash
# Copy a packaged web build and browser checks into a disposable offline
# Linux container. No mounts, display sockets or host browser.
set -eu -o pipefail
cd "$(dirname "$0")/.."
# Playwright v1.62.0-noble. CI and contributors use the same browser engines.
case "$(uname -m)" in
  arm64|aarch64) digest=5361940f845a5077926d54746122f7b68a121cc2aa27df6241087b774203fc44 ;;
  x86_64|amd64) digest=02bbb2155cd7109e3e9c741941097ed1608cf8b6fa44ee2595896da2bdc1f471 ;;
  *) echo "The browser suite requires arm64 or amd64." >&2; exit 1 ;;
esac
image="mcr.microsoft.com/playwright@sha256:$digest"
if [[ "${1:-}" == --image ]]; then
  printf '%s\n' "$image"
  exit 0
fi
test -f apps/web/out/offline.json || { echo 'Run pnpm build first.' >&2; exit 1; }
unset DOCKER_CONTEXT DOCKER_TLS_VERIFY DOCKER_CERT_PATH
export COPYFILE_DISABLE=1
if [[ -S "$HOME/.docker/run/docker.sock" ]]; then
  export DOCKER_HOST="unix://$HOME/.docker/run/docker.sock"
elif [[ -S /var/run/docker.sock ]]; then
  export DOCKER_HOST="unix:///var/run/docker.sock"
else
  echo 'A running local Docker socket is required.' >&2
  exit 1
fi
docker image inspect "$image" >/dev/null || { echo "First install the public Linux browser image with docker pull $image" >&2; exit 1; }

tmp=$(mktemp -d "${TMPDIR:-/tmp}/openmindestro-browsers.XXXXXXXX")
trap 'rm -r -- "$tmp"' EXIT
mkdir "$tmp/apps"
node scripts/package.mjs web "$tmp/apps/web"
# Exercise the real Mac child entry point inside the isolated network namespace.
cp scripts/macos/launcher.cjs "$tmp/apps/web/"
if [[ "${1:-all}" == "model" ]]; then
  node scripts/model.mjs --check
  cp apps/web/SmolLM2-135M-Instruct-Q4_K_M.gguf "$tmp/apps/web/"
fi
jose=$(cd -P apps/web/node_modules/jose && pwd -P)
pw=$(cd -P node_modules/playwright && pwd -P)
core=$(cd -P "$pw/../playwright-core" && pwd -P)
flags=()
if [[ "$(uname)" == Darwin ]]; then flags+=(--no-xattrs); fi
tar ${flags[@]+"${flags[@]}"} -cf - \
  -C "$tmp" apps/web \
  -C "$PWD" tests \
  -C "$jose/../.." node_modules/jose \
  -C "$pw/../.." node_modules/playwright \
  -C "$core/../.." node_modules/playwright-core |
  docker run -e "OM_SUITE=${1:-all}" --rm -i --init --pull=never --network none \
    --cap-drop ALL --security-opt no-new-privileges --pids-limit 512 \
    --user pwuser --cpus 3 --memory 3000m --shm-size 512m "$image" timeout 900 bash -euc '
      test "$(uname)" = Linux && test "$(id -u)" != 0 && test ! -e /tmp/.X11-unix
      if printenv DISPLAY || printenv WAYLAND_DISPLAY; then exit 1; fi
      cd "$(mktemp -d)"
      tar xf -
      node tests/browser.mjs
    '
