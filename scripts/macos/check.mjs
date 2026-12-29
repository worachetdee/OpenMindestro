// Check the application before imaging and again from the finished, read-only volume.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { buildFiles, checkedFile, digest, manifest } from "../package.mjs";

const [bundle, flag] = process.argv.slice(2);
assert.ok(
  bundle && (!flag || flag === "--serve" || flag === "--workspace"),
  "Pass OpenMindestro.app [--serve | --workspace]",
);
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
assert.equal(meta.CFBundleIdentifier, "io.github.worachetdee.openmindestro.mac");
assert.equal(
  meta.CFBundleShortVersionString,
  JSON.parse(fs.readFileSync(checkedFile("package.json"))).version,
);
assert.ok(!meta.LSUIElement && !meta.LSBackgroundOnly);
assert.equal(meta.NSPrincipalClass, "NSApplication");
assert.deepEqual(meta.NSAppTransportSecurity, { NSAllowsLocalNetworking: true });
assert.match(run("otool", "-L", binary), /WebKit\.framework/);
for (const arch of ["arm64", "x86_64"]) {
  assert.match(
    run("otool", "-arch", arch, "-l", binary),
    /cmd LC_LOAD_WEAK_DYLIB\s+cmdsize \d+\s+name [^\n]*\/FoundationModels\.framework\//,
    "Older macOS versions must be able to launch without Foundation Models",
  );
}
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

// Exercise only the address returned by our own signed launcher. The harness
// owns the input pipe, so it never needs to look up or signal a port's owner.
async function withLauncher(port, check) {
  const proc = spawn(binary, ["--serve", "--pipe", ...(port ? [String(port)] : [])], {
    stdio: ["pipe", "pipe", "inherit"],
  });
  const closed = once(proc, "close");
  const output = createInterface({ input: proc.stdout });
  try {
    const [line] = await Promise.race([
      once(output, "line", { signal: AbortSignal.timeout(45000) }),
      closed.then(() => {
        throw Error("Launcher exited before reporting its address");
      }),
    ]);
    const match = /^OpenMindestro is ready at http:\/\/127\.0\.0\.1:(\d+)$/.exec(line);
    assert.ok(match, line);
    const active = Number(match[1]);
    assert.ok(active >= 1024 && active <= 65535);
    const origin = "http://127.0.0.1:" + active;
    const get = (route, init) =>
      fetch(origin + route, {
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        ...init,
      });
    const health = async () => {
      assert.equal((await (await get("/api/health")).json()).version, manifest().version);
    };
    await health();
    assert.equal(
      await (await get("/")).text(),
      fs.readFileSync(path.join(web, "out/index.html"), "utf8"),
    );
    assert.equal((await get("/local-ai/starter.gguf", { method: "HEAD" })).status, 200);
    assert.equal((await get("/launcher.cjs")).status, 404);
    assert.equal((await get("/", { headers: { origin: "http://localhost" } })).status, 403);
    assert.equal((await get("/api/ai", { method: "POST" })).status, 403);
    // A same-origin invalid request reaches the input guard, without contacting a provider.
    assert.equal(
      (
        await get("/api/ai", {
          method: "POST",
          headers: { origin, "x-openmindestro": "ai", "Content-Type": "application/json" },
          body: "{}",
        })
      ).status,
      400,
    );
    return await check({ origin, port: active, get, health });
  } finally {
    proc.stdin.end();
    assert.equal((await closed)[0], 0);
  }
}

if (flag === "--serve" || flag === "--workspace") {
  const first = await withLauncher(undefined, async (a) => {
    await withLauncher(a.port, async (b) => {
      assert.notEqual(a.port, b.port);
      assert.equal((await a.get("/", { headers: { origin: b.origin } })).status, 403);
      assert.equal((await b.get("/", { headers: { origin: a.origin } })).status, 403);
      await a.health();
      await b.health();
      console.log("PASS two independent launchers", a.origin, b.origin);
    });
    await a.health();
    return a.port;
  });
  await withLauncher(first, async (restart) => {
    assert.equal(restart.port, first);
    if (flag !== "--workspace") return;
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), "openmindestro-test-"));
    try {
      const test = path.join(temp, "workspace-test");
      const cpu = process.arch === "arm64" ? "arm64" : "x86_64";
      execFileSync("xcrun", [
        "swiftc",
        "-swift-version", "5",
        "-target", cpu + "-apple-macos14.0",
        checkedFile("scripts/macos/Workspace.swift"),
        checkedFile("scripts/macos/WorkspaceWindow.swift"),
        checkedFile("scripts/macos/AppleModel.swift"),
        checkedFile("scripts/macos/WorkspaceTest.swift"),
        "-o", test,
      ], { stdio: "inherit" });
      execFileSync(test, [String(first)], { stdio: "inherit" });
    } finally {
      fs.rmSync(temp, { recursive: true });
    }
  });
  console.log(
    "PASS packaged server, offline model, origin guards, port fallback and address reuse",
  );
}
