"use client";
import { useEffect, useRef, useState } from "react";
import { useLang, useT } from "@/lib/i18n";
import { macVersion } from "@/lib/runtime";
import { appleStatus, type AppleStatus } from "@/lib/apple-model";
import { useRouter } from "@/lib/router";
import { useTwoStep } from "@/lib/useTwoStep";
import { useActiveApps } from "@/lib/apps";
import { browserStatus, enableBrowser, ModelError } from "@/lib/browser-writing";
import {
  GGUF,
  forgetFile,
  installModel,
  modelInfo,
  selectMode,
  starterAvailable,
  starterFile,
  useModelMode,
} from "@/lib/local-model";
import { AI } from "@/locales/inference";
import { KEYS } from "@/locales/providers";
import { CHAT } from "@/locales/chat";
import { Button } from "../ui/Button";
import { SettingsGroup as Group } from "./SettingsGroup";

export function ModelSettings() {
  const lang = useLang();
  const k = useT(KEYS);
  const t = useT(AI),
    chat = useT(CHAT);
  const mode = useModelMode();
  const apps = useActiveApps(),
    router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<Awaited<ReturnType<typeof modelInfo>>>();
  const [starter, offer] = useState<boolean>();
  const [support, setSupport] = useState<Awaited<ReturnType<typeof browserStatus>>>();
  const [apple, setApple] = useState<AppleStatus>();
  const [refresh, recheck] = useState(0);
  useEffect(() => {
    if (!macVersion) return;
    let current = true;
    const sync = async () => {
      const state = await appleStatus();
      if (current) setApple(state);
    };
    void sync();
    window.addEventListener("focus", sync);
    return () => {
      current = false;
      window.removeEventListener("focus", sync);
    };
  }, [refresh]);
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState<number>();
  const [error, setError] = useState<ModelError["code"]>();
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    const read = new AbortController();
    const sync = () => {
      void browserStatus().then((next) => {
        if (!read.signal.aborted) setSupport(next);
      });
      void modelInfo()
        .then((info) => {
          if (!read.signal.aborted && !active.current) setFile(info);
        })
        .catch(() => {
          if (!read.signal.aborted && !active.current) setError("storage");
        });
    };
    sync();
    void starterAvailable(read.signal).then((found) => {
      if (!read.signal.aborted) offer(found);
    });
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    return () => {
      read.abort();
      active.current?.abort();
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);
  const run = async (work: (signal: AbortSignal) => Promise<void>) => {
    if (active.current) return;
    const operation = new AbortController();
    active.current = operation;
    setBusy(true);
    setError(undefined);
    try {
      await work(operation.signal);
    } catch (e) {
      if (!operation.signal.aborted) setError(e instanceof ModelError ? e.code : "failed");
    } finally {
      active.current = null;
      setBusy(false);
      setProgress(undefined);
    }
  };
  const load = (selected?: File) =>
    void run(async (signal) => {
      const next = selected ?? (await starterFile(signal));
      await installModel(next, signal);
      setFile({ name: next.name, size: next.size });
    });
  const erase = useTwoStep(
    () =>
      void run(async () => {
        await forgetFile();
        setFile(null);
      }),
  );
  const useBrowser = () =>
    void run(async (signal) => {
      await enableBrowser(signal, setProgress);
      setSupport("available");
      selectMode("browser");
    });
  const use = (choice: "workspace" | "file" | "apple") => {
    erase.disarm();
    setError(undefined);
    selectMode(choice);
  };
  const appleReady = apple?.status === "available";
  const ready =
    (mode === "apple" && appleReady) ||
    (mode === "file" && !!file) ||
    (mode === "browser" && support === "available");
  const missing =
    (mode === "file" && file === null) ||
    (mode === "browser" && !!support && support !== "available");
  const on = (
    <span
      className="flex items-center gap-1 text-xs font-medium text-ink-2"
      data-model-selected={mode}
    >
      {t("active")}
    </span>
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
        <div>
          <h2 className="font-display text-base font-medium leading-6">{k("title")}</h2>
          <p className="mt-1 text-xs text-ink-2">{k("list")}</p>
        </div>
        <Button
          data-model-api-keys
          size="small"
          icon="lock"
          disabled={busy}
          onClick={() => router.replace("/settings/providers")}
        >
          {mode === "api" ? k("manage") : k("use")}
        </Button>
      </div>
      <Group
        title={t("local")}
        action={
          ready &&
          apps.includes("chat") && (
            <Button
              data-model-open-chat
              size="small"
              icon="chat"
              variant="primary"
              disabled={busy}
              onClick={() => router.replace("/chat")}
            >
              {t("open")}
            </Button>
          )
        }
      >
        <p className="text-ink-2">{t("about")}</p>
        {busy && (
          <div
            data-model-progress
            role="status"
            className="flex flex-wrap items-center gap-2 rounded-corner bg-spot px-3 py-2"
          >
            <span className="min-w-0 flex-1">
              {t("loading")} {progress !== undefined ? Math.round(progress * 100) + "%" : ""}
            </span>
            <Button onClick={() => active.current?.abort()} variant="quiet" size="small">
              {t("stop")}
            </Button>
          </div>
        )}
        {(error || (missing && !busy)) && (
          <p className="text-flag" role="alert" data-model-error>
            {t(error ?? "unavailable")}
          </p>
        )}
        {macVersion && (
          <div
            data-apple-status={apple?.status ?? "checking"}
            className="flex flex-wrap items-center gap-3 border-b border-line py-3"
          >
            <div className="min-w-[min(100%,12rem)] flex-1">
              <h3 className="font-medium">Apple Intelligence</h3>
              <p role="status" className="mt-1 text-xs leading-5 text-ink-2">
                {!apple
                  ? t("loading")
                  : t(apple.status === "available" ? "appleReady" : apple.status)}
              </p>
              {appleReady &&
                apple.languages.length > 0 &&
                !apple.languages.includes(lang === "zht" ? "zh" : lang) && (
                  <p className="mt-1 text-xs leading-5 text-ink-2">{t("appleLanguage")}</p>
                )}
            </div>
            {appleReady ? (
              mode === "apple" ? (
                on
              ) : (
                <Button
                  data-use-apple
                  variant="primary"
                  disabled={busy}
                  onClick={() => use("apple")}
                >
                  {t("appleUse")}
                </Button>
              )
            ) : apple && apple.status !== "appleDevice" && apple.status !== "appleOS" ? (
              <Button data-apple-refresh disabled={busy} onClick={() => recheck((i) => i + 1)}>
                {t("appleRefresh")}
              </Button>
            ) : null}
          </div>
        )}
        {starter && file === null && (
          <div className="flex flex-wrap items-center gap-3 border-b border-line py-3">
            <div className="min-w-[min(100%,12rem)] flex-1">
              <h3 className="font-medium">SmolLM2 135M Instruct</h3>
              <p className="mt-1 text-xs leading-5 text-ink-2">{t("starter")}</p>
            </div>
            <Button
              data-use-starter
              variant={appleReady ? "secondary" : "primary"}
              disabled={busy}
              onClick={() => load()}
            >
              {t("start")}
            </Button>
          </div>
        )}
        <div className="flex flex-col items-start gap-2 border-b border-line py-2">
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <h3 className="min-w-0 break-words font-medium [overflow-wrap:anywhere]">
              {file ? (file.name === GGUF ? "SmolLM2 135M Instruct" : file.name) : t("file")}
            </h3>
            {file && mode === "file" && on}
          </div>
          <p className="text-xs leading-5 text-ink-2">
            {file ? Math.max(1, Math.round(file.size / 1000000)) + " MB · " : ""}
            {t(file ? "fileStored" : "fileHelp")}
          </p>
          {starter === false && file === null && (
            <p className="text-xs leading-5 text-ink-2">{t("getFile")}</p>
          )}
          <div className="flex flex-wrap items-center gap-2 py-1">
            <input
              hidden
              ref={input}
              type="file"
              data-model-input
              accept=".gguf"
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                event.target.value = "";
                if (chosen) load(chosen);
              }}
            />
            {file && mode !== "file" && (
              <Button data-use-file disabled={busy} onClick={() => use("file")}>
                {t("run")}
              </Button>
            )}
            <Button
              data-choose-file
              icon="folder"
              variant={file ? "quiet" : "secondary"}
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              {t(file ? "replace" : "select")}
            </Button>
            {file && (
              <Button
                data-forget-model
                variant={erase.armed ? "danger" : "quiet"}
                disabled={busy}
                onClick={erase.fire}
              >
                {t(erase.armed ? "confirm" : "remove")}
              </Button>
            )}
          </div>
        </div>
        {(!macVersion || (support && support !== "unavailable")) && (
          <div className="flex flex-wrap items-center gap-3 border-b border-line py-2 pb-4">
            <div className="min-w-[min(100%,13rem)] flex-1">
              <h3 className="font-medium">{chat("browser")}</h3>
              <p className="mt-1 text-xs leading-5 text-ink-2">
                {!support
                  ? t("loading")
                  : t(
                      support === "available"
                        ? "already"
                        : support === "unavailable"
                          ? "noBrowser"
                          : "downloadDetail",
                    )}
              </p>
            </div>
            {support &&
              support !== "unavailable" &&
              (support === "available" && mode === "browser" ? (
                on
              ) : (
                <Button data-use-browser={support} disabled={busy} onClick={useBrowser}>
                  {t(support === "available" ? "run" : "download")}
                </Button>
              ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 py-2">
          <p className="min-w-[min(100%,12rem)] flex-1 text-xs leading-5 text-ink-2">
            {t("toolsDetail")}
          </p>
          <Button
            data-workspace-only
            selected={mode === "workspace"}
            variant="choice"
            icon={mode === "workspace" ? "check" : undefined}
            disabled={busy}
            onClick={() => use("workspace")}
          >
            {t("tools")}
          </Button>
        </div>
      </Group>
    </>
  );
}
