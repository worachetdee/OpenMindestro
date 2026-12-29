import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import { createInterface } from "node:readline";
import { $, closeSettings } from "./files.mjs";

// The caller holds 47183 inside the disposable browser container. The Mac
// launcher's Node child owns only its own listener and exits on pipe EOF.
async function withChild(preferred, check) {
  const child = spawn(process.execPath, [
    "--require",
    "./tests/watch.cjs",
    "apps/web/launcher.cjs",
    String(preferred),
  ]);
  const closed = once(child, "close");
  const lines = createInterface({ input: child.stdout });
  let errors = "";
  child.stderr.on("data", (chunk) => (errors += chunk));
  try {
    const [line] = await Promise.race([
      once(lines, "line", { signal: AbortSignal.timeout(15000) }),
      closed.then(() => {
        throw Error("Launch failed. " + errors);
      }),
    ]);
    const match = /^OpenMindestro is ready at http:\/\/127\.0\.0\.1:(\d+)$/.exec(line);
    assert.ok(match, line);
    const port = Number(match[1]);
    assert.ok(port >= 1024 && port <= 65535);
    const hex = port.toString(16).toUpperCase().padStart(4, "0");
    const sockets = fs
      .readFileSync("/proc/net/tcp", "utf8")
      .split("\n")
      .filter((row) => row.includes(":" + hex + " ") && row.includes(" 0A "));
    assert.equal(sockets.length, 1);
    assert.ok(sockets[0].includes("0100007F:" + hex));
    return await check("http://127.0.0.1:" + port);
  } finally {
    child.stdin.end();
    const [code] = await closed;
    assert.equal(code, 0, errors);
    assert.equal(errors, "");
  }
}

async function status(url, headers = {}) {
  const request = http.get(url, { headers, agent: false });
  const [response] = await once(request, "response");
  response.resume();
  return response.statusCode;
}

export async function macPorts(base, chromium) {
  const browser = await chromium.launch({
    args: ["--no-sandbox", "--disable-background-networking"],
  });
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const unexpected = new Set();
  let used, noteURL;
  context.on("request", (request) => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== used)
      unexpected.add(request.url());
  });
  context.on("weberror", (error) => unexpected.add(String(error.error())));
  try {
    await withChild(new URL(base).port, async (origin) => {
      used = origin;
      assert.notEqual(origin, base);
      assert.equal(await status(origin + "/", { origin }), 200);
      assert.equal(await status(origin + "/", { origin: base }), 403);
      assert.equal(await status(origin + "/", { host: new URL(base).host }), 403);
      assert.equal(await status(base + "/", { origin }), 403);
      assert.equal(await status(origin + "/launcher.cjs"), 404);
      const page = await context.newPage();
      await page.goto(origin + "/settings/help");
      await $(page, "onboarding").getByText(new URL(origin).host, { exact: false }).waitFor();
      await $(page, "onboarding-next").click();
      await $(page, 'settings-pane="help"').getByText(origin, { exact: false }).waitFor();
      await closeSettings(page);
      const editor = page.locator(".tiptap[contenteditable=true]").first();
      await editor.fill("Remember this local address");
      await $(page, "note-title").fill("Port test");
      await $(page, "save-state=saved").waitFor();
      noteURL = page.url();
      await page.close();
    });
    await withChild(new URL(used).port, async (origin) => {
      assert.equal(origin, used);
      assert.equal(await status(origin + "/api/health"), 200);
      const page = await context.newPage();
      await page.goto(noteURL);
      const editor = page.locator(".tiptap[contenteditable=true]").first();
      await editor.waitFor();
      assert.equal(await editor.innerText(), "Remember this local address");
      assert.equal(await $(page, "note-title").inputValue(), "Port test");
      await page.close();
    });
    assert.equal(await status(base + "/api/health"), 200);
    assert.deepEqual([...unexpected], []);
    console.log("PASS Mac port fallback, isolated origins, active address, restart and saved note");
  } finally {
    await browser.close();
  }
}
