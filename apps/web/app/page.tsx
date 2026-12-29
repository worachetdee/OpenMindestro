"use client";
import { viewSettings } from "@/lib/view-settings";
import { macVersion } from "@/lib/runtime";

import { TemplatePicker } from "@/components/NoteFiles";
import { SearchPalette } from "@/components/SearchPalette";
import Walkthrough from "@/components/Walkthrough";
import { useEffect, useState, useRef } from "react";
import { SettingsModal } from "@/components/settings/SettingsShell";
import { readLandingPref, landingHref } from "@/lib/landingpage";
import { topOverlay } from "@/lib/overlaystack";
import { LOCAL } from "@/locales/local";
import { useT } from "@/lib/i18n";
import Providers from "./providers";
import { useCorpus } from "@/lib/store";
import { useLocation, useRouter } from "@/lib/router";
import { useSurfacePath } from "@/lib/navface";
import { EV } from "@/lib/events";
import { Onboarding } from "@/components/Onboarding";
import { Workspace } from "@/components/Workspace";
import { ImportSummary } from "@/components/ImportSummary";
import { TopBar } from "@/components/TopBar";
import { HeaderNode } from "@/components/HeaderNode";
import { SideDrawer } from "@/components/SideDrawer";
import { MobileNav } from "@/components/MobileNav";
import { NotesView } from "@/components/NotesView";
import { TasksView } from "@/components/TasksView";
import { CalendarView } from "@/components/CalendarView";
import { QuickAdd } from "@/components/QuickAdd";
import { ChatView } from "@/components/ChatView";
import { MindTab } from "@/components/MindTab";

function Shell() {
  const path = useSurfacePath();
  const [tour, setTour] = useState(false);
  const url = useLocation();
  const router = useRouter();
  const { open, notes, startDraft } = useCorpus();
  const restorePath = useRef("/write");
  if (/^\/(?:write|notes|mind|tasks|goals|calendar|chat)(?:\/|\?|$)/.test(url))
    restorePath.current = url;
  const [destination, sub] = url.split(/[?#]/)[0]!.slice(1).split("/");
  const hash = url.split("#")[1];
  const topic =
    sub ?? (hash === "storage" || hash === "vault" ? "data" : hash === "about" ? "help" : (hash ?? ""));
  useEffect(() => {
    if (url.split("?")[0] === "/")
      router.replace(
        landingHref(readLandingPref()) + (url.includes("?") ? "?" + url.split("?")[1] : ""),
      );
    if (destination === "trash") router.replace("/settings/trash");
    const action = new Map([
      ["notifications", EV.bell],
      ["search", EV.search],
      ["templates", EV.templates],
      ["sparks", EV.sparks],
      ["review", EV.review],
    ]).get(destination ?? "");
    if (action) {
      const handle = requestAnimationFrame(() => {
        router.replace(restorePath.current);
        window.dispatchEvent(new CustomEvent(action));
      });
      return () => cancelAnimationFrame(handle);
    }
  }, [router, url, destination]);
  useEffect(() => {
    const command = (key: string, shift: boolean) => {
      if (topOverlay()) return false;
      if (key === "," && !shift) router.push("/settings");
      else if (key === "k" && !shift) window.dispatchEvent(new Event(EV.search));
      else if (key === "n" && !shift) {
        startDraft();
        router.push("/write");
      } else if (key === "g" && shift) window.dispatchEvent(new Event(EV.quickGoal));
      else return false;
      return true;
    };
    // A click in the Mac menu still works with keyboard shortcuts turned off.
    const onMenu = (e: Event) => {
      if (e instanceof CustomEvent) command(e.detail, false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        !(e.ctrlKey || e.metaKey) ||
        viewSettings.getItem("om-shortcuts") === "off"
      )
        return;
      if (command(e.key.toLowerCase(), e.shiftKey)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    if (macVersion) window.addEventListener(EV.macMenu, onMenu);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener(EV.macMenu, onMenu);
    };
  }, [router, startDraft]);
  const linked =
    url.match(/^\/(?:write|notes)\/([\w-]+)/)?.[1] ??
    new URL(url, location.origin).searchParams.get("note");
  const valid = !!linked && notes.some((n) => n.id === linked);
  useEffect(() => {
    if (valid && linked) open(linked);
  }, [valid, linked, open]);
  useEffect(() => {
    const showTour = () => {
      router.replace("/write");
      setTour(true);
    };
    if (new URLSearchParams(url.split("?")[1]).get("tour") === "1") showTour();
    window.addEventListener(EV.tour, showTour);
    const showImport = () => router.push("/settings/import");
    window.addEventListener(EV.quickImport, showImport);
    return () => {
      window.removeEventListener(EV.quickImport, showImport);
      window.removeEventListener(EV.tour, showTour);
    };
  }, [router, url]);
  return (
    <>
      <TopBar />
      <ImportSummary />
      <div
        data-avatar-peek
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top,0px)] z-10 flex justify-center"
      >
        <HeaderNode />
      </div>
      <div className="flex min-h-0 flex-1">
        <SideDrawer />
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          {path === "/notes" ? (
            <NotesView />
          ) : path === "/tasks" || path === "/goals" ? (
            <TasksView />
          ) : path === "/calendar" ? (
            <CalendarView />
          ) : path === "/mind" ? (
            <MindTab />
          ) : path === "/chat" ? null : (
            <Workspace />
          )}
          <ChatView />
        </div>
      </div>
      <SearchPalette />
      <TemplatePicker />
      <MobileNav />
      <QuickAdd />
      {tour && <Walkthrough close={() => setTour(false)} />}
      {destination === "settings" && (
        <SettingsModal initial={topic} close={() => router.replace(restorePath.current)} />
      )}
    </>
  );
}
function Root() {
  const l = useT(LOCAL);
  const { ready, setup, dbError } = useCorpus();
  if (!ready) return dbError ? null : <p className="m-auto text-sm">{l("opening")}</p>;
  return setup ? <Onboarding /> : <Shell />;
}
export default function Page() {
  return (
    <Providers>
      <Root />
    </Providers>
  );
}
