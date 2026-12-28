import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve("@sqlite.org/sqlite-wasm/package.json"));
const src = join(pkgDir, "dist");
const dest = join(process.cwd(), "public", "sqlite3");
mkdirSync(dest, { recursive: true });
cpSync(join(src, "sqlite3.wasm"), join(dest, "sqlite3.wasm"));
const esm = readFileSync(join(src, "index.mjs"), "utf8");
const EXPORT_TAIL = /export \{ sqlite3_bundler_friendly_default as default[^\n]*\};?/;
if (!EXPORT_TAIL.test(esm) || !esm.includes("import.meta.url")) {
  throw new Error("[copy-sqlite] index.mjs changed shape — update the classic transform");
}
const classic =
  "// GENERATED from index.mjs by scripts/copy-sqlite.mjs — do not edit.\n" +
  "// The worker sets self.__SQLITE_MODULE_URL before importScripts()ing this.\n" +
  esm
    .replaceAll("import.meta.url", "self.__SQLITE_MODULE_URL")
    .replace(EXPORT_TAIL, "self.sqlite3InitModule = sqlite3_bundler_friendly_default;");
writeFileSync(join(dest, "sqlite3-classic.js"), classic);
const migPath = join(process.cwd(), "public", "migrations.js");
const mig = readFileSync(migPath, "utf8");
if (!mig.includes("export const MIGRATIONS")) {
  throw new Error("[copy-sqlite] migrations.js changed shape — update the classic transform");
}
writeFileSync(
  join(dest, "migrations-classic.js"),
  "// GENERATED from ../migrations.js by scripts/copy-sqlite.mjs — do not edit.\n" +
    mig.replace("export const MIGRATIONS", "self.MIGRATIONS"),
);
