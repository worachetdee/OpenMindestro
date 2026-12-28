import type { ImportAnalysis, ImportResult, ImportSource } from "@/lib/vault";
import { ImportCapacityError, IMPORT_LIMITS } from "@/lib/importplan";
export type ImportSession = {
  queue: File[][];
  total: number;
  processed: number;
  batches: number;
  result: ImportResult;
};
type ImportOperations = {
  analyzeImport: (
    files: File[],
    source: ImportSource,
    signal: AbortSignal,
    assets: File[],
  ) => Promise<ImportAnalysis>;
  commitImport: (analysis: ImportAnalysis) => Promise<ImportResult>;
};
const activeSessions = new WeakSet<ImportSession>();
export function createImportSession(notes: File[], ignored = 0, notSelected = 0): ImportSession {
  const queue: File[][] = [];
  for (let offset = 0; offset < notes.length; offset += IMPORT_LIMITS.notes)
    queue.push(notes.slice(offset, offset + IMPORT_LIMITS.notes));
  return {
    queue,
    total: notes.length,
    processed: 0,
    batches: 0,
    result: {
      imported: 0,
      skipped: 0,
      conflicts: 0,
      ids: [],
      warnings: [],
      unreadable: [],
      report: [],
      ignored,
      notSelected,
    },
  };
}
export async function runImportSession(
  session: ImportSession,
  source: ImportSource,
  assets: File[],
  signal: AbortSignal,
  onProgress: (phase: "analyze" | "commit" | "saved") => void,
  operations?: ImportOperations,
) {
  if (activeSessions.has(session)) throw new Error("This import session is already running.");
  activeSessions.add(session);
  try {
    await processQueue(session, source, assets, signal, onProgress, operations);
  } finally {
    activeSessions.delete(session);
  }
}
async function processQueue(
  session: ImportSession,
  source: ImportSource,
  assets: File[],
  signal: AbortSignal,
  onProgress: (phase: "analyze" | "commit" | "saved") => void,
  operations?: ImportOperations,
) {
  signal.throwIfAborted();
  const { analyzeImport, commitImport } = operations ?? (await import("@/lib/vault"));
  while (session.queue.length) {
    signal.throwIfAborted();
    const files = session.queue[0]!;
    try {
      onProgress("analyze");
      const analysis = await analyzeImport(files, source, signal, assets);
      signal.throwIfAborted();
      onProgress("commit");
      const result = await commitImport(analysis);
      session.result = {
        imported: session.result.imported + result.imported,
        skipped: session.result.skipped + result.skipped,
        conflicts: session.result.conflicts + result.conflicts,
        ids: [...session.result.ids, ...result.ids],
        warnings: [...(session.result.warnings ?? []), ...(result.warnings ?? [])],
        unreadable: [...(session.result.unreadable ?? []), ...(result.unreadable ?? [])],
        report: [...(session.result.report ?? []), ...(result.report ?? [])],
        ignored: session.result.ignored,
        notSelected: session.result.notSelected,
      };
      session.processed += files.length;
      session.batches++;
      session.queue.shift();
      onProgress("saved");
    } catch (error) {
      if (signal.aborted) throw error;
      if (error instanceof ImportCapacityError && files.length > 1) {
        const middle = Math.ceil(files.length / 2);
        session.queue.splice(0, 1, files.slice(0, middle), files.slice(middle));
        continue;
      }
      throw error;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}
