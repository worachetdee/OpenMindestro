"use client";
import { Link } from "./Link";
import { AvatarNode, readAvatarForm } from "./AvatarNode";
import { PixelIcon } from "./PixelIcon";
import { EV } from "@/lib/events";
import { useClientEventValue } from "@/lib/useClientEventValue";
import { useT } from "@/lib/i18n";
import { CHROME } from "@/locales/chrome";
export const nameKey = "om-profile-name";
export function readName() {
  try {
    return localStorage.getItem(nameKey) ?? "";
  } catch {
    return "";
  }
}
export function LocalProfile({
  compact = false,
  onNavigate,
}: {
  compact?: boolean;
  onNavigate?: () => void;
}) {
  const form = useClientEventValue(0, readAvatarForm, EV.avatar, true);
  const name = useClientEventValue("", readName, EV.avatar, true);
  const t = useT(CHROME);
  return (
    <div className="px-2 pt-2">
      <Link
        href="/settings"
        data-profile-settings
        title={t("settings")}
        aria-label={t("settings")}
        onClick={onNavigate}
        className="flex min-h-[38px] w-full items-center gap-2 rounded-corner px-1 text-sm hover:bg-spot"
      >
        <span className="-mx-1 grid size-8 shrink-0 place-items-center rounded-corner border border-line-strong">
          <AvatarNode size={18} form={form} live />
        </span>
        {!compact && (
          <>
            <span className="flex-1 truncate font-medium">{name || t("you")}</span>
            <PixelIcon name="settings" />
          </>
        )}
      </Link>
      <div className="mt-1.5 border-t border-line" />
    </div>
  );
}
