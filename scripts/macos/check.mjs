// Check the application before imaging and again from the finished, read-only volume.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { once } from "node:events";
import { buildFiles, checkedFile, digest, manifest } from "../package.mjs";

const [bundle, flag] = process.argv.slice(2);
assert.ok(bundle && (!flag || flag === "--serve"), "Pass OpenMindestro.app [--serve]");
const app = fs.realpathSync(bundle);
const base = path.join(app, "Contents");
const binary = path.join(base, "MacOS/OpenMindestro");
const helper = path.join(base, "Helpers/server");
const web = path.join(base, "Resources/web");
assert.equal(
  digest(path.join(base, "Resources/creator.json")),
  digest(checkedFile("apps/web/creator.json")),
);
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8", stdio: "pipe" });
const meta = JSON.parse(
  run("plutil", "-convert", "json", "-o", "-", path.join(base, "Info.plist")),
);
assert.equal(meta.CFBundleIdentifier, "io.github.worachetdee.openmindestro");
assert.equal(
  meta.CFBundleShortVersionString,
  JSON.parse(fs.readFileSync(checkedFile("package.json"))).version,
);
assert.equal(meta.LSUIElement, true);
run("codesign", "--verify", "--deep", "--strict", "--all-architectures", app);
for (const tool of [binary, helper]) {
  assert.deepEqual(run("lipo", "-archs", tool).trim().split(/\s+/).sort(), ["arm64", "x86_64"]);
}
for (const [arch, permission] of [
  ["arm64", "allow-jit"],
  ["x86_64", "allow-unsigned-executable-memory"],
]) {
  const xml = run("codesign", "-d", "--arch", arch, "--entitlements", ":-", helper);
  const keys = [...xml.matchAll(/<key>([^<]+)<\/key>/g)].map((m) => m[1]);
  assert.deepEqual(keys, ["com.apple.security.cs." + permission]);
}
const expected = new Map(
  [...buildFiles()].map(([name, source]) => [name, digest(checkedFile(source))]),
);
const model = "SmolLM2-135M-Instruct-Q4_K_M.gguf";
expected.set(model, "2e8040ceae7815abe0dcb3540b9995eaa1fa0d2ca9e797d0a635ae4433c68c2d");
expected.set("launcher.cjs", digest(checkedFile("scripts/macos/launcher.cjs")));
expected.set(
  "notices/Node-LICENSE.rtf",
  "df16e892f8704a0bb5e9675d4a1f97d745a94a916f54c03891d574ca836160f9",
);
const other = new Set([
  "Info.plist",
  "MacOS/OpenMindestro",
  "Helpers/server",
  "_CodeSignature/CodeResources",
  "Resources/OpenMindestro.icns",
  "Resources/creator.json",
  "Resources/StatusTemplate.png",
  "Resources/StatusTemplate@2x.png",
]);
for (const name of fs.readdirSync(base, { recursive: true })) {
  const file = path.join(base, name);
  const info = fs.lstatSync(file);
  if (info.isDirectory()) continue;
  assert.ok(info.isFile(), name);
  if (name === "CodeResources") {
    // stapler adds a ticket beside the signed resource inventory.
    run("xcrun", "stapler", "validate", app);
    continue;
  }
  if (other.delete(name)) continue;
  const key = path.relative(web, file);
  assert.equal(digest(file), expected.get(key), key);
  expected.delete(key);
}
assert.equal(expected.size, 0, "Missing web files");
assert.equal(other.size, 0, "Missing launcher files");
console.log(
  "PASS universal launcher and runtime, signature, creator credit, exact web inventory, model and licenses",
);

if (flag === "--serve") {
  // This command never opens a browser. Only contact the server after our own child reports a bind.
  const origin = "http://127.0.0.1:47183";
  const proc = spawn(binary, ["--serve"], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  const closed = once(proc, "close");
  try {
    const started = once(proc.stdout, "data", {
      signal: AbortSignal.timeout(45000),
    });
    const [line] = await Promise.race([
      started,
      closed.then(() => {
        throw Error("Check port 47183");
      }),
    ]);
    assert.equal(line.toString().trim(), "OpenMindestro is ready at " + origin);
    const get = (route, init) =>
      fetch(origin + route, {
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        ...init,
      });
    assert.equal((await (await get("/api/health")).json()).version, manifest().version);
    assert.equal(
      await (await get("/")).text(),
      fs.readFileSync(path.join(web, "out/index.html"), "utf8"),
    );
    assert.equal((await get("/local-ai/starter.gguf", { method: "HEAD" })).status, 200);
    assert.equal((await get("/launcher.cjs")).status, 404);
    assert.equal((await get("/", { headers: { origin: "http://localhost" } })).status, 403);
    assert.equal((await get("/api/ai", { method: "POST" })).status, 403);
    const busy = spawnSync(binary, ["--serve"], {
      timeout: 45000,
      encoding: "utf8",
    });
    assert.equal(busy.status, 1);
    assert.match(busy.stderr, /Port 47183 is in use/);
    assert.equal((await get("/api/health")).status, 200);
    console.log("PASS packaged loopback server, origin checks, offline model and port conflict");
  } finally {
    proc.kill();
    await closed;
  }
}
