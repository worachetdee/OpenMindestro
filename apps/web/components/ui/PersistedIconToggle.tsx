"use client";
import { PixelIcon } from "@/components/PixelIcon";
import type { PixelIconName } from "@/lib/pixelicons";
import { BTN } from "@/lib/ui";
export function PersistedIconToggle({
  marker,
  present,
  hydrated,
  active,
  onClick,
  label,
  icon,
}: {
  marker: `data-${string}`;
  present: boolean;
  hydrated: boolean;
  active: boolean;
  onClick: () => void;
  label: string;
  icon: PixelIconName;
}) {
  const faceActive = hydrated && active;
  return (
    <button
      type="button"
      {...{ [marker]: present ? "" : undefined }}
      aria-pressed={faceActive}
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`pointer-events-auto inline-flex h-7 min-w-7 items-center justify-center px-1.5 ${BTN.toggleSoft(faceActive)}`}
    >
      <PixelIcon name={icon} size={13} />
    </button>
  );
}
