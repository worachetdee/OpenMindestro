import fs from "node:fs";
import { emitInference } from "./local-inference.mjs";
import path from "node:path";
import { createHash } from "node:crypto";
import { offlineWorker } from "../lib/offline/worker.mjs";
const root = path.resolve("out");
emitInference(root);
const files = ["/index.html", "/db-worker.js", "/db-operations.js", "/vault-backup.js"];
for (const base of ["_next/static", "local-ai", "sqlite3"]) {
  for (const entry of fs.readdirSync(path.join(root, base), { recursive: true, withFileTypes: true })) {
    if (entry.isSymbolicLink()) throw Error("Unexpected symlink in browser files");
    if (entry.isFile() && /\.(?:js|css|woff2|wasm)$/.test(entry.name)) {
      files.push("/" + path.relative(root, path.join(entry.parentPath, entry.name)));
    }
  }
}
const routes = [
  "/",
  "/write",
  "/notes",
  "/tasks",
  "/goals",
  "/mind",
  "/chat",
  "/calendar",
  "/settings",
  "/trash",
  "/notifications",
  "/review",
  "/sparks",
  "/templates",
  "/search",
];
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const hashes = [...html.matchAll(/<script\b[^>]*>([^<]*(?:<(?!\/script>)[^<]*)*)<\/script>/g)]
  .filter((m) => m[1])
  .map((m) => "'sha256-" + createHash("sha256").update(m[1]).digest("base64") + "'");
const entries = files.sort().map((file) => [
  file,
  createHash("sha256")
    .update(fs.readFileSync(path.join(root, file)))
    .digest("hex"),
]);
const version = createHash("sha256")
  .update(JSON.stringify({ entries, routes, worker: String(offlineWorker) }))
  .digest("hex")
  .slice(0, 20);
fs.writeFileSync(path.join(root, "offline.json"), JSON.stringify({ files, version, hashes, routes }));
fs.writeFileSync(
  path.join(root, "sw.js"),
  `(${offlineWorker})(${JSON.stringify({ entries, routes, version })});`,
);
console.log("Offline build", version, files.length, "files");
