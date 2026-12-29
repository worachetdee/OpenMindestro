import { providerGuards, providerUI, providerRestore } from "./providers.mjs";
import { companion } from "./companion.mjs";
import { inference } from "./inference.mjs";
import { appleModel } from "./apple.mjs";
import { replacement, tryUpdate, confirmUpdate } from "./offline.mjs";
import { macPorts } from "./mac-ports.mjs";
import { thinking } from "./thinking.mjs";
import { dropdowns } from "./controls.mjs";
import { firstSettingsLink, preferences, languages, modelContract } from "./preferences.mjs";
import {
  track,
  trackFailed,
  serverChecks,
  verifyCache,
  summarize,
  argumentsForLog,
  inspectLog,
} from "./network.mjs";
import { writeMore, markdown, freshEditor } from "./writing.mjs";
import { desktopHeader } from "./header.mjs";
import { compact, board, fold, appearance } from "./layout.mjs";
import {
  inputErrors,
  folderInput,
  roundTrip,
  exportNames,
  reimportNames,
  largeImport,
  missingPicture,
} from "./imports.mjs";
import { compatibility, invalidArchives } from "./archives.mjs";
import {
  quota,
  projectWrites,
  blockedLock,
  blockedSiteData,
  unavailable,
  tabs,
  sentinel,
  isolation,
  denyPersistence,
  fallback,
  interrupt,
  recover,
  firstInterruption,
  recoverFirst,
} from "./storage.mjs";
import { navigation } from "./navigation.mjs";
import { gallery } from "./templates.mjs";
import { tour } from "./tour.mjs";
import { checkAgenda, openings } from "./assistant.mjs";
import { plan, afterRestart, planTomorrow, onNextDay } from "./planning.mjs";
import { connect } from "./connect.mjs";
import { $, importPair, repeatPair, exportTest, addImage, restore, backup, unpack } from "./files.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, firefox, webkit } from "playwright";
const base = "http://127.0.0.1:47183";
const suite = process.env.OM_SUITE || "all";
const group = (name) => suite === "all" || suite === name;
assert.ok(
  [
    "all",
    "storage",
    "main",
    "archives",
    "imports",
    "layout",
    "writing",
    "prefs",
    "companion",
    "providers",
    "model",
    "faults",
    "browsers",
    "thinking",
    "offline",
    "calendar",
  ].includes(suite),
);
const unexpected = new Set();
let server, session, page, engine;
const launch = (entry = "apps/web/server.cjs") =>
  spawn(process.execPath, ["--require", "./tests/watch.cjs", entry], {
    stdio: ["ignore", "pipe", "pipe"],
  });
async function start(entry) {
  server = launch(entry);
  server.stderr.on("data", (s) => unexpected.add("server: " + s));
  const [out] = await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Server failed before binding " + [...unexpected].join(" "));
    }),
  ]);
  assert.ok(out.toString().includes(base));
  const binds = fs
    .readFileSync("/proc/net/tcp", "utf8")
    .split("\n")
    .filter(
      (row) =>
        row.includes(":" + Number(47183).toString(16).toUpperCase() + " ") && row.includes(" 0A "),
    );
  assert.ok(binds.length === 1 && binds[0].includes("0100007F:"), "127.0.0.1 listener");
  assert.equal((await fetch(base + "/api/health")).status, 200);
}
async function stop() {
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await once(server, "exit");
    server = null;
  }
}
async function closeBrowser() {
  await session.close();
  if (engine === chromium) inspectLog(unexpected);
  session = null;
}
async function browser(profile, config = {}) {
  engine = config.engine || chromium;
  session = await engine.launchPersistentContext(profile, {
    args:
      engine === chromium
        ? ["--disable-background-networking", "--no-sandbox", ...argumentsForLog()]
        : [],
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    ...config.options,
    serviceWorkers: config.storage ? "block" : "allow",
  });
  session.setDefaultTimeout(10000);
  session.on("request", (request) => {
    if (
      config.providerCalls &&
      request.method() === "POST" &&
      request.url() === base + "/api/ai" &&
      request.headers()["x-openmindestro"] === "ai"
    ) {
      config.providerCalls.push(request.postDataJSON());
    } else track(request, unexpected);
  });
  session.on("requestfailed", trackFailed);
  const watch = (p) =>
    p.on("websocket", (socket) => unexpected.add("WebSocket attempt " + socket.url()));
  session.on("page", watch);
  session.pages().forEach(watch);
  session.on("weberror", (error) => unexpected.add(String(error.error())));
  session.on("console", (m) => {
    if (/CSP |violates the following Content Security Policy|example\\.invalid/.test(m.text()))
      unexpected.add(m.text().slice(0, 160));
    if (["error", "warning"].includes(m.type())) console.log(m.type(), m.text().slice(0, 250));
  });
  await session.addInitScript(() => {
    window.addEventListener("securitypolicyviolation", (e) => console.error("CSP", e.blockedURI));
  });
  page = session.pages()[0];
  if (config.clock) await page.clock.install({ time: new Date(config.clock) });
  if (config.sentinel) {
    await page.goto(base + "/api/health");
    await sentinel(page);
  }
  if (config.storage) await denyPersistence(session, config.storage);
  await page.goto(base + (config.start || "/"));
}
const editor = () => page.locator(".tiptap[contenteditable=true]").first();
const ready = () => page.locator('[data-save-state="saved"]').first().waitFor();
async function write() {
  await page.getByRole("button", { name: "Start writing", exact: true }).click();
  await editor().waitFor();
  await page.waitForFunction(() => document.activeElement?.isContentEditable);
  await page.keyboard.insertText("Quartz & rice • 日本語 สวัสดี");
  await page.locator("[data-note-title]").fill("Sketchclub");
  await ready();
  await page.waitForTimeout(150);
  assert.equal(await editor().innerText(), "Quartz & rice • 日本語 สวัสดี");
}
async function check() {
  await editor().waitFor();
  await ready();
  assert.equal(await page.locator("[data-note-title]").inputValue(), "Sketchclub");
  assert.equal(await editor().innerText(), "Quartz & rice • 日本語 สวัสดี");
}
try {
  await start();
  await serverChecks();
  const collision = launch();
  let clash = "";
  collision.stderr.on("data", (data) => (clash += data));
  assert.equal((await once(collision, "exit"))[0], 1);
  assert.match(clash, /already in use/);
  console.log("PASS loopback binding, health and fixed terminal port");
  if (group("offline")) await macPorts(base, chromium);
  // The default suite never needs, requests or copies model weights.
  if (suite === "model") {
    for (const backend of [chromium, webkit, firefox]) {
      await browser("model-" + backend.name(), { engine: backend });
      await inference(page, backend.name());
      await closeBrowser();
    }
  }
  if (group("providers")) {
    await stop();
    await start("tests/provider-server.cjs");
    await providerGuards(base);
    let packet;
    for (const backend of [chromium, webkit, firefox]) {
      const providerCalls = [];
      await browser("providers-" + backend.name(), {
        engine: backend,
        providerCalls,
        options:
          backend === webkit
            ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
            : {},
      });
      const data = await providerUI(page, providerCalls, backend.name());
      if (data) packet = data;
      await closeBrowser();
    }
    await stop();
    await start();
    await browser("provider-restore");
    await providerRestore(page, packet);
    await closeBrowser();
  }
  if (group("companion")) {
    await browser("companion-wide");
    await companion(page, false);
    await closeBrowser();
    await browser("companion-narrow", {
      options: { isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } },
    });
    await companion(page, true);
    await closeBrowser();
  }
  if (group("offline")) {
    await browser("offline-replacement");
    await write();
    await verifyCache(page);
    const next = replacement();
    await stop();
    await start(next.server);
    await tryUpdate(page, next);
    await check();
    await closeBrowser();
    await browser("offline-replacement");
    await check();
    await confirmUpdate(page, next);
    await closeBrowser();
    await stop();
    await start();
  }
  if (group("browsers")) {
    for (const [name, backend] of [
      ["Firefox", firefox],
      ["WebKit", webkit],
    ]) {
      const profile = "additional-" + name;
      console.log("Opening headless Linux", name);
      await browser(profile, { engine: backend });
      await write();
      assert.ok(
        ["opfs", "idb"].includes(await page.evaluate(() => localStorage.getItem("om-db-store-v1"))),
      );
      await verifyCache(page);
      await page.reload();
      await check();
      await closeBrowser();
      await browser(profile, { engine: backend });
      await check();
      const driver = await page.evaluate(() => localStorage.getItem("om-db-store-v1"));
      await stop();
      await page.reload();
      await check();
      await closeBrowser();
      await start();
      console.log(
        "PASS",
        name,
        driver,
        "first writing, cached shell, restart and server-offline reload",
      );
    }
  }
  if (group("calendar")) {
    const options = { timezoneId: "Asia/Tokyo", locale: "en-US" };
    await browser("rollover", { options, clock: "2027-03-31T09:40:00+09:00" });
    const lane = await planTomorrow(page);
    await closeBrowser();
    await stop();
    await start();
    await browser("rollover", { options, clock: "2027-04-01T08:30:00+09:00" });
    await onNextDay(page, lane);
    await closeBrowser();
    await browser("openings-base");
    await $(page, "onboarding-next").click();
    const startEmpty = await unpack(await backup(page));
    await closeBrowser();
    await browser("openings");
    await openings(page, startEmpty);
    await closeBrowser();
  }
  if (group("thinking")) {
    await browser("idea-base");
    await $(page, "onboarding-next").click();
    const empty = await unpack(await backup(page));
    await closeBrowser();
    await browser("ideas");
    await thinking(page, empty);
    await closeBrowser();
    for (const backend of [chromium, webkit, firefox]) {
      await browser("controls-" + backend.name(), {
        engine: backend,
        options:
          backend === webkit
            ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
            : backend === firefox
              ? { viewport: { width: 951, height: 669 } }
              : {},
      });
      await dropdowns(page, empty, backend.name());
      await closeBrowser();
    }
  }
  if (group("prefs")) {
    await browser("mac-model", { options: { userAgent: "OpenMindestroMac/0.1.1" } });
    await appleModel(page);
    await closeBrowser();
    for (const topic of ["providers", "models"]) {
      await browser("link-" + topic, { start: "/settings/" + topic });
      await firstSettingsLink(page, topic);
      await closeBrowser();
    }
    await browser("preferences");
    await preferences(page);
    await closeBrowser();
    await browser("languages", {
      options: { isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } },
    });
    await languages(page);
    await closeBrowser();
    await browser("empty-model");
    await $(page, "onboarding-next").click();
    const packet = await unpack(await backup(page));
    await closeBrowser();
    await browser("model-contract");
    await modelContract(page, packet);
    await closeBrowser();
  }
  if (group("writing")) {
    await browser("first-title");
    await freshEditor(page);
    await closeBrowser();
    await browser("history");
    await writeMore(page);
    await closeBrowser();
    await browser("markdown");
    await markdown(page);
    await closeBrowser();
  }
  if (group("layout")) {
    for (const [width, height] of [
      [390, 844],
      [466, 678],
      [951, 669],
    ]) {
      await browser("touch-" + width, {
        options: { isMobile: true, hasTouch: true, viewport: { width, height } },
        start: width === 390 ? "/" : "/?duo=1&hinge=half",
      });
      if (width === 951) await fold(page);
      else await compact(page, width);
      await closeBrowser();
    }
    await browser("style");
    await appearance(page);
    const archive = await unpack(await backup(page));
    await closeBrowser();
    await browser("header-empty");
    await desktopHeader(page);
    await closeBrowser();
    await browser("header-full");
    await desktopHeader(page, archive);
    await closeBrowser();
    await browser("lanes");
    await board(page, archive);
    await closeBrowser();
  }
  if (group("faults")) {
    await browser("blockedSiteData", { storage: "blockedSiteData" });
    await blockedSiteData(page);
    await closeBrowser();
    await browser("idb-base", { storage: "idb" });
    const retry = await fallback(page, "idb");
    await closeBrowser();
    await browser("idb-abort", { storage: "quota" });
    await quota(page, retry);
    await closeBrowser();
    await browser("project-retry", { storage: "quota" });
    await projectWrites(page);
    await closeBrowser();
    for (const storage of ["noLocks", "deniedLocks"]) {
      await browser(storage, { storage });
      await fallback(page, "memory");
      await closeBrowser();
    }
    await browser("paused-writer", { start: "/api/health" });
    await blockedLock(page);
    await closeBrowser();
    await browser("saved-store", { storage: "idb", start: "/api/health" });
    await page.evaluate(() => localStorage.setItem("om-db-store-v1", "opfs"));
    await page.goto(base);
    await unavailable(page);
    await closeBrowser();
    await browser("idb-tabs", { storage: "idb" });
    await tabs(page);
    await closeBrowser();
  }
  if (group("storage")) {
    await browser("tabs");
    await tabs(page);
    await closeBrowser();
    await browser("isolation", { sentinel: true });
    await isolation(page);
    await closeBrowser();
    for (const storage of ["idb", "memory"]) {
      await browser(storage, { storage });
      await fallback(page, storage);
      await closeBrowser();
    }
    await browser("first-interrupted");
    await firstInterruption(page);
    await closeBrowser();
    await browser("first-interrupted");
    await recoverFirst(page);
    await closeBrowser();
    await browser("interrupted");
    const interrupted = await interrupt(page);
    await closeBrowser();
    await browser("interrupted");
    await recover(page, interrupted);
    await closeBrowser();
  }
  if (group("imports")) {
    await browser("badfiles");
    await inputErrors(page);
    await closeBrowser();
    await browser("folders");
    const dir = await folderInput(page);
    await closeBrowser();
    await browser("roundtrip");
    await roundTrip(page, dir);
    await closeBrowser();
    await browser("file-names-empty");
    await $(page, "onboarding-next").click();
    const empty = await unpack(await backup(page));
    await closeBrowser();
    await browser("file-names-export");
    const named = await exportNames(page, empty);
    await closeBrowser();
    await browser("file-names-reopen");
    await reimportNames(page, named);
    await closeBrowser();
    await browser("batch-report");
    await largeImport(page);
    await closeBrowser();
    await browser("missing-picture", {
      options: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    });
    await missingPicture(page);
    await closeBrowser();
  }
  if (group("archives")) {
    await browser("base-archive");
    await $(page, "onboarding-next").click();
    const packet = await unpack(await backup(page));
    await closeBrowser();
    for (const schema of [23, 24]) {
      await browser("legacy-" + schema);
      await compatibility(page, packet, schema);
      await closeBrowser();
    }
    await browser("invalid");
    await invalidArchives(page, packet);
    await closeBrowser();
  }
  if (group("main")) {
    await browser("templates");
    await gallery(page);
    await closeBrowser();
    await browser("tour");
    await tour(page);
    await closeBrowser();
    await browser("empty");
    await page.getByRole("button", { name: "Start writing", exact: true }).click();
    const empty = await unpack(await backup(page));
    await closeBrowser();
    await browser("local");
    await checkAgenda(page, empty);
    await closeBrowser();
    await browser("first");
    await write();
    console.log(
      "PASS initial writing, saved via",
      await page.evaluate(() => localStorage.getItem("om-db-store-v1")),
    );
    await verifyCache(page);
    await page.reload();
    await check();
    await closeBrowser();
    await stop();
    await start();
    await browser("first");
    await check();
    console.log("PASS exact title and body after browser and server restart");
    await stop();
    await page.reload();
    await check();
    console.log("PASS cached app and worker with server offline");
    await closeBrowser();
    await start();
    await browser("other");
    await page.getByRole("button", { name: "Start writing", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("om-active-note")), null);
    console.log("PASS empty second browser profile");
    await importPair(page);
    await repeatPair(page);
    await addImage(page);
    const files = await exportTest(page);
    await closeBrowser();
    await browser("restore");
    await restore(page, files);
    assert.deepEqual(
      (await unpack(await backup(page))).snapshot.tables,
      (await unpack(files)).snapshot.tables,
    );
    console.log("PASS clean restore and all portable rows identical");
    await connect(page);
    const work = await plan(page);
    await closeBrowser();
    await stop();
    await start();
    await browser("restore");
    const planned = await afterRestart(page, work);
    await closeBrowser();
    await browser("planned");
    await restore(page, planned);
    assert.deepEqual(
      (await unpack(await backup(page))).snapshot.tables,
      (await unpack(planned)).snapshot.tables,
    );
    console.log(
      "PASS complete snapshot with custom board, scheduled Spark, history, linked sources and attachment",
    );
    await navigation(page);
  }
  summarize();
  assert.deepEqual([...unexpected], []);
  console.log("PASS zero unexpected requests or errors");
} catch (error) {
  console.log("Unexpected", Array.from(unexpected).slice(0, 5));
  console.log(
    "Page",
    await session
      ?.pages()
      .at(-1)
      ?.locator("body")
      .innerText({ timeout: 1000 })
      .catch(() => null),
  );
  throw error;
} finally {
  await session?.close();
  await stop();
}
