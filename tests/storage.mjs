import assert from "node:assert/strict";
import {
  $,
  backup,
  unpack,
  rows,
  settings,
  closeSettings,
  receive,
  importPair,
  reviewFile,
} from "./files.mjs";
const body = (p) => p.locator(".tiptap[contenteditable=true]").first();
const saved = (p) => p.locator('[data-save-state="saved"]').first().waitFor();
async function newText(p, name, prose) {
  await body(p).waitFor();
  await body(p).click();
  await p.keyboard.insertText(prose);
  await $(p, "note-title").fill(name);
  await saved(p);
}
export async function sentinel(p) {
  await p.evaluate(async () => {
    localStorage.setItem("mindestro-active-note", "foreign-sentinel");
    localStorage.setItem("mindestro-db-store-v1", "idb");
    sessionStorage.setItem("mindestro-theme", "foreign-sentinel");
    localStorage.setItem("mindestro-recovery-v1:foreign:example", '{"test":"foreign-sentinel"}');
    const root = await navigator.storage.getDirectory();
    const foreign = await root.getFileHandle("mindestro.db", { create: true });
    const write = await foreign.createWritable();
    await write.write("foreign-sentinel");
    await write.close();
    const pool = await root.getDirectoryHandle(".opfs-sahpool", { create: true });
    const opaque = await pool.getDirectoryHandle(".opaque", { create: true });
    await opaque.getFileHandle("foreign-sentinel", { create: true });
    await new Promise((resolve, reject) => {
      const request = indexedDB.open("mindestro", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("db");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result,
          put = db.transaction("db", "readwrite");
        put.objectStore("db").put("foreign-sentinel", "snapshot");
        put.oncomplete = () => {
          db.close();
          resolve();
        };
        put.onabort = () => reject(put.error);
      };
    });
    await (
      await caches.open("mindestro-cache-sentinel")
    ).put("/foreign-sentinel", new Response("retained"));
  });
}
export async function isolation(p) {
  await $(p, "onboarding-next").click();
  await newText(p, "Chalk tools", "Press the paper flat");
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await p.reload();
  await body(p).waitFor();
  const result = await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const db = await new Promise((resolve) => {
      const r = indexedDB.open("mindestro");
      r.onsuccess = () => resolve(r.result);
    });
    const value = await new Promise((resolve) => {
      const r = db.transaction("db").objectStore("db").get("snapshot");
      r.onsuccess = () => resolve(r.result);
    });
    db.close();
    const pool = await root.getDirectoryHandle(".opfs-sahpool");
    const marker = await (await pool.getDirectoryHandle(".opaque")).getFileHandle("foreign-sentinel");
    return [
      localStorage.getItem("om-db-store-v1"),
      localStorage.getItem("mindestro-active-note"),
      sessionStorage.getItem("mindestro-theme"),
      await (await (await root.getFileHandle("mindestro.db")).getFile()).text(),
      value,
      marker.name,
      await (await caches.match("/foreign-sentinel")).text(),
      localStorage.getItem("mindestro-db-store-v1"),
    ];
  });
  assert.deepEqual(result, ["opfs", ...Array(5).fill("foreign-sentinel"), "retained", "idb"]);
  const packet = await unpack(await backup(p));
  assert.equal(rows(packet, "notes").length, 1);
  assert.ok(!JSON.stringify(packet).includes("foreign-sentinel"));
  console.log("PASS foreign browser, database, OPFS, session and cache sentinels untouched");
}
export async function denyPersistence(context, mode) {
  if (mode === "blockedSiteData") {
    await context.addInitScript(() => {
      for (const [target, name] of [
        [window, "localStorage"],
        [window, "sessionStorage"],
        [window, "indexedDB"],
        [navigator, "storage"],
        [navigator, "serviceWorker"],
      ]) {
        Object.defineProperty(target, name, {
          configurable: true,
          get() {
            throw new DOMException("Blocked in this profile", "SecurityError");
          },
        });
      }
    });
    mode = "memory";
  }
  // Simulate browser APIs being unavailable in a worker. Only a disposable
  // profile receives this prefix. Neither the build nor storage code changes.
  await context.route("**/db-worker.js*", async (route) => {
    const response = await route.fetch();
    const noOPFS = 'Object.defineProperty(navigator.storage,"getDirectory",{value:undefined});';
    const modes = {
      idb: noOPFS,
      memory: noOPFS + 'Object.defineProperty(self,"indexedDB",{value:undefined});',
      noLocks: 'Object.defineProperty(navigator,"locks",{value:undefined});',
      deniedLocks:
        'Object.defineProperty(navigator,"locks",{value:{request:()=>Promise.reject(new DOMException("Storage locked","SecurityError"))}});',
      quota:
        noOPFS +
        [
          "const originalPut=IDBObjectStore.prototype.put;",
          "let failed=false;",
          "IDBObjectStore.prototype.put=function(value,key){",
          "const request=originalPut.call(this,value,key);",
          'if(!failed&&key==="snapshot"&&new TextDecoder().decode(value).includes("Quiet street")){',
          "failed=true;this.transaction.abort()",
          "}return request}",
        ].join(""),
    };
    const preface = modes[mode];
    assert.ok(preface);
    await route.fulfill({ response, body: preface + "\n" + (await response.text()) });
  });
}
export async function blockedSiteData(p) {
  await $(p, "onboarding-next").click();
  await $(p, "temporary-storage").waitFor();
  await newText(p, "Library desk", "Before closing the tab");
  assert.match(await $(p, "editor-status").innerText(), /In this tab only/);
  await settings(p, "shortcuts");
  const shortcut = $(p, "shortcuts");
  await shortcut.click();
  assert.equal(await shortcut.getAttribute("aria-checked"), "false");
  await closeSettings(p);
  await p.keyboard.press("Control+k");
  assert.equal(await p.locator("[data-search-overlay]").count(), 0);
  await settings(p, "shortcuts");
  assert.equal(await shortcut.getAttribute("aria-checked"), "false");
  await shortcut.click();
  await closeSettings(p);
  await p.keyboard.press("Control+k");
  await $(p, "search-overlay").waitFor();
  await p.keyboard.press("Escape");
  await $(p, "search-overlay").waitFor({ state: "hidden" });
  await settings(p, "help");
  await $(p, "build-id").waitFor();
  assert.doesNotMatch(await $(p, "build-id").innerText(), /Offline build [a-f0-9]{20}/);
  await closeSettings(p);
  const archive = await unpack(await backup(p));
  assert.deepEqual(
    rows(archive, "notes").map((n) => [n.title, n.content_md]),
    [["Library desk", "Before closing the tab"]],
  );
  console.log(
    "PASS browser blocked Web Storage and persistent databases, temporary editing, preferences and backup",
  );
}
export async function fallback(p, mode) {
  await $(p, "onboarding-next").click();
  if (mode === "memory") await $(p, "temporary-storage").waitFor();
  await newText(p, "Quiet street", "Market map");
  if (mode === "idb") {
    assert.equal(await p.evaluate(() => localStorage.getItem("om-db-store-v1")), "idb");
    await p.evaluate(() => localStorage.removeItem("om-db-store-v1"));
    await p.reload();
    await body(p).waitFor();
    assert.equal(await p.evaluate(() => localStorage.getItem("om-db-store-v1")), "idb");
  } else {
    assert.equal(await p.evaluate(() => localStorage.getItem("om-db-store-v1")), null);
    assert.match(await $(p, "editor-status").innerText(), /In this tab only/);
  }
  assert.equal(await body(p).innerText(), "Market map");
  const packet = await unpack(await backup(p));
  assert.equal(rows(packet, "notes")[0].content_md, "Market map");
  console.log(
    "PASS simulated storage denial,",
    mode === "idb" ? "real IndexedDB save and rediscovery" : "memory warning and explicit export",
  );
  return await backup(p);
}

const firstLine = "First page • 朝の散歩 ก้าวแรก";
const firstTitle = "Before breakfast";
export async function firstInterruption(p) {
  await $(p, "onboarding-next").click();
  await p.waitForFunction(() => document.activeElement?.isContentEditable);
  const session = await p.context().newCDPSession(p);
  // Hold the first database message in the page, then kill that renderer.
  // The normal recovery journal and profile storage remain unchanged.
  await p.evaluate((line) => {
    for (const prototype of [Worker.prototype, MessagePort.prototype]) {
      const send = prototype.postMessage;
      prototype.postMessage = function (message, ...args) {
        if (message?.action && JSON.stringify(message).includes(line)) {
          window.testHeldFirst = true;
          return;
        }
        return send.call(this, message, ...args);
      };
    }
  }, firstLine);
  await p.keyboard.insertText(firstLine);
  await p.waitForFunction(() => window.testHeldFirst);
  await $(p, "note-title").fill(firstTitle);
  await p.waitForFunction(
    (t) =>
      Object.entries(localStorage).some(
        ([key, value]) => key.startsWith("om-recovery-v1:") && JSON.parse(value).snapshot?.title === t,
      ),
    firstTitle,
  );
  const crash = p.waitForEvent("crash");
  void session.send("Page.crash").catch(() => {});
  await crash;
}

export async function recoverFirst(p) {
  await body(p).waitFor();
  assert.ok(!(await body(p).innerText()).includes(firstLine));
  await $(p, "recovery-review").waitFor({ timeout: 22000 });
  await $(p, "recovery-review").click();
  assert.ok((await $(p, "recovery-preview").innerText()).includes(firstLine));
  await $(p, "recovery-restore").click();
  await $(p, "recovery-open").click();
  await waitNote(p, firstTitle, firstLine);
  await p.reload();
  await waitNote(p, firstTitle, firstLine);
  const all = rows(await unpack(await backup(p)), "notes");
  assert.deepEqual(
    all.map((n) => [n.title, n.content_md]),
    [[firstTitle, firstLine]],
  );
  console.log("PASS crash before first database write, recovered one exact Unicode note and reopened");
}
export async function interrupt(p) {
  await importPair(p);
  await body(p).click();
  await p.keyboard.press("Control+End");
  const session = await p.context().newCDPSession(p);
  await p.keyboard.insertText(" Preserve this draft.");
  const journal = await p.evaluate(
    () => Object.entries(localStorage).find(([k]) => k.startsWith("om-recovery-v1:"))?.[1],
  );
  assert.ok(journal && journal.includes("Preserve this draft."));
  const crash = p.waitForEvent("crash");
  void session.send("Page.crash").catch(() => {});
  await crash;
  return JSON.parse(journal).snapshot;
}
export async function recover(p, draft) {
  await body(p).waitFor();
  assert.doesNotMatch(await body(p).innerText(), /Preserve this draft/);
  await $(p, "recovery-review").waitFor({ timeout: 22000 });
  await $(p, "recovery-review").click();
  const preview = $(p, "recovery-preview");
  assert.match(await preview.innerText(), /Preserve this draft/);
  await $(p, "recovery-restore").click();
  await $(p, "recovery-open").click();
  await p.waitForFunction(() =>
    document.querySelector(".tiptap")?.innerText.includes("Preserve this draft."),
  );
  const data = await unpack(await backup(p));
  const notes = rows(data, "notes");
  assert.equal(notes.length, 3);
  assert.equal(notes.filter((n) => n.content_md === draft.content_md).length, 1);
  assert.equal(notes.filter((n) => n.content_md.includes("Preserve this draft")).length, 1);
  console.log(
    "PASS renderer crash during an imported note edit, journal restart, exact additive recovery",
  );
}

async function addEnd(p, text) {
  await body(p).click();
  await p.keyboard.press("Control+End");
  await p.keyboard.insertText(text);
}
const href = (p, path) => new URL(path, p.url()).href;
async function waitNote(p, name, part) {
  await p.waitForFunction(
    ([name, part]) =>
      document.querySelector("textarea[data-note-title]")?.value === name &&
      document.querySelector(".tiptap")?.innerText.includes(part),
    [name, part],
  );
}
export async function tabs(p) {
  await $(p, "onboarding-next").click();
  await newText(p, "Garden desk", "First sketch");
  const id = await p.evaluate(() => localStorage.getItem("om-active-note"));
  const other = await p.context().newPage();
  await other.goto(href(p, "/write/" + id));
  await waitNote(other, "Garden desk", "First sketch");
  await Promise.all([$(p, "note-title").fill("Folding table"), addEnd(other, " at noon")]);
  await Promise.all([saved(p), saved(other)]);
  await Promise.all([
    waitNote(p, "Folding table", "at noon"),
    waitNote(other, "Folding table", "at noon"),
  ]);
  console.log("PASS simultaneous field edits in two tabs and cross-tab refresh");
  await Promise.all([addEnd(p, " in blue"), addEnd(other, " in ochre")]);
  const winner = await Promise.race(
    [p, other].map(async (tab, i) => {
      await tab.locator('[data-save-state="failed"]').waitFor();
      return 1 - i;
    }),
  );
  const good = [p, other][winner],
    conflict = [p, other][1 - winner];
  await saved(good);
  const won = winner ? "ochre" : "blue",
    lost = winner ? "blue" : "ochre";
  assert.equal(await body(good).innerText(), "First sketch at noon in " + won);
  assert.equal(await body(conflict).innerText(), "First sketch at noon in " + lost);
  await conflict.close();
  await $(good, "recovery-review").click();
  assert.match(await $(good, "recovery-preview").innerText(), new RegExp("in " + lost));
  await $(good, "recovery-restore").click();
  await $(good, "recovery-open").click();
  await pWait(good, lost);
  const restored = await unpack(await backup(good));
  const texts = rows(restored, "notes")
    .map((n) => n.content_md)
    .sort();
  assert.deepEqual(texts, ["First sketch at noon in blue", "First sketch at noon in ochre"]);
  console.log("PASS same-field conflict preserves both bodies through recovery");
  const follow = await good.context().newPage();
  await follow.goto(href(good, "/write/" + id));
  await pWait(follow, won);
  await good.close();
  await addEnd(follow, " continued");
  await saved(follow);
  await follow.reload();
  await pWait(follow, won + " continued");
  console.log("PASS writer handover after the first tab closes");
}
async function pWait(tab, part) {
  await tab.waitForFunction(
    (part) => document.querySelector(".tiptap")?.innerText.includes(part),
    part,
  );
}

export async function projectWrites(p) {
  await $(p, "onboarding-next").click();
  await newText(p, "January", "Floor plan");
  const startMove = async () => {
    await $(p, "note-project").click();
    await $(p, "folder-new").click();
  };
  const input = $(p, "folder-new-input");
  await startMove();
  await input.fill("Planning");
  await input.press("Enter");
  await $(p, 'note-project="Planning"').waitFor();
  await startMove();
  for (const bad of ["..", "Map/../Route", "/"]) {
    await input.fill(bad);
    await input.press("Enter");
    await p.locator('[data-folder-pick] [role="alert"]').waitFor();
    assert.equal(await input.getAttribute("aria-invalid"), "true");
  }
  // The quota fixture rejects the next snapshot containing this destination.
  await input.fill("Quiet street");
  await input.press("Enter");
  const error = $(p, 'storage-error="write"');
  await error.waitFor();
  assert.match(await error.innerText(), /could not save this change/);
  await p.reload();
  await waitNote(p, "January", "Floor plan");
  await $(p, 'note-project="Planning"').waitFor();
  assert.equal(rows(await unpack(await backup(p)), "notes")[0].folder, "Planning");
  await $(p, "note-project").click();
  await $(p, "folder-clear").click();
  await $(p, 'note-project=""').waitFor();
  assert.equal(rows(await unpack(await backup(p)), "notes")[0].folder, null);
  console.log(
    "PASS invalid or rejected project moves retain the original assignment until explicit clear",
  );
}

export async function quota(p, archive) {
  await $(p, "setup-restore").click();
  await reviewFile(p, archive);
  await $(p, "backup-preview").waitFor();
  await $(p, "backup-submit").click();
  await p.locator("[data-dialog-shell] [role=alert]").waitFor();
  await p.keyboard.press("Escape");
  await $(p, "backup-file").waitFor({ state: "hidden" });
  await $(p, "onboarding-next").click();
  const before = await unpack(await backup(p));
  assert.equal(rows(before, "notes").length, 0, "A rejected IndexedDB commit must roll back in SQLite");
  await settings(p);
  await $(p, "restore-open").click();
  await reviewFile(p, archive);
  await $(p, "backup-preview").waitFor();
  await $(p, "backup-submit").click();
  await waitNote(p, "Quiet street", "Market map");
  await p.reload();
  await waitNote(p, "Quiet street", "Market map");
  assert.deepEqual(
    (await unpack(await backup(p))).snapshot.tables,
    (await unpack(archive)).snapshot.tables,
  );
  console.log("PASS aborted IndexedDB transaction rolled back in SQLite and clean restore retried");
}
export async function blockedLock(p) {
  await p.evaluate(
    () =>
      new Promise((ready) => {
        void navigator.locks.request(
          "om-writer",
          () =>
            new Promise((resolve) => {
              window.releaseTestWriter = resolve;
              ready();
            }),
        );
      }),
  );
  const other = await p.context().newPage();
  await other.goto(href(p, "/"));
  await other.waitForFunction(async () =>
    (await navigator.locks.query()).pending.some((lock) => lock.name === "om-writer"),
  );
  await other.waitForTimeout(4000);
  assert.equal(await other.locator("[data-onboarding-next]").count(), 0);
  assert.equal(await other.evaluate(() => localStorage.getItem("om-db-store-v1")), null);
  await p.evaluate(() => window.releaseTestWriter());
  await $(other, "onboarding-next").click();
  await newText(other, "Handoff", "After the lock was released");
  await other.reload();
  await waitNote(other, "Handoff", "After the lock was released");
  console.log("PASS silent writer was respected and closed without a forced takeover");
}
export async function unavailable(p) {
  await p.locator("[data-storage-error]").waitFor({ timeout: 15000 });
  assert.equal(await p.locator("[data-onboarding-next], [data-note-title]").count(), 0);
  assert.equal(await p.evaluate(() => localStorage.getItem("om-db-store-v1")), "opfs");
  console.log("PASS blocked access to established storage never opened a second database");
}
