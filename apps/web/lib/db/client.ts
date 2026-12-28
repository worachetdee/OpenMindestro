import { EV } from "@/lib/events";
import { findBrowserStore, rememberBrowserStore, type BrowserStore } from "./browser-store";
export const DB_CHANGED_EVENT = EV.dbChanged;
type Pending = {
  endpoint: DbWorkerEndpoint;
  resolve: (rows: unknown) => void;
  reject: (err: Error) => void;
};
type DbWorkerEndpoint = Pick<Worker, "postMessage" | "addEventListener" | "removeEventListener">;
type DbWorkerTransport = "shared" | "dedicated";
let worker: DbWorkerEndpoint | null = null;
let workerStop: ((failed?: boolean) => void) | null = null;
let workerTransport: DbWorkerTransport | null = null;
let sharedRespawn = 0;
let browserStore: BrowserStore | null | undefined;
let locating: Promise<void> | null = null;
function prefersShared() {
  const webKit =
    /AppleWebKit/i.test(navigator.userAgent) &&
    !/(Chrome|Chromium|Edg|OPR)\//i.test(navigator.userAgent);
  try {
    return !webKit && typeof window.SharedWorker === "function";
  } catch {
    return false;
  }
}
let seq = 0;
let corpseReapDeadline = 0;
let documentRetired = false;
const REAP_MS = 600;
const pending = new Map<number, Pending>();
function rejectEndpoint(endpoint: DbWorkerEndpoint, error: Error) {
  for (const [id, request] of pending) {
    if (request.endpoint !== endpoint) continue;
    pending.delete(id);
    request.reject(error);
  }
}
function retireWorker(endpoint: DbWorkerEndpoint, error: Error) {
  rejectEndpoint(endpoint, error);
  if (worker !== endpoint) return;
  corpseReapDeadline = Date.now() + REAP_MS;
  const stop = workerStop;
  worker = null;
  workerStop = null;
  workerTransport = null;
  try {
    stop?.(true);
  } catch {}
}
let lastLifeAt = 0;
function getWorker(): DbWorkerEndpoint {
  if (typeof window === "undefined") {
    throw new Error("db is browser-only");
  }
  if (!worker) {
    if (documentRetired) throw new Error("Cannot start the database while this page is closing");
    let endpoint: DbWorkerEndpoint;
    let errorTarget: EventTarget;
    let stop: () => void;
    let start = () => {};
    let transport: DbWorkerTransport;
    try {
      if (browserStore !== "idb" || !prefersShared()) throw new Error("dedicated worker required");
      const retry = sharedRespawn ? `&r=${sharedRespawn}` : "";
      const shared = new SharedWorker(`/db-worker.js?v=17${retry}`, {
        name: `om-db-v17${retry}`,
      });
      endpoint = shared.port;
      errorTarget = shared;
      start = () => shared.port.start();
      stop = () => shared.port.close();
      transport = "shared";
    } catch {
      const store = browserStore ? `&store=${browserStore}` : "";
      const dedicated = new Worker(`/db-worker.js?v=17${store}`);
      endpoint = dedicated;
      errorTarget = dedicated;
      stop = () => dedicated.terminate();
      transport = "dedicated";
    }
    const spawned = endpoint;
    let stopped = false;
    let errorScheduled = false;
    let failureRecorded = false;
    const recordFailure = () => {
      if (failureRecorded) return;
      failureRecorded = true;
      if (transport === "shared") sharedRespawn += 1;
    };
    const drop = (failed = false) => {
      if (failed) recordFailure();
      if (!stopped) {
        stopped = true;
        spawned.removeEventListener("message", onMessage);
        errorTarget.removeEventListener("error", onError);
        stop();
      }
      if (worker !== spawned) return;
      if (failed) corpseReapDeadline = Date.now() + REAP_MS;
      worker = null;
      workerStop = null;
      workerTransport = null;
    };
    const onMessage = (rawEvent: Event) => {
      const event = rawEvent as MessageEvent;
      const { id, ok, result, error, fatal, notify, stage } = event.data;
      if (worker === spawned) lastLifeAt = Date.now();
      if (stage) {
        return;
      }
      if (notify === "changed") {
        if (worker === spawned) window.dispatchEvent(new Event(DB_CHANGED_EVENT));
        return;
      }
      if (fatal) {
        const err = new Error(`the local database failed: ${fatal}`);
        rejectEndpoint(spawned, err);
        drop(true);
        return;
      }
      const p = pending.get(id);
      if (!p || p.endpoint !== spawned) return;
      pending.delete(id);
      if (ok) p.resolve(result);
      else p.reject(new Error(error));
    };
    const onError = (rawEvent: Event) => {
      if (errorScheduled || stopped) return;
      errorScheduled = true;
      recordFailure();
      const event = rawEvent as ErrorEvent;
      setTimeout(() => {
        drop(true);
        const err = new Error(
          `db worker failed: ${event.message ?? "no reason given (see the worker console)"}`,
        );
        rejectEndpoint(spawned, err);
      }, 300);
      if (worker === spawned) {
        worker = null;
        workerStop = null;
        workerTransport = null;
      }
    };
    spawned.addEventListener("message", onMessage);
    errorTarget.addEventListener("error", onError);
    start();
    worker = spawned;
    workerStop = drop;
    workerTransport = transport;
  }
  return worker;
}
const CALL_TIMEOUT_MS = 15000;
const HUNG_SILENCE_MS = 8000;
function timeoutMessage(action: string): string {
  if (action === "mode") {
    return "The workspace could not open. Close other tabs, check site storage and reopen OpenMindestro.";
  }
  return "The database stopped responding. Check the latest saved text and any recovery draft before continuing.";
}
function call(
  action: string,
  sql?: string,
  params?: unknown[],
  onDispatch?: (endpoint: DbWorkerEndpoint) => void,
): Promise<unknown> {
  if (!worker && browserStore === undefined && typeof window !== "undefined" && "navigator" in window) {
    locating ??= findBrowserStore()
      .then((store) => {
        browserStore = store;
      })
      .finally(() => {
        locating = null;
      });
    return locating.then(() => call(action, sql, params, onDispatch));
  }
  const reapWait = corpseReapDeadline - Date.now();
  if (!worker && reapWait > 0) {
    return new Promise((r) => setTimeout(r, reapWait)).then(() =>
      call(action, sql, params, onDispatch),
    );
  }
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const message = { id, action, sql, params, store: browserStore };
    let endpoint: DbWorkerEndpoint;
    const timer = setTimeout(
      () => {
        if (!pending.has(id)) return;
        pending.delete(id);
        if (action !== "mode" && worker === endpoint && Date.now() - lastLifeAt > HUNG_SILENCE_MS) {
          const err = new Error(timeoutMessage(action));
          retireWorker(endpoint, err);
          console.warn("[db] worker went silent mid-life — respawning on the next call");
        }
        reject(new Error(timeoutMessage(action)));
      },
      action === "mode" ? BOOT_HARD_CAP_MS : CALL_TIMEOUT_MS,
    );
    try {
      endpoint = getWorker();
      onDispatch?.(endpoint);
    } catch (err) {
      clearTimeout(timer);
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }
    pending.set(id, {
      endpoint,
      resolve: (rows) => {
        clearTimeout(timer);
        resolve(rows);
      },
      reject: (err) => {
        clearTimeout(timer);
        reject(err);
      },
    });
    try {
      endpoint.postMessage(message);
    } catch (err) {
      pending.delete(id);
      clearTimeout(timer);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}
export async function exec<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
  const rows = (await call("exec", sql, params)) as T[];
  return rows;
}
export function snapshotVault(): Promise<unknown> {
  return call("backup");
}
export async function restoreVaultSnapshot(snapshot: unknown): Promise<unknown> {
  const result = await call("restore-backup", undefined, [snapshot]);
  window.dispatchEvent(new Event(DB_CHANGED_EVENT));
  return result;
}
export type BatchStatement = {
  sql: string;
  params: unknown[];
  requireRows?: number;
  requireUniqueTitle?: true;
};
export async function execBatch(statements: BatchStatement[]): Promise<Record<string, unknown>[][]> {
  const rows = (await call("batch", undefined, [statements])) as Record<string, unknown>[][];
  return rows;
}
export type StorageMode = "opfs" | "idb" | "memory" | "readonly";
const SPAWN_SILENCE_MS = 4000;
const BOOT_STALL_MS = 10000;
const BOOT_HARD_CAP_MS = 30000;
function bootAttempt(): Promise<StorageMode> {
  return new Promise((resolve, reject) => {
    const spawnAt = Date.now();
    let booting: DbWorkerEndpoint | undefined;
    let settled = false;
    const finish = (err: Error | null, mode?: StorageMode) => {
      if (settled) return;
      settled = true;
      clearInterval(watchdog);
      if (err) {
        if (booting) retireWorker(booting, err);
        reject(err);
      } else resolve(mode!);
    };
    const watchdog = setInterval(() => {
      const now = Date.now();
      const alive = lastLifeAt > spawnAt;
      const silence = now - (alive ? lastLifeAt : spawnAt);
      if (!alive && silence > SPAWN_SILENCE_MS) {
        finish(new Error("the db worker never started"));
      } else if (alive && silence > BOOT_STALL_MS) {
        finish(new Error("the db worker went silent mid-boot"));
      } else if (now - spawnAt > BOOT_HARD_CAP_MS) {
        finish(new Error("the db boot exceeded its hard cap"));
      }
    }, 500);
    const handshake = call("mode", undefined, undefined, (endpoint) => {
      booting = endpoint;
    });
    (handshake as Promise<StorageMode>).then(
      (mode) => finish(null, mode),
      (err) => finish(err instanceof Error ? err : new Error(String(err))),
    );
  });
}
export async function storageMode(): Promise<StorageMode> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const mode = await bootAttempt();
      if (mode === "opfs" || mode === "idb") {
        browserStore = mode;
        rememberBrowserStore(mode);
      }
      return mode;
    } catch (err) {
      lastErr = err;
      console.warn(`[db] boot attempt ${attempt + 1} failed:`, err);
      await new Promise((r) => setTimeout(r, REAP_MS * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
export function flush(): Promise<void> {
  if (!worker) return Promise.resolve();
  return call("flush").then(() => undefined);
}
if (typeof window !== "undefined") {
  const flushNow = () => {
    void flush().catch((err) => console.error("[db] flush failed:", err));
  };
  window.addEventListener("pageshow", () => {
    documentRetired = false;
  });
  window.addEventListener("pagehide", () => {
    documentRetired = true;
    const w = worker;
    if (!w) return;
    const stop = workerStop;
    const transport = workerTransport;
    const releaseId = `release-${Date.now()}`;
    const put = () => {
      clearTimeout(cap);
      w.removeEventListener("message", onReleased);
      try {
        stop?.(false);
      } catch {}
      if (worker === w) {
        worker = null;
        workerStop = null;
        workerTransport = null;
      }
    };
    const onReleased = (event: MessageEvent) => {
      if (
        (
          event.data as {
            id?: string;
          } | null
        )?.id === releaseId
      )
        put();
    };
    const cap = setTimeout(put, 500);
    w.addEventListener("message", onReleased);
    try {
      w.postMessage({
        action: transport === "shared" ? "disconnect" : "release",
        id: releaseId,
      });
    } catch {
      put();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushNow();
  });
}

export function previewBackup(snapshot: unknown) {
  return call("preview-backup", undefined, [snapshot]) as Promise<{
    notes: number;
    attachments: number;
    links: number;
    revisions: number;
    skipped: number;
    paused: number;
    legacy: boolean;
  }>;
}
