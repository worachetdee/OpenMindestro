"use client";
import { useSyncExternalStore } from "react";

export const PROVIDERS = {
  openai: { label: "OpenAI", models: ["gpt-4.1-mini", "gpt-4.1", "gpt-5-mini"] },
  anthropic: {
    label: "Claude",
    models: ["claude-haiku-5-5", "claude-sonnet-5-6", "claude-haiku-4-5"],
  },
  grok: { label: "Grok", models: ["grok-4.7", "grok-4.6"] },
  deepseek: { label: "DeepSeek", models: ["deepseek-flash", "deepseek-v4-pro"] },
} as const;
export type Provider = keyof typeof PROVIDERS;
export const providerIds = Object.keys(PROVIDERS) as Provider[];
export type Selection = { provider: Provider; model: string };
type Session = {
  active?: Selection;
  saved: Partial<Record<Provider, { model: string; enabled: boolean }>>;
};

// Match the web session lifetime. Keys never enter the React snapshot,
// workspace, browser storage, backup, model history or chat state.
const keys = new Map<Provider, string>();
const empty: Session = { saved: {} };
let session = empty;
const listeners = new Set<() => void>();
function publish(next: Session) {
  session = next;
  for (const update of listeners) update();
}
function subscribe(update: () => void) {
  listeners.add(update);
  return () => {
    listeners.delete(update);
  };
}
export function useProviders() {
  return useSyncExternalStore(
    subscribe,
    () => session,
    () => empty,
  );
}
export function releaseProvider() {
  if (session.active) publish({ saved: session.saved });
}
export function selectProvider(selection: Selection, draft = "") {
  const { provider, model } = selection;
  const key = credential(provider, draft);
  checkModel(model, key);
  keys.set(provider, key);
  publish({
    active: selection,
    saved: { ...session.saved, [provider]: { enabled: true, model } },
  });
}
export function enableProvider(provider: Provider, enabled: boolean) {
  const current = session.saved[provider];
  if (!current) return;
  publish({
    active: session.active?.provider === provider && !enabled ? undefined : session.active,
    saved: { ...session.saved, [provider]: { ...current, enabled } },
  });
}
export function removeProvider(provider: Provider) {
  keys.delete(provider);
  const saved = { ...session.saved };
  delete saved[provider];
  publish({ saved, active: session.active?.provider === provider ? undefined : session.active });
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    keys.clear();
    publish(empty);
  });
}

// A namespaced reply ID preserves attribution across reload and restore
// without changing the message or backup format. No secret is included.
export function replyProvider(id: string) {
  return providerIds.find((name) => id.startsWith(`api-${name}-`));
}

const errors = [
  "denied",
  "limit",
  "request",
  "offline",
  "timeout",
  "invalidReply",
  "noModels",
  "tooLong",
  "badKey",
  "badModel",
  "changed",
] as const;
type Failure = (typeof errors)[number];
export class ProviderError extends Error {
  constructor(readonly code: Failure) {
    super(code);
  }
}
function credential(provider: Provider, draft = "") {
  const key = draft.trim() || keys.get(provider);
  if (!key || !/^[\x21-\x7e]{1,2048}$/.test(key)) throw new ProviderError("badKey");
  return key;
}
function checkModel(model: string, key: string) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,199}$/.test(model) || model === key)
    throw new ProviderError("badModel");
}

async function request(
  provider: Provider,
  draft: string,
  data:
    | { action: "models" }
    | { action: "test"; model: string }
    | { action: "chat"; model: string; input: string },
  signal: AbortSignal,
) {
  const key = credential(provider, draft);
  if (data.action !== "models") checkModel(data.model, key);
  try {
    const reply = await fetch("/api/ai", {
      method: "POST",
      mode: "same-origin",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      // Keep the page path private. WebKit and Firefox send Origin: null for
      // same-origin POSTs with no-referrer, which the loopback guard rejects.
      referrerPolicy: "strict-origin",
      headers: { "Content-Type": "application/json", "X-OpenMindestro": "ai" },
      body: JSON.stringify({ provider, key, ...data }),
      signal,
    });
    if (!reply.ok) throw new ProviderError("offline");
    const response = await reply.json();
    if (response?.error) {
      const code = errors.find((name) => name === response.error);
      throw new ProviderError(code ?? "invalidReply");
    }
    return response;
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ProviderError) throw error;
    throw new ProviderError("offline");
  }
}

export async function listModels(
  provider: Provider,
  draft: string,
  signal: AbortSignal,
): Promise<string[]> {
  const data = await request(provider, draft, { action: "models" }, signal);
  if (!Array.isArray(data?.models) || !data.models.every((id: unknown) => typeof id === "string"))
    throw new ProviderError("invalidReply");
  return data.models;
}
export async function testKey({ provider, model }: Selection, draft: string, signal: AbortSignal) {
  const result = await request(provider, draft, { action: "test", model }, signal);
  if (result?.ok !== true) throw new ProviderError("invalidReply");
}
export async function providerReply(
  selection: Selection,
  input: string,
  signal: AbortSignal,
): Promise<string> {
  if (selection !== session.active) throw new ProviderError("changed");
  if (input.length > 32000) throw new ProviderError("tooLong");
  const { provider, model } = selection;
  const data = await request(provider, "", { action: "chat", model, input }, signal);
  if (typeof data?.text !== "string" || !data.text.trim()) throw new ProviderError("invalidReply");
  return data.text;
}
