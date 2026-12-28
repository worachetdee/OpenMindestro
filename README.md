# OpenMindestro

Write Markdown, connect notes and plan your day in a browser on your own device. Your work lives in the browser profile you choose. No sign-in, subscription, external service or model is required.

## Start the local web app

With the **prebuilt web folder**, use Node.js 22. From the directory containing `server.cjs`, run

```sh
node server.cjs
```

With the **source tree**, use Node.js 22 and pnpm 10.29.2. From the project root, run

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Open **[http://127.0.0.1:47183](http://127.0.0.1:47183)** yourself in a current browser. A regular Chromium profile with site storage enabled is recommended. Save that exact address. On later visits, start the server with the same single command. Press Ctrl+C in the terminal to stop it.

The first source install needs public npm packages. The prebuilt folder works offline from the first visit. Leave the server running while the browser saves the offline copy. Check **Settings → Help & about** for the offline build. Once ready, that profile can reopen the app even with the server stopped. After replacing the build, start the server, load the app and let the new copy finish caching. Save your work and close all OpenMindestro tabs before reopening.

## Local AI without a key

Chat can search notes, check the calendar and propose task changes immediately. For writing, summaries and questions about a specific note, choose an on-device model in [Settings → AI models](http://127.0.0.1:47183/settings/models). Open Chat using the bottom-right button or the compact Chat control.

- **Starter model from source.** Run `pnpm model` once in the source root. This optional command uses the internet to download and verify a 105 MB English model. Reopen AI models and select **Use SmolLM2**, then **Open Chat**.
- **Local file.** Choose **Choose GGUF file** and select a trusted, single-file chat model with an embedded chat template. One example is [SmolLM2 135M Instruct Q4_K_M](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/blob/09816acd5d99df7be770d85ea30822623dab342c/SmolLM2-135M-Instruct-Q4_K_M.gguf). Save the file on your device first. This path works with the prebuilt web folder too.
- **Browser model.** When supported, use a model your browser manages. A browser download can require several GB and starts only when you choose it.

Type a prompt or attach one note with the paperclip. The wand on a saved note selects that note for you. Check the title and press **Send**. Only this message and the attached title and text go into the model. To keep a response, choose **Save as note**. Use short prompts with the starter model and check its answers. Return to **Workspace tools only** at any time.

## Use your own API key

1. Open [Settings → API keys](http://127.0.0.1:47183/settings/providers) or **API key** in Chat. Choose OpenAI, Claude, Grok or DeepSeek.
2. Paste your key in the masked field. Select a model or enter its ID. **Refresh models** asks the provider for its list. **Test key** sends a short test prompt that may incur a charge. Both are optional.
3. Select **Use API key → Open Chat**. Check the provider next to Send. Only the current message and any note you explicitly confirm are sent for generation. The provider’s terms and fees apply. The local server must be running and online.

**Use local** returns to the previous on-device choice. Select the provider button in Chat to switch keys or manage them. In Settings, uncheck **Enabled** to take a key out of the chooser or select **Clear key** to remove it. Keys live in memory for this page only. Reloading or closing clears all keys. Never put keys in notes, a configuration file or a bug report. See [Privacy & storage](PRIVACY.md).

## Your first notes

1. Choose **Import notes** and preview files or a folder. Use **Restore backup** to bring back a workspace, or **Start writing** to type straight away. The tour is optional.
2. Use **Review** to check suggested links or moves. **Sparks** opens two source notes so you can write a third. Your idea keeps links back to both.
3. Turn a note into a task, set a date and choose a board column. Try asking Chat “What’s on my plate today?” and “And tomorrow?” Local answers use your saved work. Proposed changes wait for your approval and can be undone.
4. Press **Ctrl+K** or **⌘K** for search and commands. Settings includes keyboard shortcuts, language, appearance, your name and avatar, and controls for which views appear.

**Before changing profiles or clearing site data**, use **Settings → Data & recovery → Create backup**. Clearing this site's data can erase your entire workspace. Copying the web folder alone leaves your notes behind. If you see the temporary storage warning, download your work before closing or reloading.

For a busy port, stop your other copy or identify what is using port 47183. The server never picks another port. If you see an empty workspace unexpectedly, check the profile and address before importing anything.

Read [Privacy & storage](PRIVACY.md), [Backups & file transfer](BACKUPS.md) and [Third-party notices](THIRD_PARTY_NOTICES.md). The source tree also includes `CONTRIBUTING.md` and `pnpm verify`.

OpenMindestro is licensed under the [Apache License, Version 2.0](LICENSE). Third-party components retain their own terms.
