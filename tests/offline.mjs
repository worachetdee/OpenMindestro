import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

// Prepare a second local folder in the disposable container. Its worker
// expects an updated static resource. The server starts with the old bytes,
// then gets the new file to simulate finishing an interrupted replacement.
export function replacement() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "offline-copy-"));
  fs.cpSync("apps/web", temp, { recursive: true });
  const out = path.join(temp, "out");
  const script = path.join(out, "sw.js");
  const text = fs.readFileSync(script, "utf8");
  const mark = text.lastIndexOf(')({"entries":');
  assert.ok(mark > 0);
  const worker = text.slice(1, mark);
  const { entries, routes, version: original } = JSON.parse(text.slice(mark + 2, -2));
  const next = entries.find(([asset]) => asset === "/db-operations.js");
  const file = path.join(out, next[0]);
  const data = fs.readFileSync(file, "utf8") + "\n// Local update fixture\n";
  next[1] = createHash("sha256").update(data).digest("hex");
  const version = createHash("sha256")
    .update(JSON.stringify({ entries, routes, worker }))
    .digest("hex")
    .slice(0, 20);
  assert.notEqual(original, version);
  fs.writeFileSync(script, "(" + worker + ")(" + JSON.stringify({ entries, routes, version }) + ");");
  const manifest = path.join(out, "offline.json");
  fs.writeFileSync(
    manifest,
    JSON.stringify({ ...JSON.parse(fs.readFileSync(manifest, "utf8")), version }),
  );
  return {
    original,
    version,
    server: path.join(temp, "server.cjs"),
    repair: () => fs.writeFileSync(file, data),
  };
}

async function install(page) {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error("No update result")), 30000);
      reg.addEventListener(
        "updatefound",
        () => {
          const installing = reg.installing;
          function changed() {
            if (!["installed", "redundant"].includes(installing.state)) return;
            clearTimeout(timeout);
            resolve(installing.state);
          }
          installing.addEventListener("statechange", changed);
          changed();
        },
        { once: true },
      );
      reg.update().catch(reject);
    });
  });
}
const inventory = (p) =>
  p.evaluate(async () =>
    (await caches.keys()).filter((name) => name.startsWith("om-shell-v1-")).sort(),
  );
export async function tryUpdate(p, fixture) {
  const old = "om-shell-v1-" + fixture.original,
    next = "om-shell-v1-" + fixture.version;
  assert.equal(await install(p), "redundant");
  assert.deepEqual(await inventory(p), [old]);
  fixture.repair();
  assert.equal(await install(p), "installed");
  assert.deepEqual(await inventory(p), [old, next].sort());
  const unchanged = await p.evaluate(async () => {
    const active = await fetch("/db-operations.js");
    return !(await active.text()).includes("Local update fixture");
  });
  assert.equal(unchanged, true);
  console.log(
    "PASS incomplete replacement rejected, previous shell intact, repaired build waits for open tabs",
  );
}
export async function confirmUpdate(p, fixture) {
  await p.waitForFunction(
    async (next) =>
      (await caches.keys()).filter((name) => name.startsWith("om-shell-v1-")).join("") === next,
    "om-shell-v1-" + fixture.version,
  );
  assert.equal(
    await p.evaluate(async () =>
      (await (await fetch("/db-operations.js")).text()).includes("Local update fixture"),
    ),
    true,
  );
  console.log("PASS offline build activation after restart, old app cache retired, note unchanged");
}
