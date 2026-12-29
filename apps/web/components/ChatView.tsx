"use client";
import { useState, useRef, useCallback, useEffect } from "react";
import { CHAT } from "@/locales/chat";
import { WORK } from "@/locales/assistant-work";
import { LOCAL } from "@/locales/local";
import { NAV } from "@/locales/chrome";
import { useLang, useT } from "@/lib/i18n";
import { useCorpus } from "@/lib/store";
import { useRouter, usePathname } from "@/lib/router";
import { EV } from "@/lib/events";
import { registerOverlay, unregisterOverlay, topOverlay } from "@/lib/overlaystack";
import { LAYER } from "@/lib/layers";
import { useActiveApps } from "@/lib/apps";
import { useCompact } from "@/lib/compact";
import { useSurfacePath } from "@/lib/navface";
import { AppGate } from "./AppGate";
import {
  activity,
  answerFromWorkspace,
  workspaceRequest,
  conversations,
  deleteChat,
  readChat,
  saveExchange,
  type Change,
  type Message,
  type Conversation,
} from "@/lib/assistant";
import { ModelError } from "@/lib/browser-writing";
import { KEYS } from "@/locales/providers";
import {
  PROVIDERS,
  providerIds,
  providerReply,
  replyProvider,
  useProviders,
  selectProvider,
  releaseProvider,
  ProviderError,
  type Selection,
} from "@/lib/providers";
import { modelReply, useModelMode, writingInput } from "@/lib/local-model";
import { AI } from "@/locales/inference";
import { newId } from "@/lib/id";
import { ChatMarkdown } from "./ChatMarkdown";
import { ChatAura } from "./ChatAura";
import { ChatChange } from "./ChatChange";
import { PixelIcon } from "./PixelIcon";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";

function resume() {
  try {
    return sessionStorage.getItem("om-chat-id");
  } catch {
    return null;
  }
}
function readDraft(id: string) {
  try {
    return sessionStorage.getItem("om-chat-draft:" + id) ?? "";
  } catch {
    return "";
  }
}
// The desktop panel and /chat share the same mounted conversation, including
// its input, in-flight generation and any explicitly attached note.
export function ChatView() {
  const t = useT(NAV);
  const l = useT(LOCAL);
  const router = useRouter();
  const path = useSurfacePath();
  const settings = usePathname().startsWith("/settings");
  const { active: compact } = useCompact();
  const enabled = useActiveApps().includes("chat");
  const page = path === "/chat";
  const [opened, setOpened] = useState(false);
  const [target, setTarget] = useState<{ id: string } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const last = useRef("/write");
  const focused = useRef<HTMLElement | null>(null);
  const close = useCallback(() => {
    setOpened(false);
    setTarget(null);
    const previous = focused.current;
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      (previous?.isConnected ? previous : trigger.current)?.focus({ preventScroll: true });
    });
  }, []);
  useEffect(() => {
    if (page || !enabled) {
      setOpened(false);
      setTarget(null);
    } else {
      last.current = path;
      if (compact && opened) router.push("/chat");
    }
  }, [path, page, enabled, compact, opened, router]);
  useEffect(() => {
    if (!enabled) return;
    const ask = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (!id) return;
      if (!opened && document.activeElement instanceof HTMLElement)
        focused.current = document.activeElement;
      setTarget({ id });
      if (compact) router.push("/chat");
      else setOpened(true);
    };
    window.addEventListener(EV.askNote, ask);
    return () => window.removeEventListener(EV.askNote, ask);
  }, [enabled, compact, opened, router]);
  if (!enabled)
    return page ? (
      <AppGate id="chat" title={t("chat")}>
        {null}
      </AppGate>
    ) : null;
  if (!page && compact && !opened) return null;
  return (
    <div
      data-ai-popover={!page || undefined}
      data-ai-expanded={!page && opened}
      hidden={!page && settings}
      className={
        page
          ? "contents"
          : "fixed z-panel overflow-hidden rounded-corner border border-line-strong bg-surface font-sans text-sm leading-5 transition-[width,height,box-shadow] duration-sheet ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
      }
    >
      {!compact && !opened && !settings && (
        <button
          ref={trigger}
          data-ai-touchpoint
          data-chat-launcher
          type="button"
          aria-haspopup={page ? undefined : "dialog"}
          aria-expanded={page ? undefined : opened}
          aria-label={page ? l("close") : t("chat")}
          title={page ? l("close") : t("chat")}
          className={`group flex h-[50px] w-[50px] items-center justify-center rounded-corner text-ink-2 hover:text-ink focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ink ${page ? "absolute right-2 bottom-2 z-10 border border-line-strong bg-surface" : "absolute -right-px -bottom-px"}`}
          onClick={(e) => {
            if (page) router.push(last.current);
            else {
              focused.current = e.currentTarget;
              setOpened(true);
            }
          }}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-corner group-hover:bg-spot group-focus-visible:bg-spot">
            <PixelIcon name={page ? "close" : "agents"} />
          </span>
        </button>
      )}
      {(page || opened) && (
        <ChatSurface drawer={!page} visible={!settings} close={close} target={target} />
      )}
    </div>
  );
}

function ChatSurface({
  drawer,
  visible,
  close,
  target,
}: {
  drawer: boolean;
  visible: boolean;
  close: () => void;
  target: { id: string } | null;
}) {
  const nav = useT(NAV);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = frame.current;
    if (!panel || !drawer || !visible) return;
    const layer = registerOverlay(panel, LAYER.panel);
    const dismiss = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.key !== "Escape" ||
        topOverlay() !== layer
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    };
    window.addEventListener("keydown", dismiss);
    return () => {
      unregisterOverlay(layer);
      window.removeEventListener("keydown", dismiss);
    };
  }, [drawer, visible, close]);
  const { open, notes, startDraft, create, version, reportReadError } = useCorpus();
  const ai = useT(AI);
  const k = useT(KEYS);
  const t = useT(CHAT),
    w = useT(WORK),
    l = useT(LOCAL),
    lang = useLang();
  const router = useRouter();
  const [id, setId] = useState(() => resume() ?? newId());
  const [messages, setMessages] = useState<Message[]>([]),
    [changes, setChanges] = useState<(Change & { conversation_id: string })[]>([]),
    [threads, setThreads] = useState<Conversation[]>([]);
  const [text, setText] = useState(() => readDraft(id)),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<"history" | "activity" | "tools" | "attach" | "providers" | null>(
      null,
    ),
    [remove, setRemove] = useState("");
  const mode = useModelMode();
  const model = mode !== "workspace";
  const { active: api, saved } = useProviders();
  const provider = api && PROVIDERS[api.provider].label;
  const recipient = provider
    ? k("sendTo", { provider })
    : mode === "apple" ? "Apple Intelligence" : w("localOnly");
  const [review, setReview] = useState<{
    selection: Selection;
    noteId: string;
    title: string;
    body: string;
    question: string;
  }>();
  const [noteId, setNoteId] = useState("");
  const [filter, search] = useState("");
  const context = model ? notes.find((note) => note.id === noteId) : undefined;
  const [partial, setPartial] = useState("");
  const [prompt, setPrompt] = useState("");
  useEffect(() => {
    if (!model) setNoteId("");
    setReview(undefined);
    setError("");
  }, [model, mode, api]);
  const operation = useRef<AbortController | null>(null),
    generation = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null),
    composer = useRef<HTMLDivElement>(null),
    scroll = useRef<HTMLDivElement>(null);
  const appliedTarget = useRef<typeof target>(null);
  useEffect(() => {
    if (model && target && target !== appliedTarget.current) {
      appliedTarget.current = target;
      if (!operation.current) setNoteId(target.id);
    }
    if (target || drawer) {
      const token = requestAnimationFrame(() => {
        if (!document.hidden && !topOverlay()?.modal) input.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(token);
    }
  }, [target, drawer, model]);
  const reload = useCallback(async () => {
    const token = ++generation.current;
    const [msgs, history, current] = await Promise.all([readChat(id), conversations(), activity()]);
    if (token !== generation.current) return;
    setMessages(msgs);
    setChanges(current);
    setThreads(history);
    setReady(true);
  }, [id]);
  useEffect(() => {
    void reload().catch(reportReadError);
    return () => {
      ++generation.current;
    };
  }, [reload, reportReadError, version]);
  useEffect(() => () => operation.current?.abort(), []);
  useEffect(() => {
    try {
      sessionStorage.setItem("om-chat-id", id);
    } catch {}
  }, [id]);
  const draft = (value: string) => {
    setText(value);
    try {
      if (value) sessionStorage.setItem("om-chat-draft:" + id, value);
      else sessionStorage.removeItem("om-chat-draft:" + id);
    } catch {}
  };
  const started = messages.length > 0 || !!prompt;
  useEffect(() => {
    const el = scroll.current;
    if (!el || !started) return;
    el.scrollTop = el.scrollHeight;
    const timer = setTimeout(() => (el.scrollTop = el.scrollHeight), 320);
    return () => clearTimeout(timer);
  }, [messages.length, started, id, drawer, visible]);
  useEffect(() => {
    const el = scroll.current;
    if (el && partial && el.scrollHeight - el.scrollTop - el.clientHeight < 120)
      el.scrollTop = el.scrollHeight;
  }, [partial]);
  useEffect(() => {
    const el = input.current;
    if (el) {
      el.style.height = "auto";
      if (started || text) el.style.height = el.scrollHeight + "px";
    }
  }, [text, started]);
  const visit = (noteId: string) => {
    open(noteId);
    router.push("/write");
  };
  const switchThread = (to: string) => {
    if (to !== id) {
      setReady(false);
      setId(to);
      setText(readDraft(to));
      setMessages([]);
    }
    setError("");
    setPanel(null);
    setRemove("");
    setNoteId("");
  };
  const send = async (question = text, useModel = model, approved?: typeof review) => {
    const q = question.trim();
    if (!q || operation.current) return;
    if (
      approved &&
      (api !== approved.selection ||
        context?.id !== approved.noteId ||
        context.title !== approved.title ||
        context.content_md !== approved.body ||
        approved.question !== q)
    ) {
      setError(k("changed"));
      return;
    }
    if (api && context && useModel && !approved) {
      setReview({
        selection: api,
        noteId: context.id,
        title: context.title,
        body: context.content_md,
        question: q,
      });
      return;
    }
    const op = new AbortController();
    operation.current = op;
    setError("");
    setBusy(true);
    try {
      // The first Enter can arrive before the initial history query returns.
      // Keep that question and use the saved thread to resolve follow-ups.
      const history = ready ? messages : await readChat(id);
      if (op.signal.aborted) return;
      const prev = history
        .filter((m) => m.role === "user")
        .slice(-2)
        .reverse()
        .map((m) => m.body);
      const writing = useModel && mode !== "workspace" && (!!context || !workspaceRequest(q, prev));
      if (writing) setPrompt(q);
      let response;
      if (!writing) {
        response = await answerFromWorkspace(q, prev, lang, notes);
      } else if (mode === "api") {
        if (!api) throw new ProviderError("changed");
        const body = await providerReply(api, writingInput(q, context), op.signal);
        response = { body, sources: context ? [context.id] : [] };
      } else {
        response = await modelReply(mode, q, context, op.signal, setPartial);
      }
      if (op.signal.aborted) return;
      await saveExchange(id, history.length === 0, q, response, writing, api?.provider);
      if (question === text) draft("");
      if (writing) setNoteId("");
      setPrompt("");
      setPartial("");
      await reload();
    } catch (error) {
      if (!op.signal.aborted)
        setError(
          error instanceof ProviderError
            ? k(error.code)
            : error instanceof ModelError
              ? ai(error.code)
              : t("fail"),
        );
    } finally {
      setPrompt("");
      setPartial("");
      operation.current = null;
      setBusy(false);
      if (!op.signal.aborted && matchMedia("(pointer:fine)").matches)
        requestAnimationFrame(() => input.current?.focus());
    }
  };
  const save = async (m: Message) => {
    const question = messages[messages.indexOf(m) - 1];
    try {
      const note = await create(question?.body.slice(0, 90) ?? t("untitled"), m.body);
      visit(note);
    } catch {
      setError(t("fail"));
    }
  };
  const erase = async (chat: string) => {
    try {
      await deleteChat(chat);
      if (id === chat) switchThread(newId());
      else await reload();
      setRemove("");
      try {
        sessionStorage.removeItem("om-chat-draft:" + chat);
      } catch {}
    } catch {
      setError(t("fail"));
      setPanel(null);
    }
  };
  const action = (c: Change) => (
    <ChatChange key={c.message_id} change={c} visit={visit} after={reload} />
  );
  const choose = (value: string) => {
    if (text.trim()) void send(value, false);
    else draft(value);
    setPanel(null);
    setNoteId("");
    setTimeout(() => input.current?.focus(), 20);
  };
  const tools = (
    <>
      {(started || threads.length > 0) && (
        <Button
          disabled={busy}
          data-chat-new
          variant="quiet"
          size="small"
          icon="plus"
          className={drawer ? "" : "mr-auto"}
          iconOnly={drawer}
          title={t("newChat")}
          aria-label={t("newChat")}
          onClick={() => switchThread(newId())}
        >
          {!drawer && t("newChat")}
        </Button>
      )}
      <Button
        data-chat-activity
        variant="quiet"
        size="regular"
        icon="clock"
        iconOnly={drawer}
        aria-label={w("activity")}
        title={w("activity")}
        onClick={() => setPanel("activity")}
      >
        {!drawer && w("activity")}
      </Button>
      <Button
        data-chat-tools
        variant="quiet"
        size="small"
        trailingIcon="chevronDown"
        onClick={() => setPanel("tools")}
      >
        {t("tools")}
      </Button>
    </>
  );
  return (
    <div
      ref={frame}
      role={drawer ? "dialog" : "main"}
      aria-label={nav("chat")}
      data-ai-drawer={drawer || undefined}
      data-ai-shown={drawer ? visible : undefined}
      className={drawer ? "absolute bottom-0 right-0 flex flex-col overflow-hidden" : "contents"}
    >
      {drawer && (
        <header
          data-companion-header
          className="flex shrink-0 items-center gap-1 border-b border-line py-2 pl-4 pr-2"
        >
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold leading-5">{nav("chat")}</h2>
            <div data-ai-context className="truncate text-xs leading-4 text-ink-2">
              {context ? context.title || t("untitled") : recipient}
            </div>
          </div>
          {tools}
          <Button
            data-chat-expand
            icon="expand"
            iconOnly
            variant="quiet"
            aria-label={ai("expand")}
            title={ai("expand")}
            onClick={() => router.push("/chat")}
          />
          <Button
            data-ai-close
            icon="close"
            iconOnly
            variant="quiet"
            aria-label={l("close")}
            title={l("close")}
            onClick={close}
          />
        </header>
      )}
      <div
        className={`${drawer ? "" : "motion-page"} isolate relative flex min-h-0 min-w-0 flex-1 flex-col justify-center`}
        data-chat-view
        data-chat-variant={drawer ? "drawer" : "page"}
        data-chat-busy={busy}
      >
        {!drawer && model && <ChatAura anchor={composer} faded={started} />}
        <div
          ref={scroll}
          data-chat-scroll
          className={`min-h-0 overflow-y-auto transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none ${drawer && !started ? "flex items-center-safe" : ""}`}
          style={{ flexGrow: started || drawer ? 1 : 0 }}
        >
          <div className={`mx-auto w-full max-w-2xl ${drawer ? "px-4" : "px-6"}`}>
            {!started ? (
              <div
                data-chat-greeting
                data-chat-no-engine={model ? undefined : true}
                className="motion-fade mx-auto flex w-full max-w-md flex-col items-start gap-2 py-4 text-left"
              >
                <h1 className="font-display text-xl font-bold leading-snug text-ink">{w("home")}</h1>
                <p className="text-sm leading-5 text-ink-2">
                  {provider ? k("about", { provider }) : model ? ai("about") : ai("welcome")}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void send(w("day"), false)}
                  data-chat-day
                  className="mt-2 flex min-h-[54px] w-full items-center gap-2.5 rounded-corner border border-line bg-surface px-4 py-3 text-left text-sm hover:bg-spot"
                >
                  <PixelIcon name="clock" size={16} />
                  <span className="flex-1">{w("day")}</span>
                  <PixelIcon name="chevronRight" size={14} />
                </button>
                <Button
                  variant="quiet"
                  size="small"
                  onClick={() => {
                    startDraft();
                    router.push("/write");
                  }}
                >
                  {t("draft")}
                </Button>
              </div>
            ) : (
              <section className="flex flex-col gap-5 py-6" aria-live="polite">
                {messages.map((m) => {
                  if (m.role === "user")
                    return (
                      <p
                        key={m.id}
                        data-chat-msg="user"
                        className="max-w-[85%] self-end rounded-corner bg-spot px-3 py-2 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]"
                      >
                        {m.body}
                      </p>
                    );
                  const via = m.role === "model" ? replyProvider(m.id) : undefined;
                  const ids = JSON.parse(m.sources) as string[];
                  const change = changes.find((c) => c.message_id === m.id);
                  return (
                    <div
                      key={m.id}
                      data-chat-msg="assistant"
                      className={`min-w-0 break-words text-sm [overflow-wrap:anywhere] ${drawer ? "leading-5" : "leading-relaxed"}`}
                    >
                      <ChatMarkdown
                        text={m.body}
                        onWiki={(title) => {
                          const note = notes.find((n) => n.title.toLowerCase() === title.toLowerCase());
                          if (note) visit(note.id);
                          else choose(title);
                        }}
                      />
                      <div className="mt-2 flex flex-wrap items-center gap-1">
                        {ids
                          .map((key) => notes.find((n) => n.id === key))
                          .map(
                            (source) =>
                              source && (
                                <Button
                                  key={source.id}
                                  data-chat-source={source.id}
                                  size="small"
                                  variant="quiet"
                                  icon="link"
                                  className="max-w-full"
                                  onClick={() => visit(source.id)}
                                >
                                  <span className="truncate">{source.title || t("untitled")}</span>
                                </Button>
                              ),
                          )}
                      </div>
                      {change && action(change)}
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span className="mr-1 text-xs text-ink-2" data-chat-via={via ?? m.role}>
                          {m.role === "local" ? t("via") : via ? PROVIDERS[via].label : ai("local")}
                        </span>
                        {!change && (
                          <Button
                            variant="quiet"
                            size="small"
                            data-chat-save
                            onClick={() => void save(m)}
                          >
                            {t("save")}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {prompt && (
                  <div data-model-stream className="flex flex-col gap-5" aria-busy="true">
                    <p className="max-w-[88%] self-end rounded-corner bg-spot px-4 py-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {prompt}
                    </p>
                    <p className="text-base whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {partial || ai("thinking")}
                    </p>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
        <div
          data-chat-footer
          className={`mx-auto w-full max-w-[44.625rem] shrink-0 ${drawer ? "px-3 pb-3" : "px-6 pb-2.5 md:pb-5"}`}
        >
          {!drawer && (
            <div
              data-chat-pills
              className={`relative mx-auto mb-2 flex w-full min-w-0 flex-wrap items-center justify-end gap-1 ${started ? "" : "max-w-md"}`}
            >
              {tools}
            </div>
          )}
          <div
            data-chat-composer
            ref={composer}
            className={`mx-auto flex w-full flex-col rounded-corner border border-line-strong bg-surface transition-[max-width,min-height,border-color] duration-300 ease-out focus-within:border-ink motion-reduce:transition-none ${drawer ? "px-2 pb-1 pt-1.5" : "px-1.5 pt-1.5 pb-0.5 md:px-2 md:pt-2 md:pb-1"} ${started ? "max-w-2xl" : "max-w-md"}`}
          >
            {context && (
              <div
                data-chat-attachment
                className="m-1 flex min-w-0 items-center gap-2 rounded-corner bg-spot px-2 text-xs"
              >
                <PixelIcon name="notes" size={13} />
                <span className="flex-1 truncate">{context.title || t("untitled")}</span>
                <Button
                  iconOnly
                  icon="close"
                  size="small"
                  variant="quiet"
                  disabled={busy}
                  aria-label={ai("detach")}
                  onClick={() => setNoteId("")}
                />
              </div>
            )}
            <textarea
              ref={input}
              rows={1}
              value={prompt ? "" : text}
              data-chat-input
              aria-label={w("placeholder")}
              readOnly={busy}
              placeholder={prompt ? ai("thinking") : context ? ai("try") : w("placeholder")}
              enterKeyHint="send"
              onChange={(e) => draft(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  e.keyCode !== 229
                ) {
                  e.preventDefault();
                  void send();
                }
              }}
              className={`max-h-[35vh] w-full resize-none bg-transparent text-ink outline-none placeholder:text-ink-2 ${drawer ? "px-2 pb-2 pt-1.5 text-sm leading-5" : "px-2.5 pt-1.5 text-base md:px-3 md:pt-2.5 md:text-[1.0625rem]"} ${started || drawer ? "" : "min-h-[3.625rem]"}`}
            />
            <div
              data-chat-controls
              className={`@container flex items-center gap-0.5 ${drawer ? "pt-1" : "px-1 pb-1 md:px-1.5 md:pb-1.5"}`}
            >
              {model && notes.length > 0 && (
                <Button
                  variant="quiet"
                  data-chat-attach
                  iconOnly
                  icon="attach"
                  disabled={busy}
                  title={ai("attach")}
                  aria-label={ai("attach")}
                  onClick={() => {
                    search("");
                    setPanel("attach");
                  }}
                />
              )}
              <span
                data-chat-local={api ? undefined : true}
                className="@container min-w-0 flex-1 text-xs text-ink-2"
                title={api ? api.model : recipient}
              >
                {!drawer && (
                  <span className="hidden truncate pl-1 @min-[5.5rem]:block @min-[6.5rem]:pl-2">
                    {api ? api.model : recipient}
                  </span>
                )}
              </span>
              <Button
                data-chat-api={api?.provider ?? "setup"}
                className="@max-[18rem]:px-1"
                aria-haspopup="dialog"
                variant={api ? "secondary" : "quiet"}
                size="small"
                title={api ? recipient + " · " + api.model : k("title")}
                disabled={busy}
                onClick={() =>
                  providerIds.some((id) => saved[id]?.enabled)
                    ? setPanel("providers")
                    : router.push("/settings/providers")
                }
              >
                {provider ?? k("key")}
              </Button>
              <Button
                data-chat-setup-ai
                data-chat-model={mode}
                title={mode === "apple" ? recipient : undefined}
                className="@max-[18rem]:px-1"
                variant={model ? "quiet" : started || text.trim() ? "secondary" : "primary"}
                size="small"
                disabled={busy}
                onClick={() => (api ? releaseProvider() : router.push("/settings/models"))}
              >
                {api ? k("switchLocal") : model ? ai("local") : ai("choose")}
              </Button>
              <Button
                data-chat-send
                variant="primary"
                disabled={!busy && !text.trim()}
                iconOnly
                icon={busy ? "stop" : "send"}
                title={busy ? ai("stop") : api ? recipient : t("send")}
                aria-label={busy ? ai("stop") : api ? recipient : t("send")}
                onClick={() => {
                  if (busy) {
                    operation.current?.abort();
                    setError(ai("stopped"));
                  } else void send();
                }}
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="mt-2 max-h-20 overflow-y-auto text-xs leading-5 text-flag">
              {error}
            </p>
          )}
        </div>
        {review && (
          <Dialog
            title={k("sendTo", { provider: PROVIDERS[review.selection.provider].label })}
            closeLabel={l("close")}
            onClose={() => setReview(undefined)}
          >
            <div className="flex flex-col gap-3 text-sm leading-5">
              <p data-api-confirm-note className="[overflow-wrap:anywhere]">
                {k("confirmNote", {
                  title: review.title || t("untitled"),
                  provider: PROVIDERS[review.selection.provider].label,
                })}
              </p>
              <div className="max-h-[32dvh] overflow-auto whitespace-pre-wrap rounded-corner bg-spot px-3 py-2 text-xs [overflow-wrap:anywhere]">
                {review.body}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button data-api-cancel-note onClick={() => setReview(undefined)}>
                  {k("cancel")}
                </Button>
                <Button
                  data-api-send-note
                  variant="primary"
                  onClick={() => {
                    setReview(undefined);
                    void send(text, true, review);
                  }}
                >
                  {k("sendTo", { provider: PROVIDERS[review.selection.provider].label })}
                </Button>
              </div>
            </div>
          </Dialog>
        )}
        {panel && (
          <Dialog
            title={
              panel === "providers"
                ? k("title")
                : panel === "attach"
                  ? ai("attach")
                  : panel === "activity"
                    ? w("activity")
                    : t(panel)
            }
            closeLabel={l("close")}
            onClose={() => {
              setPanel(null);
              setRemove("");
            }}
          >
            {panel === "providers" ? (
              <div className="flex min-w-0 flex-col gap-2">
                {providerIds.map((id) => {
                  const entry = saved[id];
                  if (!entry?.enabled) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      data-chat-switch={id}
                      className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-corner px-3 text-left text-sm hover:bg-spot"
                      onClick={() => {
                        selectProvider({ provider: id, model: entry.model });
                        setPanel(null);
                      }}
                    >
                      <span>{PROVIDERS[id].label}</span>
                      <span className="min-w-0 flex-1 truncate text-xs text-ink-2">{entry.model}</span>
                      {api?.provider === id && <PixelIcon name="check" size={14} />}
                    </button>
                  );
                })}
                <div className="flex flex-wrap gap-2 border-t border-line pt-2">
                  <Button
                    data-chat-manage-keys
                    icon="lock"
                    onClick={() => {
                      setPanel(null);
                      router.push("/settings/providers");
                    }}
                  >
                    {k("manage")}
                  </Button>
                  <Button
                    variant="quiet"
                    onClick={() => {
                      setPanel(null);
                      router.push("/settings/models");
                    }}
                  >
                    {ai("title")}
                  </Button>
                </div>
              </div>
            ) : panel === "attach" ? (
              <div className="flex flex-col gap-2">
                <input
                  type="search"
                  data-chat-note-filter
                  className="om-input"
                  value={filter}
                  aria-label={ai("search")}
                  placeholder={ai("search")}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="max-h-[45dvh] overflow-y-auto">
                  {notes
                    .filter((n) =>
                      (n.title + " " + n.content_md)
                        .toLowerCase()
                        .includes(filter.toLowerCase().trim()),
                    )
                    .slice(0, 60)
                    .map((n) => (
                      <button
                        type="button"
                        data-chat-note={n.id}
                        key={n.id}
                        className="flex min-h-11 w-full items-center gap-2 rounded-corner px-3 text-left text-sm hover:bg-spot"
                        onClick={() => {
                          setNoteId(n.id);
                          setPanel(null);
                          requestAnimationFrame(() => input.current?.focus());
                        }}
                      >
                        <PixelIcon name="notes" size={14} />
                        <span className="min-w-0 flex-1 truncate">
                          {n.title || n.content_md.slice(0, 70) || t("untitled")}
                        </span>
                      </button>
                    ))}
                  <p className="hidden px-3 py-2 text-sm text-ink-2 only:block">
                    {l("nothingMatches")}
                  </p>
                </div>
              </div>
            ) : panel === "activity" ? (
              changes.length ? (
                changes.map(action)
              ) : (
                <p className="text-sm">{t("noActivity")}</p>
              )
            ) : panel === "tools" ? (
              <div className="flex flex-col items-start gap-2">
                {threads.length > 0 && (
                  <Button
                    data-chat-history
                    icon="history"
                    variant="quiet"
                    disabled={busy}
                    onClick={() => setPanel("history")}
                  >
                    {t("history")}
                  </Button>
                )}
                <Button variant="quiet" icon="clock" disabled={busy} onClick={() => choose(w("day"))}>
                  {w("day")}
                </Button>
                <Button
                  variant="quiet"
                  icon="clock"
                  disabled={busy}
                  onClick={() => choose(t("tomorrow"))}
                >
                  {t("tomorrow")}
                </Button>
                <p className="px-2 text-sm leading-5 text-ink-2">{t("help")}</p>
              </div>
            ) : (
              threads.map((thread) => {
                const pending = changes.some(
                  (c) => c.status === "pending" && c.conversation_id === thread.id,
                );
                return (
                  <div
                    key={thread.id}
                    data-chat-thread={thread.id}
                    data-chat-pending={pending || undefined}
                    className="flex items-center gap-2 border-b border-line py-1"
                  >
                    <button
                      className="flex-1 truncate rounded-corner px-2 py-2 text-left text-sm hover:bg-spot"
                      onClick={() => switchThread(thread.id)}
                    >
                      {thread.title}
                    </button>
                    {pending ? (
                      <Button size="small" variant="quiet" onClick={() => setPanel("activity")}>
                        {w("pending")}
                      </Button>
                    ) : (
                      <Button
                        size="small"
                        variant="quiet"
                        icon="trash"
                        aria-label={t("remove")}
                        iconOnly={remove !== thread.id}
                        onClick={() =>
                          remove === thread.id ? void erase(thread.id) : setRemove(thread.id)
                        }
                      >
                        {remove === thread.id ? t("remove") : null}
                      </Button>
                    )}
                  </div>
                );
              })
            )}
          </Dialog>
        )}
      </div>
    </div>
  );
}
