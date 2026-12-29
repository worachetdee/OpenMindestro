"use client";
import { macVersion } from "@/lib/runtime";
import { viewSettings } from "@/lib/view-settings";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { useModalTransition } from "@/lib/useModalTransition";
import { useDialog } from "@/lib/useDialog";
import { tr, useLang, useT } from "@/lib/i18n";
import { useRouter } from "@/lib/router";
import { useReminderSetting } from "@/lib/reminders";
import { EV } from "@/lib/events";
import { LAYER } from "@/lib/layers";
import { useWorkspaceIsolation } from "@/lib/workspace-visibility";
import { useOfflineStatus } from "@/lib/offline/status";
import { setting, SETTINGS_PAGES, shortcuts, type Topic } from "@/lib/settings-registry";
import { APP_IDS, setActiveApp, useActiveApps } from "@/lib/apps";
import { HIGHLIGHT } from "@/lib/ui";
import creator from "@/creator.json";
import { SETTINGS } from "@/locales/settings";
import { LOCAL } from "@/locales/local";
import { NAV } from "@/locales/chrome";
import { APPS } from "@/locales/apps";
import {
  LanguageSection,
  DateTimeSection,
  LandingSection,
  SidebarStyleSection,
} from "./GeneralSettings";
import { ThemeSection, BackgroundSection } from "./AppearanceSettings";
import { TrashSection } from "./TrashSettings";
import { ApiProviderSettings } from "./ApiProviderSettings";
import { ModelSettings } from "./ModelSettings";
import { DataSettings } from "./DataSettings";
import { SettingsGroup as Group } from "./SettingsGroup";
import { Button } from "../ui/Button";
import { buttonClass } from "../ui/buttonStyles";
import { Switch } from "../ui/Switch";
import { PixelIcon } from "../PixelIcon";
import { AVATAR_FORMS, AVATAR_KEY, AvatarNode, readAvatarForm } from "../AvatarNode";
import { readName, nameKey } from "../LocalProfile";

function Personal() {
  const l = useT(LOCAL);
  const [name, update] = useState(readName);
  const [avatar, pick] = useState(readAvatarForm);
  const [error, setError] = useState("");
  function store(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
      window.dispatchEvent(new Event(EV.avatar));
      setError("");
    } catch {
      setError(l("profileError"));
    }
  }
  return (
    <>
      <Group title={l("yourName")}>
        <input
          className="om-input"
          data-profile-name
          aria-label={l("yourName")}
          maxLength={80}
          placeholder={l("you")}
          autoComplete="off"
          value={name}
          onChange={(e) => {
            update(e.target.value);
            store(nameKey, e.target.value);
          }}
        />
        <p className="text-xs text-ink-2">{l("personal")}</p>
      </Group>
      <Group title={l("avatar")}>
        <div className="flex flex-wrap gap-2">
          {AVATAR_FORMS.map((_, i) => (
            <button
              key={i}
              type="button"
              data-avatar-pick={i}
              aria-label={l("avatar") + " " + (i + 1)}
              aria-pressed={avatar === i}
              className={`grid size-12 place-items-center rounded-corner border hover:bg-spot ${avatar === i ? "border-ink bg-spot" : "border-line"}`}
              onClick={() => {
                pick(i);
                store(AVATAR_KEY, String(i));
              }}
            >
              <AvatarNode form={i} size={30} />
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
      </Group>
    </>
  );
}
function Apps() {
  const [reminders, toggle] = useReminderSetting(),
    l = useT(LOCAL);
  const visible = useActiveApps();
  const a = useT(APPS),
    nav = useT(NAV);
  return (
    <Group title={l("visible")}>
      <p className="text-xs text-ink-2">{l("hideTip")}</p>
      {APP_IDS.map((id) => {
        const label = id === "chat" ? nav("chat") : a(id);
        return (
          <label
            key={id}
            className="flex min-h-11 cursor-pointer items-center justify-between gap-2 border-b border-line py-2"
          >
            {label}
            <Switch
              data-app-pick={id}
              aria-label={label}
              checked={visible.includes(id)}
              onClick={() => setActiveApp(id, !visible.includes(id))}
            />
          </label>
        );
      })}
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 border-b border-line py-2">
        {l("reminders")}
        <Switch data-reminders aria-label={l("reminders")} checked={reminders} onClick={toggle} />
      </label>
      <p className="text-xs text-ink-2">{l("reminderDetail")}</p>
    </Group>
  );
}
function Commands() {
  const l = useT(LOCAL);
  const [on, set] = useState(() => viewSettings.getItem("om-shortcuts") !== "off");
  return (
    <Group title={l("keys")}>
      <label className="flex items-center justify-between gap-4">
        {l("turnOn")}
        <Switch
          data-shortcuts
          aria-label={l("turnOn")}
          checked={on}
          onClick={() => {
            viewSettings.setItem("om-shortcuts", on ? "off" : "on");
            set(!on);
          }}
        />
      </label>
      <p className="text-xs text-ink-2">{l("keysTip")}</p>
      <dl className="divide-y divide-line">
        {shortcuts.map(([key, label]) => (
          <div className="flex min-h-10 items-center justify-between gap-3" key={key}>
            <dt>{l(label)}</dt>
            <dd>
              <kbd className="rounded-corner-sm bg-spot px-2 py-1 text-xs">⌘ / Ctrl + {key}</kbd>
            </dd>
          </div>
        ))}
      </dl>
    </Group>
  );
}
function About() {
  const t = useT(LOCAL);
  const lang = useLang();
  const { version, waiting } = useOfflineStatus();
  return (
    <>
      <Group title="OpenMindestro">
        <div data-creator className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p>{tr(creator.byline, lang)}</p>
          <div className="flex flex-wrap items-center gap-1">
            {creator.profiles.map(({ name, href }) => (
              <a
                key={name}
                className={buttonClass({ size: "small", variant: "quiet" })}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="no-referrer"
              >
                {name}
                <PixelIcon name="externalLink" size={12} />
              </a>
            ))}
          </div>
        </div>
        <p>{t("where")}</p>
        <p className="text-xs text-ink-2">
          {t("profileAddress", { address: window.location.origin })}
        </p>
        <p data-build-id className="text-xs text-ink-2">
          {macVersion
            ? `OpenMindestro ${macVersion} · macOS`
            : version
              ? t("offlineReady", { version })
              : t("offlineLoading")}
        </p>
        {waiting && <p role="status">{t("offlineWaiting")}</p>}
        <div>
          <Button
            variant="secondary"
            data-tour-start
            onClick={() => window.dispatchEvent(new Event(EV.tour))}
          >
            {t("tour")}
          </Button>
        </div>
      </Group>
      <Group title={t("connectIdeas")}>
        <p>{t("connectHelp")}</p>
        <p>{t("chatHelp")}</p>
      </Group>
      <Group title={t("copyTitle")}>
        <p>{t("copyHelp")}</p>
      </Group>
    </>
  );
}
export function SettingsModal({ initial, close }: { initial: string; close: () => void }) {
  const key = initial === "import" || initial === "backup" || initial === "restore" ? "data" : initial;
  const [topic, pick] = useState<Topic>(setting(key)?.id ?? "general");
  const [search, find] = useState("");
  const desktop = useIsDesktop();
  const [list, toggle] = useState(!key);
  useEffect(() => {
    if (key) {
      pick(setting(key)?.id ?? "general");
      toggle(false);
    } else toggle(true);
  }, [key]);
  const lang = useLang(),
    t = useT(SETTINGS),
    l = useT(LOCAL);
  const router = useRouter();
  const { active, requestClose } = useModalTransition(close);
  const dialog = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useWorkspaceIsolation(true, !desktop);
  useDialog(dialog, () => (!desktop && !list ? back() : requestClose()), { level: LAYER.panel });
  function back() {
    toggle(true);
    router.replace("/settings");
    requestAnimationFrame(() =>
      dialog.current?.querySelector<HTMLButtonElement>(`[data-settings-tab="${topic}"]`)?.focus(),
    );
  }
  const choose = (next: Topic) => {
    toggle(false);
    pick(next);
    router.replace("/settings/" + next);
  };
  useLayoutEffect(() => {
    if (content.current) content.current.scrollTop = 0;
    if (!list && !desktop) heading.current?.focus();
  }, [topic, desktop, list]);
  const shown = SETTINGS_PAGES.filter((page) =>
    [tr(page.label, lang), page.label.en, page.terms]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const headingText = tr(setting(topic)!.label, lang);
  return createPortal(
    <div
      data-settings-overlay
      className="fixed inset-0 z-panel flex md:items-center md:justify-center md:p-6"
    >
      <div
        onMouseDown={requestClose}
        className={`absolute inset-0 scrim transition-opacity duration-200 motion-reduce:transition-none ${active ? "opacity-100" : "opacity-0"}`}
      />
      <div
        ref={dialog}
        data-settings-dialog
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t("title")}
        className={`relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-surface outline-none transition duration-200 ease-out motion-reduce:transition-none md:h-[85dvh] md:max-h-[48rem] md:max-w-4xl md:rounded-corner md:border md:border-line-strong ${active ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
        style={{
          paddingTop: "env(safe-area-inset-top)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            {!desktop && !list && (
              <Button
                size="small"
                variant="quiet"
                icon="chevronLeft"
                iconOnly
                aria-label={t("back")}
                data-settings-back
                onClick={back}
              />
            )}
            <span className="font-display text-sm font-medium leading-5">{t("title")}</span>
          </div>
          <Button
            size="small"
            variant="quiet"
            icon="close"
            iconOnly
            aria-label={t("close")}
            data-settings-close
            onClick={requestClose}
          />
        </header>
        <div className="min-h-0 flex-1 overflow-clip">
          <div
            data-settings-track
            className={`flex h-full w-[200%] transition-transform duration-200 ease-out motion-reduce:transition-none md:w-full md:!translate-x-0 ${list ? "translate-x-0" : "-translate-x-1/2"}`}
          >
            <nav
              data-settings-navigation
              inert={!desktop && !list}
              className="flex h-full min-h-0 w-1/2 shrink-0 flex-col gap-4 overflow-y-auto overscroll-contain p-3 md:w-56 md:border-r md:border-line"
            >
              <label className="flex min-h-10 shrink-0 items-center gap-2 rounded-corner-sm border border-line-strong bg-bg pl-2.5 pr-1 text-ink-2 focus-within:border-ink md:min-h-8">
                <PixelIcon name="search" size={14} />
                <input
                  data-settings-search
                  type="search"
                  value={search}
                  onChange={(e) => find(e.target.value)}
                  aria-label={l("findSettings")}
                  placeholder={l("findSettings")}
                  className="min-w-0 flex-1 bg-transparent py-1 text-base text-ink outline-none placeholder:text-ink-2 md:text-xs"
                />
              </label>
              <div className={`${HIGHLIGHT.group} flex min-h-fit flex-1 flex-col gap-0.5`}>
                {!search && (
                  <span className="mb-1 px-2.5 text-2xs font-medium text-ink-2">{l("workspace")}</span>
                )}
                {shown.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-settings-tab={item.id}
                    aria-current={topic === item.id ? "page" : undefined}
                    className={`${HIGHLIGHT.row(desktop && topic === item.id)} flex min-h-11 w-full shrink-0 items-center gap-2.5 rounded-corner-sm px-2.5 py-2 text-left text-sm md:min-h-9 md:text-xs ${item.id === "help" && !search ? "mt-auto border-t border-line" : ""}`}
                    onClick={() => choose(item.id)}
                  >
                    <PixelIcon name={item.icon} size={15} />
                    <span className="min-w-0 flex-1">{tr(item.label, lang)}</span>
                    {!desktop && <PixelIcon name="chevronRight" size={14} />}
                  </button>
                ))}
                {!shown.length && (
                  <p role="status" className="p-3 text-xs text-ink-2">
                    {l("nothingMatches")}
                  </p>
                )}
              </div>
            </nav>
            <div
              ref={content}
              data-settings-content
              inert={!desktop && list}
              className="h-full min-h-0 w-1/2 min-w-0 shrink-0 overflow-y-auto overscroll-contain md:w-auto md:flex-1"
            >
              <div className="flex min-w-0 flex-col gap-6 p-4 pb-20 md:p-6">
                <h1
                  ref={heading}
                  tabIndex={-1}
                  data-settings-heading
                  className="border-b border-line pb-4 font-display text-xl font-semibold leading-7 outline-none"
                >
                  {headingText}
                </h1>
                <div data-settings-pane={topic} key={topic} className="flex min-w-0 flex-col gap-8">
                  {topic === "general" ? (
                    <>
                      <Group title={t("language")}>
                        <LanguageSection />
                      </Group>
                      <Group title={t("dateTime")}>
                        <DateTimeSection />
                      </Group>
                      <Group title={t("landingPage")}>
                        <LandingSection />
                      </Group>
                      <Group title={t("sidebar")}>
                        <SidebarStyleSection />
                      </Group>
                    </>
                  ) : topic === "profile" ? (
                    <Personal />
                  ) : topic === "models" ? (
                    <ModelSettings />
                  ) : topic === "providers" ? (
                    <ApiProviderSettings />
                  ) : topic === "apps" ? (
                    <Apps />
                  ) : topic === "shortcuts" ? (
                    <Commands />
                  ) : topic === "appearance" ? (
                    <>
                      <ThemeSection />
                      <Group title={t("background")}>
                        <BackgroundSection />
                      </Group>
                    </>
                  ) : topic === "data" ? (
                    <DataSettings initial={initial} />
                  ) : topic === "trash" ? (
                    <TrashSection />
                  ) : (
                    <About />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
