# Mac packaging and checks

## Install or update

Use the [GitHub release](https://github.com/worachetdee/OpenMindestro/releases/latest) on an Apple silicon or Intel Mac running macOS 13 or later. Open the DMG, drag **OpenMindestro** to **Applications**, then eject the image. Open the copy in Applications.

OpenMindestro opens its own Mac window. The standard window controls sit in the workspace header. Drag the empty space in that row to move the window. Click its Dock icon to reopen a closed window. **⌘N** starts a note, **⌘K** finds notes, **⌘,** opens Settings and **⌘Q** quits. You’ll find **App by Worachet Deeyai** in the OpenMindestro menu and **Settings → Help & about**. Only links you choose, such as LinkedIn, X and GitHub, open in your browser.

**Moving from v0.1.0 or a browser installation?** The Mac window has separate storage. In your original browser profile, choose **Settings → Data & recovery → Create backup**. Keep the file and password safe. In the empty Mac workspace choose **Restore backup**. Check your notes and attachments before removing anything. See [Backups](../BACKUPS.md) for what transfers.

Closing the window keeps the session running. To update an existing Mac installation, wait for **Saved** and make a backup before replacing the app. The app includes all the files required for offline use.

## Use Apple Intelligence

In the Mac app, open **Settings → AI models → Use Apple Intelligence → Open Chat**. Type a question or attach one saved note and ask about it. **Stop** cancels the request and keeps your draft. Choose **Workspace tools only** to turn off generation.

This option uses [Apple’s on-device model](https://developer.apple.com/documentation/foundationmodels/generating-content-and-performing-tasks-with-foundation-models) on supported Macs with macOS 26 or later. The first row shows whether this Mac supports the model, whether Apple Intelligence is enabled and whether the model is ready. If setup is incomplete, check **System Settings → Apple Intelligence & Siri** and choose **Check again** in OpenMindestro. Language support depends on the system model.

The bundled **SmolLM2** model, local GGUF files and optional **API keys** remain available independently. The browser version uses GGUF files or a supported browser’s built-in model.

## Workspace addresses

The first launch tries `127.0.0.1:47183`. If the port is busy, macOS assigns a free local port. OpenMindestro loads only the address its own server reports, leaves other servers alone and remembers that address. Check **Settings → Help & about** for the current address.

WebKit stores notes, attachments and models separately for each address. An unfamiliar empty workspace can mean the port changed. After a conflict, choose **OpenMindestro → Address on Next Launch** to try a recent port or the original port next time. This keeps the current workspace open. If the selected port stays busy, the app will choose another free one. Keep your original data until you’ve verified a backup in an empty workspace.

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

The app starts one server on IPv4 loopback. A private pipe gives the app its address and lets the server exit when the app quits. There’s no login item, persistent service or system-wide runtime installation.

- `Contents/MacOS/OpenMindestro` hosts the shared web workspace in a single AppKit window with a persistent WKWebView. The Mac code handles the window controls, menus, file dialogs, downloads, printing, external links and the optional on-device Apple model. The executable links Foundation Models weakly on both architectures so the rest of the app works on earlier systems. The editor, storage, Chat and model selection use the same web code as the browser version.
- `Contents/Helpers/server` is a universal Node.js runtime. The app starts it with a restricted environment, read access to the web directory, native add-ons disabled and no global module search path.
- `Contents/Resources/web` contains the portable web files, a process lifetime script, the Node.js license and the optional 105 MB English starter model. The [notices](../THIRD_PARTY_NOTICES.md) identify the inputs. **Use SmolLM2** copies the starter into local WebKit storage.

## Rebuild for local testing

Use a Mac with Xcode 26 or later and the macOS 26 or later SDK, Python 3.10 or later with pip, Node.js 22 and pnpm 10.29.2. From the project root, install the frozen dependencies and follow [Contributing](../CONTRIBUTING.md) to prepare the browser test image. Use a new destination outside the checkout for each build.

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm model
pnpm test model
bash scripts/macos/dmg.sh ../mac-test
```

The build downloads the pinned official [Node.js package](https://nodejs.org/en/download/archive/v22.24.0), verifies its SHA-256 digest and installer signature, and extracts the runtime without running the installer. Two hash-pinned Python wheels create Finder layout metadata in a temporary directory. The default image has a `-local` suffix and an ad hoc signature. It is for testing on the build Mac. No Apple credentials are needed for this step.

The script verifies both binaries, the packaged web files, the installer background and the two Finder icon positions after remounting. To check a copy of the app, use the matching checkout and adjust the path as needed.

```sh
node scripts/macos/check.mjs /Applications/OpenMindestro.app --serve
node scripts/macos/check.mjs /Applications/OpenMindestro.app --workspace
```

Omit both flags for file and signature checks. Use `--serve` to check the packaged server, same-origin restrictions, model availability, API input validation, port fallback and address reuse. Each test server lives only for the duration of its private pipe.

On macOS 14 or later, `--workspace` also compiles the WebKit test harness. It uses isolated data stores to create and reopen a multilingual note, export and restore a protected backup, select a dummy API key and run the bundled model. It checks the native controls, drag region, sidebar and search at multiple window sizes and zoom levels. It also checks the Apple Intelligence status and, when available, asks the on-device model a question with and without an attached note. It opens no visible windows and makes no provider requests. The app itself targets macOS 13 and later.

## Sign a distribution build

Use a Developer ID Application identity and a previously configured `notarytool` Keychain profile. Set `OPENMINDESTRO_SIGN_ID` to the identity name or fingerprint and `OPENMINDESTRO_NOTARY_PROFILE` to the local profile name. Keep keys and credentials in the Keychain. The release command submits software to Apple. It does not publish to GitHub.

```sh
bash scripts/macos/dmg.sh --release ../mac-release
```

The build signs inside out with the hardened runtime and a secure timestamp. Only the Node runtime receives an executable-memory exception for V8. The arm64 slice uses `allow-jit` and the x86_64 slice uses `allow-unsigned-executable-memory`. The window executable receives neither. The app and final compressed disk image each receive their own [Apple notarization ticket](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow) so the copied app retains its ticket.

Before publishing, confirm that both submissions were accepted and that the stapled tickets, signatures, Gatekeeper and server checks passed. Test the copied app offline in a separate macOS user account. Attach only the final DMG and its matching SHA-256 file to the release for the tested commit. Keep submission records private. For signing and distribution details, see [Apple's packaging guide](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution).
