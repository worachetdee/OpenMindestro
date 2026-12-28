import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { root } from "./package.mjs";

const read = (file) => fs.readFileSync(file, "utf8");
const project = path.join(root, "apps/web");
const notices = path.join(project, "notices");
const modules = path.join(root, "node_modules/.pnpm");
const dirs = fs.readdirSync(modules);
const packages = JSON.parse(read(path.join(project, ".next/client-packages.json")));
const groups = new Map();
function credit(label, dir) {
  const titles = fs
    .readdirSync(dir)
    .filter((f) => /^(?:licen[cs]e|copying|notice)(?:[.-].*)?$/i.test(f));
  assert.ok(titles.length, "Missing license for " + label);
  for (const filename of titles.sort()) {
    const txt = read(path.join(dir, filename)).replace(/\r\n/g, "\n").trim();
    assert.ok(txt.length > 50);
    if (!groups.has(txt)) groups.set(txt, new Set());
    groups.get(txt).add(label);
  }
}
const candidates = ({ name, version }) =>
  dirs.filter((s) => s.startsWith(name.replace("/", "+") + "@" + version));
const library = (pkg) => {
  for (const dir of candidates(pkg)) {
    const pkgdir = path.join(modules, dir, "node_modules", pkg.name);
    const file = path.join(pkgdir, "package.json");
    if (fs.existsSync(file) && JSON.parse(read(file)).version === pkg.version) return pkgdir;
  }
  throw Error("Missing installed package " + pkg.name);
};
for (const pkg of packages) {
  const dir = library(pkg);
  const id = pkg.name + "@" + pkg.version;
  credit(id, dir);
  if (pkg.name === "next") {
    for (const name of new Set([...pkg.compiled, "webpack"])) {
      assert.ok(/^(?:@[\w-]+\/)?[\w.-]+$/.test(name) && !name.includes(".."));
      credit(id + " / " + name, path.join(dir, "dist/compiled", name));
    }
  }
}
const direct = JSON.parse(read(path.join(project, "package.json")));
const inference = {
  name: "@wllama/wllama",
  version: direct.dependencies["@wllama/wllama"],
  license: "MIT",
  use: "File-only CPU browser engine and WASM",
};
credit(inference.name + "@" + inference.version, path.join(project, "node_modules", inference.name));
const compat = {
  name: "@wllama/wllama-compat",
  version: direct.dependencies["@wllama/wllama-compat"],
  license: "MIT",
  use: "Local WebAssembly compatibility build",
};
credit(compat.name + "@" + compat.version, path.join(project, "node_modules", inference.name));
const list = [
  inference,
  compat,
  { name: "emscripten", version: "4.0.20", license: "MIT OR NCSA", use: "wllama runtime glue" },
  { name: "llama.cpp", version: "b13358-08c00f2", license: "MIT", use: "compiled in wllama WASM" },
  ...packages,
  {
    name: "tailwindcss",
    version: direct.devDependencies.tailwindcss,
    license: "MIT",
    use: "generated stylesheet",
  },
  {
    name: "pixelarticons",
    version: direct.devDependencies.pixelarticons,
    license: "MIT",
    use: "selected SVG paths",
  },
  {
    name: "@sqlite.org/sqlite-wasm",
    version: direct.dependencies["@sqlite.org/sqlite-wasm"],
    license: "Apache-2.0",
    use: "classic worker adaptation and WASM",
  },
  { name: "emscripten", version: "5.0.5", license: "MIT OR NCSA", use: "SQLite runtime glue" },
  { name: "core-js", version: "3.38.1", license: "MIT", use: "Next compatibility script" },
];
credit(
  "tailwindcss@" + direct.devDependencies.tailwindcss,
  path.join(project, "node_modules/tailwindcss"),
);
assert.equal(
  read(path.join(notices, "pixelarticons-LICENSE.txt")).trim(),
  read(path.join(project, "node_modules/pixelarticons/LICENSE")).trim(),
);
assert.ok(read(path.join(project, "out/sqlite3/sqlite3-classic.js")).includes("Emscripten SDK: 5.0.5"));
const polyfills = fs
  .readdirSync(path.join(project, "out/_next/static/chunks"))
  .find((file) => file.startsWith("polyfills-"));
assert.ok(read(path.join(project, "out/_next/static/chunks", polyfills)).includes('version:"3.38.1"'));
let bundle = "Browser packages and license texts\n\n";
for (const [license, labels] of groups) {
  bundle += "=".repeat(72) + "\n" + [...labels].join("\n") + "\n\n" + license + "\n\n";
}
for (const [name, contents] of [
  ["browser-packages.json", JSON.stringify(list, null, 2) + "\n"],
  ["browser-licenses.txt", bundle.trimEnd() + "\n"],
]) {
  const target = path.join(notices, name);
  if (process.argv.includes("--write")) fs.writeFileSync(target, contents);
  else
    assert.ok(
      read(target) === contents,
      "Review the changed browser dependencies, then run node scripts/notices.mjs --write",
    );
}
console.log(
  "Browser license inventory verified",
  packages.length,
  "chunk packages and",
  list.length - packages.length,
  "other inputs",
);
