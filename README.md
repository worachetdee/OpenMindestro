# OpenMindestro

App by **Worachet Deeyai** · [LinkedIn](https://www.linkedin.com/in/wdeeyai) · [X](https://x.com/worachet) · [GitHub](https://github.com/worachetdee)

Write Markdown, connect notes and plan your day in a Mac window or a browser. Your work stays on your device. No account, subscription or AI model is required.

**[Download for Mac](https://github.com/worachetdee/OpenMindestro/releases/download/v0.1.1/OpenMindestro-0.1.1-macOS-universal.dmg)** · [Release notes and checksum](https://github.com/worachetdee/OpenMindestro/releases/tag/v0.1.1) · [Build from source](#run-from-source) · [Local AI](#local-ai-without-a-key) · [API keys](#use-your-own-api-key) · [Backups](#back-up-your-workspace)

![A river of lanterns in the editor, with recent notes on the left, a checklist and links in the middle, and the Mind map on the right](screenshots/workspace.png)

## Get started

### On a Mac

The [universal DMG](https://github.com/worachetdee/OpenMindestro/releases/download/v0.1.1/OpenMindestro-0.1.1-macOS-universal.dmg) works on Apple silicon and Intel Macs running macOS 13 or later. It’s signed with Developer ID and notarized by Apple. It includes the local server and an optional English starter model. You can start offline without installing Node.js or pnpm.

1. Open the DMG, drag **OpenMindestro** to **Applications** and eject the disk image.
2. Open **OpenMindestro** from Applications. Your workspace opens in its own window. Click the Dock icon to bring it back after closing the window.

**Moving from v0.1.0 or the browser?** Your notes stay in the browser where you wrote them. There, choose **Settings → Data & recovery → Create backup**. Open the Mac app and choose **Restore backup** in the empty workspace. [What transfers](BACKUPS.md).

The Mac app starts its own local server. If its preferred port is busy, it picks a free one and remembers it. Other servers keep running. Each address has separate storage. If a familiar workspace looks empty, check **Settings → Help & about** and [choose a previous address](docs/MACOS.md#workspace-addresses).

### Run from source

Use **Node.js 22** and **pnpm 10.29.2**. If you need pnpm, run `npm install --global pnpm@10.29.2`. From a terminal on macOS or Linux, get the source and start the app.

```sh
git clone https://github.com/worachetdee/OpenMindestro.git
cd OpenMindestro
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Already have the source? Start at `pnpm install` in the project root. On later visits run just `pnpm start`. The first install downloads public npm packages. Docker is only used for browser tests.

If someone gave you a **prebuilt web folder**, use Node.js 22 and run the following command beside `server.cjs`. That folder works offline from the first visit.

```sh
node server.cjs
```

Open **[http://127.0.0.1:47183](http://127.0.0.1:47183)** in a current browser. A regular Chromium profile with site storage enabled is recommended. Save that exact address. Press Ctrl+C in the terminal to stop the server.

### Offline use and updates

**Mac app** — The download includes the complete workspace. You can open it offline right away. Before updating, [back up your work](#back-up-your-workspace) and wait for **Saved**. Install the new copy in Applications when you're ready to switch.

**Browser** — Leave the server running while the browser saves the offline copy. Check **Settings → Help & about** for the offline build. Once ready, that profile can reopen the app offline. To update, start the new server, open the same address and let the new copy finish caching. Save your work and close all OpenMindestro tabs before reopening.

## Your first notes

Choose **Import notes** to preview files or a folder, **Restore backup** to bring back a workspace, or **Start writing** for a blank page. You can skip the tour.

Import Markdown, plain text or HTML. Write with images, tables, checklists and templates. Organize notes by project and tag, follow backlinks, or restore an earlier version from History. Choose light, dim or dark mode and switch between English, Japanese, Thai, Simplified Chinese and Traditional Chinese.

In the fictional Lantern Walk project above, the plan links to `[[Route map]]` and `[[Paper tests]]`. Type `[[` to link a note of your own. Follow a link to open it, explore connections in **Mind**, or use **Review** to check suggested links and moves.

Press **Ctrl+K** or **⌘K** for search and commands. Use **Settings** to see keyboard shortcuts, set your name and avatar, change the language and appearance, or choose which views to show.

### Connect two notes with Sparks

The last bend in the path is hard to see after dark. The paper tests show that thin mulberry paper lets light through. Open **Sparks** to read both notes side by side and write down an idea. What if the lantern itself carried the map?

<p align="center">
  <img src="screenshots/sparks.png" width="600" alt="Sparks pairs Route map and Paper tests with a new idea titled A map that glows. Save Spark keeps both sources linked.">
</p>

### Turn the idea into a task

Choose **Save Spark** to create a note linked to both sources. Change its **Type** to **Task** and set a due date. In **Tasks → Board**, use **Columns** to add a stage such as **In progress**, then drag *A map that glows* into it. Set a priority, link the task to a goal and check the date in Calendar. Reminders appear while the workspace is open.

![The Lantern Walk board in dark mode. A map that glows and the studio invoice are both in progress.](screenshots/task-board.png)

## Local AI without a key

Open **Chat** with the bottom-right button or the compact Chat control. Ask “What’s on my plate today?” to see tasks and calendar events from your workspace. Try “And tomorrow?” or “Find my notes about mint”. These actions work without a model.

In the Lantern Walk example, the studio invoice is due today. Ask “Move the invoice to tomorrow” and check the proposed date. Nothing changes until you choose **Approve**. You can also dismiss the proposal or undo an approved change.

![Local Chat lists two tasks and a studio walkthrough, then asks for approval to move the invoice from May 14 to May 15](screenshots/local-chat.png)

### Add an on-device model

For writing, summaries and questions about a specific note, choose an on-device model in **Settings → AI models** in the open workspace.

- **Apple Intelligence in the Mac app.** On a supported Mac with macOS 26 or later, choose **Use Apple Intelligence → Open Chat**. You can ask about a note without a key or a separate model file. If the model is unavailable, the first row explains why. Check **System Settings → Apple Intelligence & Siri**, then choose **Check again** when the model is ready.
- **Starter model in the Mac app.** Choose **Use SmolLM2**, then **Open Chat**. The included 105 MB starter runs on your Mac. Selecting it copies the model into this workspace’s local storage.
- **Starter model from source.** Run `pnpm model` once in the source root. This optional command uses the internet to download and verify the same English model. Reopen AI models and select **Use SmolLM2**, then **Open Chat**.
- **Local file.** Choose **Choose GGUF file** and select a trusted, single-file chat model with an embedded chat template. One example is [SmolLM2 135M Instruct Q4_K_M](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/blob/09816acd5d99df7be770d85ea30822623dab342c/SmolLM2-135M-Instruct-Q4_K_M.gguf). Save the file on your device first. This path works with the prebuilt web folder too.
- **Browser model.** When supported, use a model your browser manages. A browser download can require several GB and starts only when you choose it.

Type a prompt or attach one note with the paperclip. The wand on a saved note selects that note for you. Check the title and press **Send**. Only this message and the attached title and text go into the model. To keep a response, choose **Save as note**. Use short prompts with the starter model and check its answers. Return to **Workspace tools only** at any time.

## Use your own API key

1. Open **Settings → API keys** or **API key** in Chat. Choose OpenAI, Claude, Grok or DeepSeek.
2. Paste your key in the masked field. Select a model or enter its ID. **Refresh models** asks the provider for its list. **Test key** sends a short test prompt that may incur a charge. Both are optional.
3. Select **Use API key → Open Chat**. Check the provider next to Send. Only the current message and any note you explicitly confirm are sent for generation. The provider’s terms and fees apply. The local server must be running and online.

![Settings → API keys with OpenAI selected, an empty key field, the model selector and the optional Test key button](screenshots/api-keys.png)

With a provider selected, use **Find my notes about …** without an attachment for local search. A title typed on its own is a normal prompt and can go to that provider. **Use local** returns to the previous on-device choice.

Select the provider button in Chat to switch keys or manage them. In Settings, uncheck **Enabled** to take a key out of the chooser or select **Clear key** to remove it. Keys live in memory for this page only. Reloading the page, closing the browser tab or quitting the Mac app clears all keys. Closing the Mac window keeps the session open. Never put keys in notes, a configuration file or a bug report. See [Privacy & storage](PRIVACY.md).

## Back up your workspace

**Before switching apps, changing profiles or clearing site data**, use **Settings → Data & recovery → Create backup**. Clearing this site's data can erase your entire workspace. Copying the web folder alone leaves your notes behind. If you see the temporary storage warning, download your work before closing or reloading.

To move work between addresses, make a backup in the original workspace and restore it into an empty one. Check which app, profile and address you are using before importing anything. Never clear site data to fix an empty workspace.

Read [Privacy & storage](PRIVACY.md), [Backups & file transfer](BACKUPS.md) and [Third-party notices](THIRD_PARTY_NOTICES.md). The source tree also includes `CONTRIBUTING.md` and `pnpm verify`.

OpenMindestro is licensed under the [Apache License, Version 2.0](LICENSE). Third-party components retain their own terms.
