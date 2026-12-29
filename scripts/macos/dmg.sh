#!/bin/bash
# The default builds a local, ad hoc signed test image. Only --release submits to Apple.
set -euo pipefail
umask 022

release=false
if [[ "${1:-}" == --release ]]; then
  release=true
  shift
  : "${OPENMINDESTRO_SIGN_ID:?Set a Developer ID Application signing identity}"
  : "${OPENMINDESTRO_NOTARY_PROFILE:?Set a notarytool Keychain profile name}"
fi
[[ $# == 1 && "$(uname -s)" == Darwin ]] || {
  echo "Usage on macOS: bash scripts/macos/dmg.sh [--release] NEW-OUTPUT-DIRECTORY" >&2
  exit 2
}
dest=$(cd "$(dirname "$1")" && pwd -P)/$(basename "$1")
cd "$(dirname "$0")/../.."
repo=$(pwd -P)
[[ "$dest/" != "$repo/"* ]] || { echo "Use a directory outside the checkout." >&2; exit 2; }
mkdir -- "$dest"
version=$(node -p 'require("./package.json").version')
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
# Use a separate app identity so the old menu-bar launcher can keep running.
bundle=io.github.worachetdee.openmindestro.mac
name="OpenMindestro-$version-macOS-universal"
sign=(-s - --timestamp=none)
if $release; then
  sign=(-s "$OPENMINDESTRO_SIGN_ID" --timestamp)
else
  name="$name-local"
fi

work=$(mktemp -d "${TMPDIR:-/tmp}/openmindestro-image.XXXXXXXX")
work=$(cd "$work" && pwd -P)
volume="$work/volume"
mounted=false
cleanup() {
  if $mounted; then hdiutil detach "$volume" || return 1; fi
  rm -r -- "$work"
}
trap cleanup EXIT
mkdir "$volume" "$work/contents" "$work/OpenMindestro.iconset"
app="$work/contents/OpenMindestro.app"
contents="$app/Contents"
res="$contents/Resources"

node scripts/audit.mjs
node scripts/model.mjs --check
mkdir -p "$contents/MacOS" "$contents/Helpers" "$res"
install -m 644 apps/web/creator.json "$res/creator.json"
node scripts/package.mjs web "$res/web"
cp scripts/macos/launcher.cjs "$res/web/"
model=SmolLM2-135M-Instruct-Q4_K_M.gguf
install -m 644 "apps/web/$model" "$res/web/$model"

# Expand the official universal package without installing anything system-wide.
nodeVersion=v22.24.0
pkg="node-$nodeVersion.pkg"
sha=b6997016a18ab6921f48a2fcc1a9cf3740529208fa822fffbd4c017c02ac60ae
curl -fLsS --proto '=https' --proto-redir '=https' --retry 3 \
  "https://nodejs.org/dist/$nodeVersion/$pkg" -o "$work/$pkg"
(cd "$work" && echo "$sha  $pkg" | shasum -a 256 -c -)
pkgutil --check-signature "$work/$pkg" > "$work/receipt"
grep -F 'Developer ID Installer: Node.js Foundation (HX7739G8FX)' "$work/receipt"
pkgutil --expand-full "$work/$pkg" "$work/node"
runtime="$work/node/$pkg/Payload/usr/local/bin/node"
codesign --verify --all-architectures --strict "$runtime"
cp "$work/node/Resources/license.rtf" "$res/web/notices/Node-LICENSE.rtf"

# The server's HTTP client uses V8 and WebAssembly. Only the runtime gets the
# single executable-memory permission needed by its architecture.
for arch in arm64 x86_64; do
  permission=allow-jit
  if [[ $arch == x86_64 ]]; then permission=allow-unsigned-executable-memory; fi
  cat > "$work/$arch.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict><key>com.apple.security.cs.$permission</key><true/></dict></plist>
PLIST
  xcrun lipo "$runtime" -thin "$arch" -output "$work/server-$arch"
  codesign --force "${sign[@]}" --options runtime --identifier "$bundle.server" \
    --entitlements "$work/$arch.plist" "$work/server-$arch"
  xcrun swiftc -O -swift-version 5 -target "$arch-apple-macos13.0" \
    scripts/macos/{Launcher,Workspace,WorkspaceWindow,AppleModel}.swift -o "$work/launch-$arch"
done
xcrun lipo -create "$work/server-arm64" "$work/server-x86_64" -output "$contents/Helpers/server"
xcrun lipo -create "$work/launch-arm64" "$work/launch-x86_64" -output "$contents/MacOS/OpenMindestro"
xcrun swift scripts/macos/Artwork.swift "$work"
iconutil -c icns "$work/OpenMindestro.iconset" -o "$res/OpenMindestro.icns"
cat > "$contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>OpenMindestro</string>
  <key>CFBundleIdentifier</key><string>$bundle</string>
  <key>CFBundleExecutable</key><string>OpenMindestro</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleIconFile</key><string>OpenMindestro.icns</string>
  <key>CFBundleShortVersionString</key><string>$version</string>
  <key>CFBundleVersion</key><string>$version</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleLocalizations</key>
  <array><string>en</string><string>ja</string><string>th</string><string>zh-Hans</string><string>zh-Hant</string></array>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSPrincipalClass</key><string>NSApplication</string>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
  <key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST
plutil -lint "$contents/Info.plist"
codesign --force "${sign[@]}" --options runtime "$app"
node scripts/macos/check.mjs "$app"

notarize() {
  local upload="$1" target="$2" kind="$3" result status
  result="$dest/$kind-notary.json"
  xcrun notarytool submit "$upload" --keychain-profile "$OPENMINDESTRO_NOTARY_PROFILE" \
    --wait --output-format json | tee "$result"
  status=$(plutil -extract status raw -o - "$result")
  [[ "$status" == Accepted ]] || { echo "Apple returned $status" >&2; exit 1; }
  xcrun stapler staple "$target"
  xcrun stapler validate "$target"
}

# Keep a ticket on the copied app itself as well as the downloaded image.
if $release; then
  ditto -c -k --keepParent "$app" "$work/OpenMindestro.zip"
  notarize "$work/OpenMindestro.zip" "$app" app
  spctl --assess --type execute --verbose=2 "$app"
fi

# Generate Finder layout data on the mounted filesystem. No Finder or AppleScript.
python3 -m pip --isolated --disable-pip-version-check install -q --only-binary=:all: \
  --no-deps --no-compile --require-hashes --target "$work/layout" -r /dev/stdin <<'PINS'
ds-store==1.3.4 --hash=sha256:6d8ae662921846c96b03c244a92aab19a5b4fb3d9cada118fc83cace9250f049
mac-alias==2.2.4 --hash=sha256:c20f95f75d7f966dd8ea2f84c317d4ff4abee0db9cc8a13b454891c15aa04226
PINS
ln -s /Applications "$work/contents/Applications"
cp "$res/OpenMindestro.icns" "$work/contents/.VolumeIcon.icns"
mkdir "$work/contents/.background"
tiffutil -cathidpicheck "$work/Install.png" "$work/Install@2x.png" \
  -out "$work/contents/.background/Install.tiff"
hdiutil create -quiet -nospotlight -fs HFS+ -volname "OpenMindestro $version" -format UDRW \
  -srcfolder "$work/contents" "$work/install.dmg"
attach() {
  hdiutil attach -quiet -nobrowse -noautoopen -mountpoint "$volume" "$1"
  mounted=true
}
detach() {
  hdiutil detach -quiet "$volume"
  mounted=false
}
attach "$work/install.dmg"
SetFile -a C "$volume"
SetFile -a V "$volume/.VolumeIcon.icns" "$volume/.background"
PYTHONPATH="$work/layout" python3 -B scripts/macos/layout.py "$volume" --write
detach
image="$work/$name.dmg"
hdiutil convert "$work/install.dmg" -quiet -format UDZO -o "$image"
codesign "${sign[@]}" --identifier "$bundle.dmg" "$image"
if $release; then
  notarize "$image" "$image" dmg
  spctl --assess --type open --context context:primary-signature --verbose=2 "$image"
fi
hdiutil verify -quiet "$image"
codesign --verify --strict --verbose=2 "$image"
attach "$image"
[[ $(readlink "$volume/Applications") == /Applications ]]
cmp "$volume/.background/Install.tiff" "$work/contents/.background/Install.tiff"
cmp "$volume/.VolumeIcon.icns" "$res/OpenMindestro.icns"
PYTHONPATH="$work/layout" python3 -B scripts/macos/layout.py "$volume" --check
node scripts/macos/check.mjs "$volume/OpenMindestro.app"
if $release; then
  xcrun stapler validate "$volume/OpenMindestro.app"
  spctl --assess --type execute --verbose=2 "$volume/OpenMindestro.app"
fi
detach
mv "$image" "$dest/"
cd "$dest"
shasum -a 256 "$name.dmg" | tee "$name.dmg.sha256"
echo "Verified $dest/$name.dmg"
