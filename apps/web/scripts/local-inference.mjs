// Build a file-only, single-threaded wllama runtime. Keep the wasm glue
// in a regular same-origin worker, so neither blob workers nor unsafe-eval
// are needed. Review the adapter and both inputs together on upgrades.
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const root = dirname(require.resolve("@wllama/wllama/package.json"));
const fallback = dirname(require.resolve("@wllama/wllama-compat/package.json"));
function pinned(name, expected, directory = join(root, "esm")) {
  const bytes = readFileSync(join(directory, name));
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    expected,
    "Review the local AI runtime",
  );
  return bytes;
}

export function inferenceFiles() {
  const source = pinned(
    "index.js",
    "39fe66c525981b00933f01f2d974cca051fd408cac27cf00720f8daf0421ac39",
  ).toString();
  const binary = pinned(
    "wasm/wllama.wasm",
    "4479bbad00e1d88b434c846313ceac3e47b4fb96107e691546e78ea3d99f62f5",
  );
  const part = (a, b) => {
    const start = source.indexOf(a),
      end = source.indexOf(b, start + a.length);
    assert.ok(start >= 0 && end > start, "Missing wllama build boundary");
    return source.slice(start, end);
  };
  const workerCode = (key) =>
    JSON.parse(
      part("var " + key + " = ", ";\n")
        .split(" = ")
        .slice(1)
        .join(" = "),
    );
  const compat = pinned(
    "wasm/wllama.wasm",
    "2e2607e958db4acb1938fdda61bced292eefbde8d79bb6e3293db2392be8cd3d",
    fallback,
  );
  function makeWorker(bytes, legacy) {
    const glue = WebAssembly.Module.customSections(new WebAssembly.Module(bytes), "wllama_js");
    assert.equal(glue.length, 1);
    const boot = new TextDecoder().decode(glue[0]).replace("var Module", "var ___Module");
    return [
      "const RUN_OPTIONS={nbThread:0,compat:" +
        legacy +
        ',pathConfig:{"wllama.wasm":"/local-ai/' +
        (legacy ? "compat" : "wllama") +
        '.wasm"}}',
      "function wModuleInit(){",
      'try{Object.defineProperty(WorkerNavigator.prototype,"gpu",{get:()=>({requestAdapter:async()=>null})})}catch{}',
      part("if (!WebAssembly.Suspending)", "\u0060;"),
      boot,
      "return Module;}",
      workerCode("RPC_TRANSPORT_WORKER_CODE"),
      workerCode("LLAMA_CPP_WORKER_CODE"),
    ].join(";\n");
  }
  // Keep only browser file reads, CPU inference and the local worker protocol.
  // The upstream model downloader, cache, URL loaders and CDN fallback are
  // deliberately absent from the distribution.
  let engine = [
    part("var __defProp", "var createWorker ="),
    part("var cbToAsyncIter", "var LLAMA_CPP_WORKER_CODE"),
    "const getOPFSPath = () => undefined;",
    part("var FILE_READ_REQ_EVENT", "var JSPI_STUB"),
    part("var ProxyToWorker", "  getModuleCode("),
    part("  throwIfExited()", "      let wasmModule;"),
    "const wasmModule=yield this.compileWasm(); this.throwIfExited();",
    'this.worker=new Worker(this.resources.compat ? "/local-ai/compat.js" : "/local-ai/worker.js",{type:"module"});',
    part("      this.worker.onmessage =", "          // pthread workers"),
    "null,",
    part("          this.useAsyncFile,\n          wasmModule,", "// src/huggingface.ts"),
    part("// src/types/types.ts", "// src/wasm-from-cdn.ts"),
    part("var WllamaError =", "var encodeRealtimeAudio"),
    part("var _Wllama =", "    // The CacheManager"),
    part('    __publicField(this, "proxy", null);', "    this.cacheManager ="),
    "}",
    part("  logger() {", "  /**\n   * Set compatibility"),
    part("  isModelLoaded() {", "  /**\n   * Load model from a given URL"),
    part("  loadModel(_0) {", "      let blobs;"),
    "const blobs=[...ggufBlobsOrModel];",
    part(
      "      if (blobs.some((b) => b.size === 0))",
      "      } else if (isFirefox() && isSupportWebGPU()",
    ),
    "}",
    part("      const nRpcWorkers =", "  createEmbedding(options)"),
    part("  createChatCompletion(options)", "  getWorkerResources() {"),
    "getWorkerResources(){const compat=isFirefox() ? !isSupportRelaxedSIMD() : needCompat();return {compat,noWebGPU:true}}",
    "};",
    part("// rpc workers are only supported", "// src/video.ts"),
    "export { Wllama };",
  ].join("\n");
  engine = engine.replace(
    "const url = this.resources.wasmPath;",
    'const url = this.resources.compat ? "/local-ai/compat.wasm" : "/local-ai/wllama.wasm";',
  );
  assert.equal(engine.match(/\bfetch\(/g)?.length, 1);
  assert.doesNotMatch(engine, /https?:\/\/|createObjectURL|loadModelFromUrl|new Function\(/);
  return {
    "engine.js": engine,
    "worker.js": makeWorker(binary, false),
    "compat.js": makeWorker(compat, true),
    "compat.wasm": compat,
    "wllama.wasm": binary,
  };
}
export function emitInference(out) {
  const directory = join(out, "local-ai");
  mkdirSync(directory, { recursive: true });
  for (const [name, bytes] of Object.entries(inferenceFiles()))
    writeFileSync(join(directory, name), bytes);
}
