"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { useRouter } from "@/lib/router";
import { useActiveApps } from "@/lib/apps";
import { useTwoStep } from "@/lib/useTwoStep";
import {
  PROVIDERS,
  providerIds,
  useProviders,
  selectProvider,
  enableProvider,
  removeProvider,
  listModels,
  testKey,
  ProviderError,
  type Provider,
} from "@/lib/providers";
import { AI } from "@/locales/inference";
import { KEYS } from "@/locales/providers";
import { Button } from "../ui/Button";
import { FORM_CONTROL, SelectControl } from "../ui/FormField";
import { SettingsGroup as Group } from "./SettingsGroup";

export function ApiProviderSettings() {
  const k = useT(KEYS);
  const ai = useT(AI);
  const router = useRouter();
  const { active, saved } = useProviders();
  const [provider, pick] = useState<Provider>(
    active?.provider ?? providerIds.find((id) => saved[id]) ?? "openai",
  );
  return (
    <Group title={k("provider")}>
      <div
        role="group"
        aria-label={k("provider")}
        className="grid grid-cols-2 items-center gap-1 min-[380px]:flex min-[380px]:flex-wrap"
      >
        {providerIds.map((id) => (
          <Button
            key={id}
            data-api-provider={id}
            variant="choice"
            size="small"
            icon={active?.provider === id ? "check" : saved[id] ? "lock" : undefined}
            selected={provider === id}
            onClick={() => pick(id)}
          >
            {PROVIDERS[id].label}
          </Button>
        ))}
      </div>
      <ProviderForm key={provider} provider={provider} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <span
          data-api-current={active?.provider ?? "local"}
          aria-live="polite"
          className="min-w-0 flex-1 text-xs text-ink-2 [overflow-wrap:anywhere]"
        >
          {active
            ? k("using", { provider: PROVIDERS[active.provider].label, model: active.model })
            : k("local")}
        </span>
        <Button
          variant="quiet"
          size="small"
          data-api-local
          onClick={() => router.replace("/settings/models")}
        >
          {ai("title")}
        </Button>
      </div>
    </Group>
  );
}

function ProviderForm({ provider }: { provider: Provider }) {
  const k = useT(KEYS);
  const ai = useT(AI);
  const { saved, active } = useProviders();
  const router = useRouter();
  const chat = useActiveApps().includes("chat");
  const current = saved[provider];
  const spec = PROVIDERS[provider];
  const [model, setModel] = useState<string>(current?.model ?? spec.models[0]);
  const [custom, setCustom] = useState(false);
  const [discovered, setDiscovered] = useState<string[]>();
  const models = Array.from(new Set([...(discovered ?? spec.models), ...(model ? [model] : [])]));
  const [editing, setEditing] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"test" | "models">();
  const [message, setMessage] = useState<keyof typeof KEYS>();
  const [error, setError] = useState<ProviderError["code"]>();
  const operation = useRef<AbortController | null>(null);
  useEffect(() => {
    const input = field.current;
    const clear = () => {
      operation.current?.abort();
      if (input) input.value = "";
      setEditing(false);
      setMessage(undefined);
      setError(undefined);
    };
    window.addEventListener("pagehide", clear);
    return () => {
      operation.current?.abort();
      window.removeEventListener("pagehide", clear);
    };
  }, []);
  const erase = useTwoStep(() => {
    removeProvider(provider);
    if (field.current) field.current.value = "";
    setEditing(false);
    setDiscovered(undefined);
    setCustom(false);
    setModel(spec.models[0]);
    setError(undefined);
    setMessage("cleared");
  });
  function reset() {
    erase.disarm();
    setError(undefined);
    setMessage(undefined);
  }
  function report(err: unknown) {
    setError(err instanceof ProviderError ? err.code : "offline");
  }
  function connect() {
    reset();
    try {
      selectProvider({ provider, model: model.trim() }, field.current?.value);
      if (field.current) field.current.value = "";
      setEditing(false);
      setModel(model.trim());
      setCustom(false);
    } catch (err) {
      report(err);
    }
  }
  async function check(action: "test" | "models") {
    if (operation.current) return;
    reset();
    const controller = new AbortController();
    operation.current = controller;
    setBusy(action);
    const draft = field.current?.value ?? "";
    try {
      if (action === "test") {
        await testKey({ provider, model: model.trim() }, draft, controller.signal);
        if (!controller.signal.aborted) setMessage("tested");
      } else {
        const ids = await listModels(provider, draft, controller.signal);
        if (controller.signal.aborted) return;
        setDiscovered(ids);
        setMessage(ids.includes(model.trim()) ? "loaded" : "notListed");
      }
    } catch (err) {
      if (!controller.signal.aborted) report(err);
    } finally {
      operation.current = null;
      setBusy(undefined);
    }
  }
  const canTest = !!(editing || current);
  const selected = active?.provider === provider && active.model === model.trim() && !editing;
  return (
    <>
      <p className="text-xs leading-5 text-ink-2">{k("privacy", { provider: spec.label })}</p>
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <label htmlFor="om-key" className="font-medium">
            {k("key")}
          </label>
          {current && (
            <label className="flex items-center gap-2 text-xs">
              <input
                data-api-enabled
                type="checkbox"
                checked={current.enabled}
                disabled={!!busy}
                onChange={(event) => {
                  reset();
                  enableProvider(provider, event.target.checked);
                }}
              />
              {k("enabled")}
            </label>
          )}
        </div>
        <input
          id="om-key"
          ref={field}
          data-api-key
          className={FORM_CONTROL}
          type="password"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          readOnly={!!busy}
          aria-describedby="om-session"
          placeholder={current ? k("replace") : k("paste", { provider: spec.label })}
          onChange={(event) => {
            reset();
            setEditing(!!event.target.value.trim());
            setDiscovered(undefined);
          }}
        />
        <p id="om-session" className="text-xs leading-5 text-ink-2">
          {k("session")}
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <label htmlFor="om-model" className="font-medium">
            {k("model")}
          </label>
          <Button
            data-api-refresh
            variant="quiet"
            size="small"
            disabled={!canTest || !!busy}
            busy={busy === "models"}
            onClick={() => void check("models")}
          >
            {k("refresh")}
          </Button>
        </div>
        <SelectControl
          id="om-model"
          data-api-model
          title={custom ? k("custom") : model}
          value={custom ? "" : model}
          disabled={!!busy}
          onChange={(event) => {
            reset();
            setCustom(!event.target.value);
            setModel(event.target.value);
          }}
        >
          {models.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value="">{k("custom")}</option>
        </SelectControl>
        {custom && (
          <input
            data-api-custom
            className={FORM_CONTROL}
            aria-label={k("modelId")}
            placeholder={k("modelId")}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            readOnly={!!busy}
            value={model}
            maxLength={200}
            onChange={(event) => {
              reset();
              setModel(event.target.value);
            }}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {selected && chat ? (
          <Button
            data-api-open-chat
            variant="primary"
            icon="chat"
            disabled={!!busy}
            onClick={() => router.replace("/chat")}
          >
            {ai("open")}
          </Button>
        ) : (
          <Button
            data-api-use
            variant={selected ? "secondary" : "primary"}
            icon={selected ? "check" : undefined}
            disabled={!!busy || !canTest || !model.trim() || selected}
            onClick={connect}
          >
            {selected ? ai("active") : k("use")}
          </Button>
        )}
        {busy ? (
          <Button data-api-stop onClick={() => operation.current?.abort()}>
            {ai("stop")}
          </Button>
        ) : (
          <Button data-api-test disabled={!canTest || !model.trim()} onClick={() => void check("test")}>
            {k("test")}
          </Button>
        )}
        {current && (
          <Button
            data-api-clear
            disabled={!!busy}
            variant={erase.armed ? "danger" : "quiet"}
            onClick={erase.fire}
          >
            {erase.armed ? ai("confirm") : k("clear")}
          </Button>
        )}
      </div>
      {error ? (
        <p className="text-xs leading-5 text-flag" role="alert" data-api-error={error}>
          {k(error)}
        </p>
      ) : (
        <p className="text-xs leading-5 text-ink-2" role="status" data-api-status={busy ?? message}>
          {busy
            ? k("waiting")
            : message
              ? k(message, { provider: spec.label, count: discovered?.length ?? 0 })
              : k("testHint")}
        </p>
      )}
    </>
  );
}
