import type { AppleError } from "./apple-model";

// Browser-managed models can require a download. Only the explicit
// setup action may initiate it. Ordinary chat checks availability first.
type Status = "available" | "downloadable" | "downloading" | "unavailable";
type Session = {
  prompt: (text: string, options: { signal: AbortSignal }) => Promise<string>;
  promptStreaming?: (text: string, options: { signal: AbortSignal }) => ReadableStream<string>;
  destroy: () => void;
};
interface LanguageModel {
  availability(): Promise<Status>;
  create(options: { signal: AbortSignal; monitor: (m: EventTarget) => void }): Promise<Session>;
}
function languageModel() {
  return (globalThis as typeof globalThis & { LanguageModel?: LanguageModel }).LanguageModel;
}
export async function browserStatus(): Promise<Status> {
  try {
    return (await languageModel()?.availability()) ?? "unavailable";
  } catch {
    return "unavailable";
  }
}

export async function enableBrowser(signal: AbortSignal, progress: (fraction: number) => void) {
  const api = languageModel();
  if (!api) throw Error("Browser model unavailable");
  signal.throwIfAborted();
  const model = await api.create({
    signal,
    monitor: (m) =>
      m.addEventListener("downloadprogress", (event) => {
        if (!signal.aborted) progress((event as ProgressEvent).loaded);
      }),
  });
  model.destroy();
  signal.throwIfAborted();
}

export async function writeHere(
  question: string,
  signal: AbortSignal,
  partial: (text: string) => void,
) {
  const api = languageModel();
  if (!api || (await browserStatus()) !== "available") throw new ModelError("unavailable");
  signal.throwIfAborted();
  const guard = new AbortController();
  const stop = () => guard.abort();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const model = await api.create({
      signal: guard.signal,
      monitor: (m) =>
        m.addEventListener("downloadprogress", (e) => {
          if ((e as ProgressEvent).loaded < 1) stop();
        }),
    });
    try {
      const options = { signal: guard.signal };
      guard.signal.throwIfAborted();
      if (!model.promptStreaming) return await model.prompt(question, options);
      const reader = model.promptStreaming(question, options).getReader();
      let text = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) return text;
        guard.signal.throwIfAborted();
        text += value;
        partial(text);
      }
    } finally {
      model.destroy();
    }
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

export class ModelError extends Error {
  constructor(
    public code: AppleError | "unavailable" | "tooLong" | "invalid" | "stopped" | "storage" | "failed",
  ) {
    super(code);
  }
}
