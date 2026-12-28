"use client";
import { useRouter } from "@/lib/router";
import { useActiveApps } from "@/lib/apps";
import { useCompact } from "@/lib/compact";
import { useT } from "@/lib/i18n";
import { useKeyboardUp } from "@/lib/keyboard";
import { NAV } from "@/locales/chrome";
import { DUO } from "@/locales/duo";
import { PixelIcon } from "./PixelIcon";
export function CompactActions() {
  const { active, placeActivity, placeBell } = useCompact();
  const router = useRouter();
  const apps = useActiveApps();
  const t = useT(NAV);
  if (!active) return null;
  return (
    <div data-compact-actions className="flex min-w-0 items-center">
      <div ref={placeActivity} className="min-w-0" />
      <div ref={placeBell} className="shrink-0" />
      {apps.includes("chat") && (
        <button
          type="button"
          data-compact-chat
          onClick={() => router.push("/chat")}
          aria-label={t("chat")}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-corner px-2 text-sm font-medium text-ink active:bg-spot"
        >
          <PixelIcon name="chat" size={17} />
          <span>{t("chat")}</span>
        </button>
      )}
    </div>
  );
}
export function CompactBack({ chat }: { chat: boolean }) {
  const t = useT(NAV),
    d = useT(DUO);
  const router = useRouter();
  const keyboard = useKeyboardUp();
  return (
    <header data-compact-back className="flex shrink-0 items-center justify-between gap-2 px-2">
      <button
        type="button"
        onClick={() => router.push(chat ? "/mind" : "/notes")}
        data-compact-parent
        className="inline-flex min-h-11 items-center gap-1 rounded-corner pr-2 text-sm font-medium active:bg-spot"
      >
        <PixelIcon name="chevronLeft" size={19} />
        {t(chat ? "mind" : "notes")}
      </button>
      {keyboard ? (
        <button
          type="button"
          data-keyboard-done
          className="min-h-11 px-3 text-sm font-semibold"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          }}
        >
          {d("done")}
        </button>
      ) : (
        !chat && <CompactActions />
      )}
    </header>
  );
}
