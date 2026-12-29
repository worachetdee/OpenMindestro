import { ModelError } from "./browser-writing";
import { macVersion } from "./runtime";

type Reason = "appleOS" | "appleDevice" | "appleOff" | "applePreparing" | "appleUnavailable";
export type AppleError = Reason | "appleBusy" | "appleRefused" | "appleLanguage";
export type AppleStatus = { status: "available" | Reason; languages: string[] };
type Request =
  | { action: "status" }
  | { action: "generate"; id: string; prompt: string }
  | { action: "cancel"; id: string };
type Response = AppleStatus | { status: "ok"; body: string } | { status: ModelError["code"] };
type Channel = { postMessage: (request: Request) => Promise<Response> };

// Only the Mac app supplies this channel. There is no HTTP model endpoint.
function channel() {
  if (!macVersion) return undefined;
  const host = window as Window & {
    webkit?: { messageHandlers?: { appleIntelligence?: Channel } };
  };
  return host.webkit?.messageHandlers?.appleIntelligence;
}

export async function appleStatus(): Promise<AppleStatus> {
  try {
    const response = await channel()?.postMessage({ action: "status" });
    if (response && "languages" in response) return response;
  } catch {
    // A missing or restarting native host can't run this model.
  }
  return { status: "appleUnavailable", languages: [] };
}

export async function writeWithApple(prompt: string, signal: AbortSignal): Promise<string> {
  const native = channel();
  if (!native) throw new ModelError("appleUnavailable");
  signal.throwIfAborted();
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const stop = () => {
      reject(new ModelError("stopped"));
      void native.postMessage({ action: "cancel", id }).catch(() => {});
    };
    signal.addEventListener("abort", stop, { once: true });
    native
      .postMessage({ action: "generate", id, prompt })
      .then(
        (response) => {
          if (response.status === "ok") resolve(response.body);
          else reject(new ModelError(response.status === "available" ? "failed" : response.status));
        },
        () => reject(new ModelError("appleUnavailable")),
      )
      .finally(() => signal.removeEventListener("abort", stop));
  });
}
