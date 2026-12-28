export type BrowserStore = "idb" | "opfs";
const KEY = "om-db-store-v1";
export function rememberBrowserStore(store: BrowserStore) {
  try {
    localStorage.setItem(KEY, store);
  } catch {}
}
async function hasFiles(): Promise<boolean> {
  let root: FileSystemDirectoryHandle | undefined;
  try {
    root = await navigator.storage?.getDirectory?.();
  } catch (error) {
    if ((error as DOMException).name === "SecurityError") return false;
    throw error;
  }
  if (!root) return false;
  try {
    const pool = await root.getDirectoryHandle(".om-workspace-v1");
    const files = await pool.getDirectoryHandle(".opaque");
    if (!(await files.keys().next()).done) return true;
  } catch (error) {
    if ((error as DOMException).name !== "NotFoundError") throw error;
  }
  return false;
}
function hasSnapshot(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      if (typeof indexedDB === "undefined") return resolve(false);
      request = indexedDB.open("om-workspace-v1");
    } catch (error) {
      if ((error as DOMException).name === "SecurityError") return resolve(false);
      return reject(error);
    }
    request.onupgradeneeded = () => {
      request.transaction?.abort();
      resolve(false);
    };
    request.onerror = (event) => {
      event.preventDefault();
      if (request.error?.name === "SecurityError") return resolve(false);
      reject(request.error);
    };
    request.onsuccess = () => {
      const db = request.result;
      try {
        if (!db.objectStoreNames.contains("db")) return resolve(false);
        const tx = db.transaction("db", "readonly");
        const key = tx.objectStore("db").getKey("snapshot");
        tx.oncomplete = () => resolve(key.result !== undefined);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}
export async function findBrowserStore(): Promise<BrowserStore | null> {
  try {
    const known = localStorage.getItem(KEY);
    if (known === "opfs" || known === "idb") return known;
  } catch {}
  let timer: number | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = window.setTimeout(
      () =>
        reject(
          new Error("The browser could not locate your notes in time. Please reopen OpenMindestro."),
        ),
      2500,
    );
  });
  try {
    const [files, snapshot] = await Promise.race([Promise.all([hasFiles(), hasSnapshot()]), deadline]);
    if (files && snapshot)
      throw new Error("Two local stores were found. Check the storage preference before continuing.");
    return files ? "opfs" : snapshot ? "idb" : null;
  } finally {
    window.clearTimeout(timer);
  }
}
