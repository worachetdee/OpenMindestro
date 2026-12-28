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

The source and web packages exclude models, weights and browsers. The optional setup command obtains a [GGUF quantization](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF) of [SmolLM2-135M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) from a pinned revision. See the model cards for terms, intended use and limitations.

The source lockfile lists development and verification tools separately from the browser inventory. The third-party terms apply to their respective components.
