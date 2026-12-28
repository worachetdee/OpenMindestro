"use client";
import { Link, LINKS } from "./Link";
import { usePathname } from "@/lib/router";
import { useEffect, useState } from "react";
import { useNavApps } from "@/lib/apps";
import { useCompact } from "@/lib/compact";
import { useDuoPosture } from "@/lib/duo";
import { EV } from "@/lib/events";
import { useT } from "@/lib/i18n";
import { useKeyboardUp } from "@/lib/keyboard";
import { navActive, useSurfacePath } from "@/lib/navface";
import type { PixelIconName } from "@/lib/pixelicons";
import { APPS } from "@/locales/apps";
import { CHROME, NAV } from "@/locales/chrome";
import { DUO } from "@/locales/duo";
import { CorpusPane } from "./CorpusPane";
import { NavRowNewMenu, type NavRowActionAnchor } from "./NavRowNewMenu";
import { PixelIcon } from "./PixelIcon";
import { LocalProfile } from "./LocalProfile";
import { MobileSheet } from "./ui/MobileSheet";
type Panel = "more" | "library" | null;
function More({ panel, show }: { panel: Exclude<Panel, null>; show: (panel: Panel) => void }) {
  const { bellHost } = useCompact();
  const t = useT(CHROME),
    d = useT(DUO),
    a = useT(APPS);
  const apps = useNavApps();
  const close = () => show(null);
  const link = (name: string, href: string, icon: PixelIconName, label: string) => (
    <Link key={name} href={href} data-mobile-link={name} onClick={close}>
      <PixelIcon name={icon} size={18} />
      {label}
    </Link>
  );
  return (
    <MobileSheet
      name={panel}
      title={d(panel)}
      onClose={close}
      onBack={panel === "library" ? () => show("more") : undefined}
    >
      {panel === "library" ? (
        <CorpusPane onNavigate={close} />
      ) : (
        <>
          <div data-mobile-drawer>
            <div data-sidebar-profile>
              <LocalProfile onNavigate={close} />
            </div>
            <div data-mobile-links>
              <button
                type="button"
                data-mobile-search
                onClick={() => {
                  close();
                  window.dispatchEvent(new CustomEvent(EV.search));
                }}
              >
                <PixelIcon name="search" size={18} />
                {t("searchAll")}
              </button>
              <button type="button" data-mobile-library onClick={() => show("library")}>
                <PixelIcon name="panel" size={18} />
                {d("library")}
                <span className="ml-auto">
                  <PixelIcon name="chevronRight" size={14} />
                </span>
              </button>
              {apps
                .filter((app) => app.id !== "tasks")
                .map((app) => link(app.id, app.href, app.icon as PixelIconName, a(app.name)))}
              {!bellHost && link("notifications", "/notifications", "bell", d("notifications"))}
              {link("settings", "/settings", "settings", t("settings"))}
            </div>
          </div>
        </>
      )}
    </MobileSheet>
  );
}
export function MobileNav() {
  const { active, project } = useCompact();
  const duo = useDuoPosture();
  const keyboard = useKeyboardUp();
  const route = usePathname();
  const path = useSurfacePath();
  const apps = useNavApps();
  const t = useT(NAV),
    a = useT(APPS),
    d = useT(DUO);
  const [panel, show] = useState<Panel>(null);
  const [create, setCreate] = useState<{
    rect: NavRowActionAnchor;
    folder: string | null;
  } | null>(null);
  useEffect(() => {
    show(null);
    setCreate(null);
  }, [route, active]);
  useEffect(() => {
    if (!active) return;
    const menu = () => show((current) => (current ? null : "more"));
    const browse = (event: Event) => {
      if ((event as CustomEvent).detail !== "notes") return;
      event.preventDefault();
      show((current) => (current === "library" ? null : "library"));
    };
    window.addEventListener(EV.mobileNav, menu);
    window.addEventListener(EV.togglePane, browse);
    return () => {
      window.removeEventListener(EV.mobileNav, menu);
      window.removeEventListener(EV.togglePane, browse);
    };
  }, [active]);
  if (!active) return null;
  const destinations = [
    ...LINKS.map((link) => ({
      ...link,
      label: t(link.key),
      icon: link.key === "notes" ? ("notes" as const) : ("north-star" as const),
    })),
    ...apps
      .filter((app) => app.id === "tasks")
      .map((app) => ({
        key: app.id,
        href: app.href,
        label: a(app.name),
        icon: app.icon as PixelIconName,
      })),
  ].map((link) => ({
    ...link,
    current: navActive(link, path, { booted: true, draftish: false }).active,
  }));
  return (
    <>
      <nav
        data-compact-navigation={duo ? "rail" : "bar"}
        aria-label={d("destinations")}
        inert={keyboard || !!panel || !!create}
        aria-hidden={keyboard || !!panel || !!create}
      >
        {destinations.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            data-mobile-tab={link.key}
            aria-current={link.current ? "page" : undefined}
          >
            <PixelIcon name={link.icon} size={21} />
            <span>{link.label}</span>
          </Link>
        ))}
        <button
          type="button"
          data-mobile-menu
          aria-haspopup="dialog"
          aria-expanded={!!panel}
          data-current={!destinations.some((link) => link.current) || undefined}
          onClick={() => show("more")}
        >
          <PixelIcon name="more" size={21} />
          <span>{d("more")}</span>
        </button>
        <button
          type="button"
          data-mobile-new
          aria-haspopup="dialog"
          aria-expanded={!!create}
          onClick={(event) =>
            setCreate({ rect: event.currentTarget.getBoundingClientRect(), folder: project.current })
          }
        >
          <PixelIcon name="write" size={21} />
          <span>{t("write")}</span>
        </button>
      </nav>
      {panel && <More panel={panel} show={show} />}
      <NavRowNewMenu
        compact
        folder={create?.folder}
        anchor={create?.rect ?? null}
        onClose={() => setCreate(null)}
      />
    </>
  );
}
