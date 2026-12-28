import fs from "node:fs";
import http from "node:http";
import assert from "node:assert/strict";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const base = "http://127.0.0.1:47183";
const { files, routes, version } = JSON.parse(fs.readFileSync("apps/web/out/offline.json", "utf8"));
const allowed = new Set([
  ...files,
  ...routes,
  "/sw.js",
  "/offline.json",
  "/api/health",
  "/api/offline",
  "/favicon.ico",
  "/local-ai/starter.gguf",
]);
const observed = new Map(),
  failed = new Map();
let contexts = 0;
export function track(request, unexpected) {
  const { origin, pathname, search, protocol } = new URL(request.url());
  if (["about:", "blob:", "data:"].includes(protocol)) return;
  const deep = /^\/(?:notes|write|settings)\/[A-Za-z0-9_-]+$/.test(pathname);
  const worker = request.serviceWorker() != null;
  const key = worker ? "service-worker" : request.resourceType();
  observed.set(key, (observed.get(key) || 0) + 1);
  if (
    origin !== base ||
    (!deep && !allowed.has(pathname)) ||
    (request.method() !== "GET" &&
      !(pathname === "/local-ai/starter.gguf" && request.method() === "HEAD")) ||
    request.postDataBuffer() ||
    (search && !/^\?(?:duo=1&hinge=half|v=(?:17|7)(?:&(?:store=(?:idb|opfs)|r=\d+))?)$/.test(search))
  ) {
    unexpected.add(
      "Unexpected browser request " + request.method() + " " + request.url().slice(0, 130),
    );
  }
}
export function trackFailed(request) {
  const reason = request.failure()?.errorText ?? "unknown";
  failed.set(reason, (failed.get(reason) || 0) + 1);
}
export function argumentsForLog() {
  const log = path.resolve("network-" + ++contexts + ".json");
  return ["--log-net-log=" + log];
}
export function inspectLog(unexpected) {
  const filename = "network-" + contexts + ".json";
  const { constants, events } = JSON.parse(fs.readFileSync(filename, "utf8"));
  const names = Object.fromEntries(Object.entries(constants.logEventTypes).map(([k, v]) => [v, k]));
  for (const event of events) {
    const { params = {} } = event,
      name = names[event.type];
    if (
      name === "URL_REQUEST_START_JOB" &&
      /^https?:|^wss?:/.test(params.url) &&
      new URL(params.url).origin !== base
    ) {
      unexpected.add("Non-local network log entry " + new URL(params.url).hostname);
    }
    if (/HOST_RESOLVER|DNS_/.test(name) && /\.example\.invalid\b/i.test(JSON.stringify(params))) {
      unexpected.add("Unexpected DNS check for a link in note text");
    }
    if (
      name === "TCP_CONNECT_ATTEMPT" &&
      params.address &&
      !/^127\.0\.0\.1:47183$/.test(params.address)
    ) {
      unexpected.add("Non-local TCP attempt " + params.address);
    }
  }
  fs.unlinkSync(filename);
}
export function summarize() {
  console.log(
    "Browser HTTP by source",
    Object.fromEntries(observed),
    "failed loads",
    Object.fromEntries(failed),
    "network logs",
    contexts,
  );
}

function check(path, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(base + path, { agent: false, ...options }, (res) => {
      res.resume();
      res.once("end", () => resolve(res));
    });
    req.once("error", reject);
    req.end();
  });
}
export async function serverChecks() {
  const asset = await check(
    files.find((f) => f.endsWith(".woff2")),
    { method: "HEAD" },
  );
  assert.equal(asset.statusCode, 200);
  assert.match(asset.headers["content-security-policy"], /connect-src 'self';/);
  assert.match(asset.headers["content-security-policy"], /frame-ancestors 'none'/);
  assert.equal(asset.headers["x-dns-prefetch-control"], "off");
  assert.equal(asset.headers["referrer-policy"], "no-referrer");
  assert.equal((await check("/", { headers: { host: "other.invalid:47183" } })).statusCode, 403);
  assert.equal((await check("/", { headers: { origin: "https://other.invalid" } })).statusCode, 403);
  assert.equal(
    (await check("/api/health", { method: "POST", headers: { "x-test": "method" } })).statusCode,
    405,
  );
  assert.equal((await check("/api/unknown")).statusCode, 404);
  assert.equal((await check("/server.cjs")).statusCode, 404);
  assert.equal((await check("/providers.cjs")).statusCode, 404);
  assert.equal((await check("/api/ai")).statusCode, 405);
  assert.equal((await check("/notes/1", { method: "HEAD" })).statusCode, 200);
  const starter = "/local-ai/starter.gguf";
  const found = process.env.OM_SUITE === "model";
  const head = await check(starter, { method: "HEAD" });
  assert.equal(head.statusCode, found ? 200 : 204);
  assert.equal(head.headers["cache-control"], "no-store");
  assert.equal(
    (await check(starter, { method: "POST", headers: { "x-test": "method" } })).statusCode,
    405,
  );
  assert.equal((await check("/SmolLM2-135M-Instruct-Q4_K_M.gguf")).statusCode, 404);
  if (!found) assert.equal((await check(starter)).statusCode, 204);
  const reply = await fetch(base + "/api/offline");
  assert.deepEqual(await reply.json(), { version });
  console.log("PASS local file allowlist, origin and method checks, offline build discovery");
}
export async function verifyCache(page) {
  // Animation-frame polling can stall in headless Firefox after inference.
  // Check both the registration and this tab from the test runner's clock.
  const deadline = Date.now() + 30000;
  while (true) {
    const state = await page.evaluate(async () => {
      const worker = navigator.serviceWorker;
      const registration = await worker?.getRegistration();
      return { active: registration?.active?.state, controller: worker?.controller?.state };
    });
    if (state.active === "activated" && state.controller === "activated") break;
    assert.ok(Date.now() < deadline, "Offline worker did not activate " + JSON.stringify(state));
    await delay(100);
  }
  const data = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((n) => n.startsWith("om-shell-v1-"));
    return {
      names,
      files: await Promise.all(
        names.map(async (n) =>
          (await (await caches.open(n)).keys()).map((request) => new URL(request.url).pathname).sort(),
        ),
      ),
    };
  });
  assert.deepEqual(data.names, ["om-shell-v1-" + version]);
  assert.deepEqual(data.files[0], files.toSorted());
  console.log("PASS verified shell cache membership", files.length, "files", version);
}
