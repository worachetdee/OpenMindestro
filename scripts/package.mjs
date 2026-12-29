import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

export const root = fileURLToPath(new URL("../", import.meta.url));
const web = "apps/web";
const projectDocs = [
  "LICENSE",
  "SECURITY.md",
  "README.md",
  "PRIVACY.md",
  "BACKUPS.md",
  "THIRD_PARTY_NOTICES.md",
  "screenshots/workspace.png",
  "screenshots/sparks.png",
  "screenshots/task-board.png",
  "screenshots/local-chat.png",
  "screenshots/api-keys.png",
];
const legal = /^(?:[a-zA-Z0-9@._+-]+\/)*[a-zA-Z0-9@._+-]+\.(?:txt|md|json)$/;
const cleanName = /^(?!\.)[a-zA-Z0-9_@.+-]+$/;
const trees = [
  ["docs", /^[A-Z_]+\.md$/],
  [
    "scripts",
    /\.(?:mjs|sh)$|^macos\/(?:(?:Launcher|Workspace|WorkspaceWindow|AppleModel|Artwork|WorkspaceTest)\.swift|launcher\.cjs|layout\.py)$/,
  ],
  ["tests", /\.(?:mjs|cjs)$/],
  [web + "/app", /\.(?:tsx?|css)$/],
  [web + "/components", /\.tsx?$/],
  [web + "/lib", /\.(?:tsx?|mjs)$/],
  [web + "/locales", /\.ts$/],
  [web + "/scripts", /\.mjs$/],
  [web + "/fonts", /^(?:index\.ts|[a-z0-9-]+\/(?:OFL\.txt|[a-z0-9-]+\.(?:woff2|css)))$/],
  [web + "/notices", legal],
];

function inventory(dir, accept) {
  const entries = [];
  function collect(relative) {
    for (const entry of fs.readdirSync(path.join(root, dir, relative), { withFileTypes: true })) {
      if (entry.name === ".DS_Store") continue;
      assert.ok(cleanName.test(entry.name) && !entry.isSymbolicLink(), "Unexpected path in " + dir);
      const sub = relative ? relative + "/" + entry.name : entry.name;
      if (entry.isDirectory()) collect(sub);
      else {
        assert.ok(entry.isFile() && accept.test(sub), "Unexpected file " + sub);
        entries.push(dir + "/" + sub);
      }
    }
  }
  assert.ok(fs.lstatSync(path.join(root, dir)).isDirectory());
  collect("");
  return entries;
}
export function sourceFiles() {
  const fixed = [
    ".gitignore",
    ".github/CODEOWNERS",
    ".github/ISSUE_TEMPLATE/bug.yml",
    ".github/ISSUE_TEMPLATE/config.yml",
    ".github/pull_request_template.md",
    ".github/workflows/public-safety.yml",
    "package.json",
    "pnpm-workspace.yaml",
    "pnpm-lock.yaml",
    "CONTRIBUTING.md",
    ...projectDocs,
    ...[
      "package.json",
      "creator.json",
      "tsconfig.json",
      "next.config.mjs",
      "postcss.config.mjs",
      "server.cjs",
      "providers.cjs",
      "public/db-worker.js",
      "public/db-operations.js",
      "public/migrations.js",
      "public/vault-backup.js",
    ].map((f) => web + "/" + f),
  ];
  return [...fixed, ...trees.flatMap(([dir, accept]) => inventory(dir, accept))].sort();
}
export function manifest() {
  return JSON.parse(fs.readFileSync(path.join(root, web, "out/offline.json"), "utf8"));
}
export function buildFiles() {
  const files = new Map(["server.cjs", "providers.cjs"].map((name) => [name, web + "/" + name]));
  for (const name of [...manifest().files, "/sw.js", "/offline.json"]) {
    assert.ok(
      /^\/(?:[a-zA-Z0-9_@.-]+\/)*[a-zA-Z0-9_@.-]+\.(?:html|json|js|css|wasm|woff2)$/.test(name) &&
        !name.includes("..") &&
        !name.includes("/./"),
      name,
    );
    files.set("out" + name, web + "/out" + name);
  }
  for (const file of inventory(web + "/notices", legal)) files.set(file.slice(web.length + 1), file);
  for (const file of inventory(
    web + "/fonts",
    /^(?:index\.ts|[a-z0-9-]+\/(?:OFL\.txt|[a-z0-9-]+\.(?:woff2|css)))$/,
  )) {
    if (file.endsWith("/OFL.txt")) files.set("notices/" + file.slice(web.length + 1), file);
  }
  for (const file of projectDocs) files.set(file, file);
  return files;
}
export function checkedFile(file) {
  const full = path.join(root, file);
  assert.ok(
    fs.lstatSync(full).isFile() && fs.realpathSync(full) === full && full.startsWith(root),
    "Expected regular file " + file,
  );
  return full;
}
export function digest(filename) {
  return createHash("sha256").update(fs.readFileSync(filename)).digest("hex");
}
export function copyProject(kind, dir) {
  assert.ok(["source", "web"].includes(kind) && dir, "Choose source or web and a new directory");
  const output = path.resolve(dir);
  const files = kind === "source" ? new Map(sourceFiles().map((f) => [f, f])) : buildFiles();
  fs.mkdirSync(output, { recursive: false });
  const index = createHash("sha256");
  for (const [relative, source] of files) {
    const from = checkedFile(source);
    const to = path.join(output, relative);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
    fs.chmodSync(to, relative.endsWith(".sh") ? 0o755 : 0o644);
    const sha = digest(to);
    assert.equal(sha, digest(from));
    index.update(relative + "\0" + sha + "\n");
  }
  console.log(kind + " package", files.size, "files, inventory SHA-256", index.digest("hex"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) copyProject(process.argv[2], process.argv[3]);
