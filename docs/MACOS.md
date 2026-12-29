# Mac packaging and checks

## Install or update

Use the [GitHub release](https://github.com/worachetdee/OpenMindestro/releases/latest) on an Apple silicon or Intel Mac running macOS 13 or later. Open the DMG, drag **OpenMindestro** to **Applications**, then eject the image. Open the copy in Applications.

The star in the menu bar opens the workspace in your default browser, copies its address or quits the local server. **App by Worachet Deeyai** lists LinkedIn, X and GitHub. The same links appear in **Settings → Help & about** in the web app.

Closing a tab leaves the server running. Quitting the server leaves browser storage in place. To update, first [back up your workspace](../BACKUPS.md), let edits finish saving, quit the launcher and replace it in Applications.

## Workspace addresses

The first launch tries `127.0.0.1:47183`. If the port is busy, macOS assigns a free loopback port. The launcher opens only the address reported by its own server. It leaves the existing listener alone. Look in the star menu or **Settings → Help & about** for the active address.

The launcher remembers the last address for the next launch. After a conflict, **Address on Next Launch** lists recent ports and the original port. Choosing one changes the preference for next time. Your current workspace stays open. If the selected port is still busy next time, the launcher uses another available port.

Browser storage belongs to the exact address and browser profile. Seeing first-use setup at a new address leaves existing notes, attachments and offline models at their original address. Use the same profile and address to reopen them. To transfer work, [make a backup](../BACKUPS.md) in the original workspace and restore it in the empty one.

The terminal command `pnpm start` keeps its original address. It reports a busy port instead of silently selecting another workspace.

## Check a download

Download the DMG and the matching `.sha256` file to the same directory. In Terminal, change to that directory and run these commands for v0.1.1.

```sh
image=OpenMindestro-0.1.1-macOS-universal.dmg
shasum -a 256 -c "$image.sha256"
hdiutil verify "$image"
codesign --verify --strict --verbose=2 "$image"
spctl --assess --type open --context context:primary-signature --verbose=2 "$image"
```

Expect the checksum to match and the image to be accepted. To check an installed copy, run `spctl --assess --type execute --verbose=2 /Applications/OpenMindestro.app`. If a check fails, stop and get a fresh copy from the release. Never disable Gatekeeper to open a download.

## What ships

The launcher uses your browser. It opens the workspace only after the server it started reports that it has bound the correct address. A pipe connects the two processes so the server can exit even if the launcher stops unexpectedly. No login item, persistent service or system-wide runtime is installed.

- `Contents/MacOS/OpenMindestro` is the menu bar launcher. It has no workspace or provider logic.
- `Contents/Helpers/server` is a universal Node.js runtime. The launcher starts it with a restricted environment, read access to the web directory, native add-ons disabled and no global module search path.
- `Contents/Resources/web` contains the portable web files, a process lifetime script, the Node.js license and the optional 105 MB English starter model. The [notices](../THIRD_PARTY_NOTICES.md) identify the inputs. **Use SmolLM2** copies the starter to the selected browser profile. No model runs in the launcher.

## Rebuild for local testing

Use a Mac with Xcode, Python 3.10 or later with pip, Node.js 22 and pnpm 10.29.2. From the project root, install the frozen dependencies and follow [Contributing](../CONTRIBUTING.md) to prepare the browser test image. Use a new destination outside the checkout for each build.

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm model
pnpm test model
bash scripts/macos/dmg.sh ../mac-test
```

The build downloads the pinned official [Node.js package](https://nodejs.org/en/download/archive/v22.24.0), verifies its SHA-256 digest and installer signature, and extracts the runtime without running the installer. Two hash-pinned Python wheels create Finder layout metadata in a temporary directory. The default image has a `-local` suffix and an ad hoc signature. It is for testing on the build Mac. No Apple credentials are needed for this step.

The script verifies both binaries and compares the app's files against the checkout before imaging and after remounting. With the disk mounted, run the following command. It works even if port 47183 is busy. It runs without a browser and leaves your address preferences unchanged.

```sh
node scripts/macos/check.mjs /Volumes/OpenMindestro/OpenMindestro.app --serve
```

The smoke test starts two instances with the same preferred port. It checks separate addresses, same-origin restrictions, the web build, model availability and API input validation, then checks address reuse after restart. Each test server lives only for the duration of its private pipe. Omit `--serve` for file and signature checks alone.

## Sign a distribution build

Use a Developer ID Application identity and a previously configured `notarytool` Keychain profile. Set `OPENMINDESTRO_SIGN_ID` to the identity name or fingerprint and `OPENMINDESTRO_NOTARY_PROFILE` to the local profile name. Keep keys and credentials in the Keychain. The release command submits software to Apple. It does not publish to GitHub.

```sh
bash scripts/macos/dmg.sh --release ../mac-release
```

The build signs inside out with the hardened runtime and a secure timestamp. Only the Node runtime receives an executable-memory exception for V8. The arm64 slice uses `allow-jit` and the x86_64 slice uses `allow-unsigned-executable-memory`. The launcher receives neither. The app and final compressed disk image each receive their own [Apple notarization ticket](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow) so the copied app retains its ticket.

Before publishing, confirm that both submissions were accepted and that the stapled tickets, signatures, Gatekeeper and server checks passed. Test the copied app offline with a disposable browser profile. Attach only the final DMG and its matching SHA-256 file to the release for the tested commit. Keep submission records private. For signing and distribution details, see [Apple's packaging guide](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution).
