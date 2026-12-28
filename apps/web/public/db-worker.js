const SHARED = "onconnect" in self;
const pagePorts = new Set();
function postToPage(message, target) {
  if (target) {
    target.postMessage(message);
    return;
  }
  if (!SHARED) {
    self.postMessage(message);
    return;
  }
  for (const port of pagePorts) {
    try {
      port.postMessage(message);
    } catch {
      pagePorts.delete(port);
    }
  }
}
let fatalReported = false;
function reportFatal(reason) {
  if (fatalReported) return;
  fatalReported = true;
  try {
    postToPage({ fatal: String(reason || "unknown failure in the db worker") });
  } catch {}
}
self.addEventListener("error", (e) => {
  reportFatal(e?.message || (e?.filename ? `error in ${e.filename}` : "uncaught error"));
});
self.addEventListener("unhandledrejection", (e) => {
  const r = e?.reason;
  reportFatal((r && (r.message || r)) || "unhandled rejection");
});
function stage(name) {
  try {
    postToPage({ stage: name });
  } catch {}
}
stage("spawned");
const bootTick = setInterval(() => stage("tick"), 2000);
const IDB_NAME = "om-workspace-v1";
const IDB_STORE = "db";
const IDB_KEY = "snapshot";
function idbOpen() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("no indexeddb"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexeddb open failed"));
  });
}
async function idbLoad() {
  const db = await idbOpen();
  try {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      tx.oncomplete = () => resolve(req.result ?? null);
      tx.onabort = () => reject(tx.error ?? new Error("Reading saved notes was interrupted"));
    });
  } finally {
    db.close();
  }
}
async function idbSave(bytes) {
  const db = await idbOpen();
  try {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(bytes, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Saving notes was interrupted"));
    });
  } finally {
    db.close();
  }
}
const WRITE_RE =
  /^(?:\s|;|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*(?:insert|update|delete|replace|create|drop|alter|begin|commit|end|vacuum)\b/i;

// Only a single writer can run an operation. In snapshot mode a SQL commit
// becomes visible after its IndexedDB transaction commits. Keep the last
// durable bytes to roll back a rejected write, including a full restore.
async function openLocalBackend(expected, temporary = false) {
  if (temporary && expected)
    throw Error("Cannot protect the saved workspace without a browser write lock.");
  const V = "?v=7";
  self.__SQLITE_MODULE_URL = new URL("/sqlite3/index.mjs", self.location.href).href;
  stage("sqlite-loading");
  importScripts(
    "/sqlite3/sqlite3-classic.js" + V,
    "/sqlite3/migrations-classic.js" + V,
    "/db-operations.js" + V,
    "/vault-backup.js" + V,
  );
  const sqlite = await self.sqlite3InitModule({
    locateFile: (file) => "/sqlite3/" + file + V,
    print: () => {},
    printErr: (msg) => console.error("[sqlite]", msg),
  });
  stage("sqlite-ready");
  let db;
  let mode = "memory";
  let pool;
  let committed;
  const deadline = async (work, ms, label) => {
    let timer;
    try {
      return await Promise.race([
        work,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error(label + " did not respond")), ms);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
  function memoryDb(bytes) {
    const opened = new sqlite.oo1.DB(":memory:");
    if (bytes) {
      const { capi, wasm } = sqlite;
      const p = wasm.allocFromTypedArray(bytes);
      const result = capi.sqlite3_deserialize(
        opened.pointer,
        "main",
        p,
        bytes.length,
        bytes.length,
        capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE,
      );
      if (result !== 0) {
        opened.close();
        throw Error("Could not read the saved workspace.");
      }
    }
    opened.exec("PRAGMA foreign_keys=ON");
    return opened;
  }
  const file = "/openmindestro.sqlite3";
  if (!temporary && expected !== "idb") {
    stage("vfs");
    try {
      pool = await deadline(
        sqlite.installOpfsSAHPoolVfs({
          name: "om-workspace",
          directory: ".om-workspace-v1",
        }),
        6000,
        "Browser file storage",
      );
    } catch (error) {
      // A slow existing pool may still open. Never redirect a known workspace
      // or a lock timeout to a different database.
      if (expected || /did not respond|NoModificationAllowed|locked/i.test(String(error))) throw error;
      console.warn("Browser file storage unavailable. Trying IndexedDB.", error);
    }
    if (pool) {
      if (expected === "opfs" && !pool.getFileNames().includes(file))
        throw Error("The saved database file is missing.");
      db = new pool.OpfsSAHPoolDb(file);
      db.exec("PRAGMA foreign_keys=ON");
      mode = "opfs";
    }
  }
  if (!db) {
    if (!temporary) {
      try {
        const found = await deadline(idbLoad(), 4000, "IndexedDB");
        if (!found && expected === "idb") throw Error("The saved snapshot is missing.");
        if (found) {
          if (!(found instanceof Uint8Array || found instanceof ArrayBuffer) || !found.byteLength)
            throw Error("The saved snapshot is unreadable.");
          committed = found instanceof Uint8Array ? found : new Uint8Array(found);
        }
        mode = "idb";
      } catch (error) {
        if (expected || /did not respond|unreadable/.test(String(error))) throw error;
        console.warn("Temporary storage only", error);
      }
    }
    db = memoryDb(committed);
  }
  stage("open:" + mode);
  const current = Number(db.selectValue("PRAGMA user_version")) || 0;
  if (current > self.MIGRATIONS.at(-1).version) throw Error("This workspace needs a newer build.");
  let migrated = false;
  for (const migration of self.MIGRATIONS) {
    if (migration.version <= current) continue;
    db.exec("BEGIN");
    try {
      db.exec(migration.sql);
      db.exec("PRAGMA user_version = " + migration.version);
      db.exec("COMMIT");
      migrated = true;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  async function persist() {
    if (mode !== "idb") return;
    try {
      const copy = sqlite.capi.sqlite3_js_db_export(db.pointer);
      await idbSave(copy);
      committed = copy;
    } catch (error) {
      if (!committed && !expected) {
        // No data has been stored yet and even creation failed.
        mode = "memory";
        console.warn("Temporary storage only", error);
        return;
      }
      try {
        db.close();
        db = memoryDb(committed);
      } catch (failure) {
        reportFatal(failure);
      }
      throw Error("Browser storage rejected this save. Free some space and try again.");
    }
  }
  if (migrated) await persist();

  const run = (sql, bind = []) => {
    const rows = [];
    db.exec({ sql, bind, rowMode: "object", resultRows: rows });
    return rows;
  };
  let healed = false;
  async function execute({ action, sql, params }) {
    let result;
    let wrote = false;
    switch (action) {
      case "mode":
        result = mode;
        break;
      case "flush":
        result = true;
        break;
      case "preview-backup":
        result = self.LocalBackup.preview(run, params[0]);
        break;
      case "backup":
        result = self.LocalBackup.snapshot(run);
        break;
      case "batch":
        result = self.LocalDbOperations.batch(run, params[0]);
        wrote = true;
        break;
      case "restore-backup":
        if (mode === "memory") throw Error("Restoring requires persistent storage.");
        result = self.LocalBackup.restore(run, params[0]);
        wrote = true;
        break;
      case "exec": {
        const changes = db.changes(true);
        for (let n = 0; ; n++) {
          try {
            result = run(sql, params);
            break;
          } catch (error) {
            const words = String(error);
            if (!healed && /CORRUPT_VTAB|malformed/i.test(words) && /notes_fts/i.test(sql)) {
              healed = true;
              run("INSERT INTO notes_fts(notes_fts) VALUES('rebuild')");
              continue;
            }
            if (!/SQLITE_BUSY|database is locked/i.test(words) || n >= 4) throw error;
            await new Promise((resolve) => setTimeout(resolve, 25 * (n + 1)));
          }
        }
        wrote = changes !== db.changes(true) || WRITE_RE.test(sql);
        break;
      }
      default:
        throw Error("Unknown database action");
    }
    if (wrote) await persist();
    return { result, wrote };
  }
  async function release() {
    db.close();
    await pool?.pauseVfs?.();
  }
  return { mode, execute, release };
}

// Each origin has one writer. Other workers address requests to the holder,
// and get their own turn when its Web Lock is released. A slow tab can never
// have its lock stolen. A transferred write with an unknown outcome is not
// automatically replayed against a second database connection.
const TAB_ID = crypto.randomUUID();
const bc = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("om-db");
let expected = SHARED ? "idb" : new URLSearchParams(self.location.search).get("store");
let local = null;
let writerReady = false;
let releaseWriter;
let closing = false;
let queued = Promise.resolve();
let notifyTimer;
const requests = new Map();

function changed() {
  if (notifyTimer) return;
  notifyTimer = setTimeout(() => {
    notifyTimer = null;
    postToPage({ notify: "changed" });
  }, 150);
}

function onWriter(message, remote = false) {
  const operation = queued.then(async () => {
    if (!local || closing) throw Error("The writer tab closed. Check your most recent change.");
    if (message.store && message.store !== local.mode)
      throw Error("The saved workspace is unavailable.");
    if (message.expires && Date.now() > message.expires) throw Error("This change timed out.");
    const { result, wrote } = await local.execute(message);
    if (wrote) {
      if (remote || SHARED) changed();
      if (writerReady) bc?.postMessage({ changed: true });
    }
    return result;
  });
  queued = operation.catch(() => {});
  return operation;
}

function sendWaiting(owner) {
  for (const [key, request] of requests) {
    if (request.owner === owner) continue;
    const { message, resolve, reject } = request;
    if (
      request.owner &&
      !(
        ["mode", "flush", "preview-backup", "backup"].includes(message.action) ||
        (message.action === "exec" && /^\s*SELECT\b/i.test(message.sql))
      )
    ) {
      reject(Error("The writer tab closed during a save. Check the latest version before retrying."));
      continue;
    }
    request.owner = owner;
    if (owner === TAB_ID) {
      onWriter(message).then(resolve, reject);
    } else {
      bc.postMessage({ to: owner, from: TAB_ID, key, message });
    }
  }
}

function forward(message) {
  return new Promise((resolve, reject) => {
    const key = crypto.randomUUID();
    const duration = 12000;
    const timer = setTimeout(
      () =>
        finish(
          false,
          Error("The writer tab did not respond. Close other OpenMindestro tabs and try again."),
        ),
      duration,
    );
    function finish(ok, value) {
      clearTimeout(timer);
      requests.delete(key);
      if (ok) resolve(value);
      else reject(value);
    }
    requests.set(key, {
      message: { ...message, expires: Date.now() + duration },
      resolve: (value) => finish(true, value),
      reject: (error) => finish(false, error),
    });
    bc.postMessage({ ping: TAB_ID });
  });
}

if (bc)
  bc.onmessage = ({ data }) => {
    if (!data || closing || (data.to && data.to !== TAB_ID)) return;
    if (data.changed) {
      changed();
      return;
    }
    if (data.ping) {
      if (writerReady) bc.postMessage({ to: data.ping, owner: TAB_ID });
      return;
    }
    if (data.owner) {
      sendWaiting(data.owner);
      return;
    }
    if (data.message && writerReady) {
      const reply = { from: TAB_ID, to: data.from, reply: data.key };
      onWriter(data.message, true).then(
        (result) => bc.postMessage({ ...reply, ok: true, result }),
        (error) => bc.postMessage({ ...reply, ok: false, error: error.message }),
      );
      return;
    }
    const waiting = requests.get(data.reply);
    if (waiting?.owner !== data.from || !waiting) return;
    if (data.ok) waiting.resolve(data.result);
    else waiting.reject(Error(data.error));
  };

async function openTemporary() {
  if (expected) throw Error("Write coordination is unavailable. Check your site permissions.");
  local = await openLocalBackend(null, true);
}

async function connect() {
  let locks;
  try {
    locks = navigator.locks;
  } catch {}
  if (!locks?.request) return openTemporary();
  await new Promise((resolve, reject) => {
    let entered = false;
    const failed = (error) => {
      for (const call of requests.values()) call.reject(error);
      reportFatal(error);
      reject(error);
    };
    const hold = async (lock) => {
      if (!lock) throw Error("The browser could not acquire a write lock.");
      if (closing) return;
      const held = new Promise((done) => {
        releaseWriter = done;
      });
      const opened = await openLocalBackend(expected);
      if (closing) {
        await opened.release();
        return;
      }
      local = opened;
      if (opened.mode === "memory") {
        resolve();
        return;
      }
      writerReady = true;
      sendWaiting(TAB_ID);
      bc?.postMessage({ owner: TAB_ID });
      resolve();
      await held;
      writerReady = false;
    };
    locks
      .request("om-writer", { ifAvailable: true }, (lock) => {
        entered = true;
        if (lock) return hold(lock);
        if (!bc) throw Error("Close the other OpenMindestro tab before continuing.");
        stage("forwarder");
        void locks.request("om-writer", hold).catch(failed);
        resolve();
      })
      .catch((error) => {
        if (entered || expected) reject(error);
        else openTemporary().then(resolve, reject);
      });
  });
}
const backendReady = connect();
void backendReady
  .then(
    () => stage("ready"),
    () => {},
  )
  .finally(() => clearInterval(bootTick));

async function disconnect(id, page) {
  if (SHARED) {
    pagePorts.delete(page);
    if (pagePorts.size) {
      postToPage({ id, ok: true, result: true }, page);
      page.close();
      return;
    }
  }
  closing = true;
  try {
    await queued;
    if (local) await local.release();
  } finally {
    writerReady = false;
    releaseWriter?.();
    postToPage({ id, ok: true, result: true }, page);
    if (SHARED) {
      page.close();
      self.close();
    }
  }
}

async function handlePageMessage({ data }, page) {
  const { id, action } = data;
  try {
    await backendReady;
    if (action === "release" || action === "disconnect") {
      await disconnect(id, page);
      return;
    }
    if (closing) throw Error("The database worker is closing.");
    const result = await (local ? onWriter(data) : forward(data));
    if (action === "mode" && (result === "idb" || result === "opfs")) expected = result;
    postToPage({ id, ok: true, result }, page);
  } catch (error) {
    postToPage({ id, ok: false, error: String(error?.message || error) }, page);
  }
}
if (SHARED) {
  self.onconnect = (event) => {
    const page = event.ports[0];
    if (closing) {
      page.postMessage({ fatal: "Reconnecting to your workspace." });
      return;
    }
    pagePorts.add(page);
    page.onmessage = (message) => void handlePageMessage(message, page);
    page.start();
    postToPage({ stage: "connected:shared" }, page);
  };
} else {
  self.onmessage = (event) => void handlePageMessage(event, self);
}
