# Third-party notices

The source tree keeps notices under `apps/web/notices/`. The prebuilt web folder uses `notices/`. Retain those files with the corresponding software.

- `browser-packages.json` lists the browser dependencies and additional inputs. `browser-licenses.txt` contains grouped package notices, including the Next.js browser runtime, React, Tiptap, ProseMirror, Markdown tools, jose, hashing libraries and Tailwind CSS. The build inventory is collected from the emitted browser modules.
- The icon paths are taken from the MIT-licensed Pixelarticons 2.2.0 set. See `pixelarticons-LICENSE.txt`.
- The SQLite WebAssembly runtime comes from `@sqlite.org/sqlite-wasm` 3.53.0-build1. The build adapts the JavaScript module export for a classic worker. SQLite core is in the public domain. The package includes Apache 2.0 licensed material and runtime glue generated with Emscripten 5.0.5. See `Apache-2.0.txt`, `emscripten-5.0.5-LICENSE.txt` and the retained file notices.
- Local inference uses the public MIT-licensed `@wllama/wllama` and `@wllama/wllama-compat` 4.1.0 packages. The build selects their CPU worker and WebAssembly components for same-origin use and removes remote model loading. See `browser-licenses.txt`. The compiled runtime includes llama.cpp b13358-08c00f2 (MIT, `llama.cpp-LICENSE.txt`) and Emscripten 4.0.20 glue. Its license text is identical to the bundled `emscripten-5.0.5-LICENSE.txt`.
- The compatibility script includes core-js 3.38.1. See `core-js-3.38.1-LICENSE.txt`.

## Fonts

Fraunces, IBM Plex Sans, Inter, Lora, Space Grotesk, Noto Sans JP, Noto Sans SC, Noto Sans TC, Noto Sans Thai Looped, Noto Serif JP, Noto Serif SC, Noto Serif TC and Noto Serif Thai are bundled locally. Each family has its copyright and SIL Open Font License text at `apps/web/fonts/<family>/OFL.txt` in source or `notices/fonts/<family>/OFL.txt` in the web folder.

## Optional weights

The source and portable web packages exclude models, weights and browsers. The Mac disk image includes the same optional starter that `pnpm model` obtains for source users.

The included file is [SmolLM2-135M-Instruct-Q4_K_M.gguf](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/tree/09816acd5d99df7be770d85ea30822623dab342c), quantized by bartowski from [SmolLM2-135M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) by Hugging Face. Both are published under the [Apache License, Version 2.0](LICENSE). OpenMindestro redistributes the quantized file unchanged. Refer to the model cards for intended use and limitations.

## Mac distribution

The Mac launcher includes the [Node.js 22.24.0](https://nodejs.org/en/download/archive/v22.24.0) runtime. Its architecture slices are signed for this distribution. The complete Node.js license and bundled dependency notices are in `OpenMindestro.app/Contents/Resources/web/notices/Node-LICENSE.rtf`. The web package, notices, model and Apache license are in that same `web` directory. No browser is bundled.

The source lockfile lists development and verification tools separately from the browser inventory. The Mac packaging script pins two additional build tools, `ds-store` and `mac-alias`, which stay outside the distributed application. The third-party terms apply to their respective components.
