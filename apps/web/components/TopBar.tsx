"use client";
import { BellMenu } from "./BellMenu";
import { WorkspaceActivity } from "./WorkspaceActivity";
import { useCompact } from "@/lib/compact";
import { useSurfacePath } from "@/lib/navface";
import { CompactBack } from "./CompactActions";
import { PixelIcon } from "@/components/PixelIcon";
import { useT } from "@/lib/i18n";
import { CHROME } from "@/locales/chrome";
import { EV } from "@/lib/events";
export function TopBar() {
  const { active } = useCompact();
  const path = useSurfacePath();
  return (
    <>
      {active && (path === "/write" || path === "/chat" || path === "/") && (
        <CompactBack chat={path === "/chat"} />
      )}
      <TopBarRow compact={active} />
    </>
  );
}
function TopBarRow({ compact }: { compact: boolean }) {
  const t = useT(CHROME);
  const toggleDrawer = () =>
    window.dispatchEvent(
      new CustomEvent(EV.togglePane, {
        detail: "notes",
        cancelable: true,
      }),
    );
  return (
    <header
      data-topbar
      hidden={compact}
      className="relative z-10 flex min-h-10 shrink-0 items-center gap-4 px-4 pb-1 pt-2"
    >
      <button
        type="button"
        data-toggle-notes
        onClick={toggleDrawer}
        aria-label={t("toggleSidebar")}
        title={t("toggleSidebar")}
        className="hidden p-1 text-ink-2 hover:text-ink md:inline-flex"
      >
        <PixelIcon name="panel" />
      </button>
      <span data-window-drag className="flex-1" />
      <WorkspaceActivity />
      <BellMenu />

      <button
        type="button"
        data-search-open
        onClick={() => window.dispatchEvent(new CustomEvent(EV.search))}
        aria-label={t("searchAll")}
        title={t("searchTitle")}
        className="p-1 text-ink-2 hover:text-ink"
      >
        <PixelIcon name="search" />
      </button>
    </header>
  );
}
