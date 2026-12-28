import { PIXEL_ICONS, type PixelIconName } from "@/lib/pixelicons";
export function PixelIcon({ name, size = 16 }: { name: PixelIconName; size?: number }) {
  return (
    <svg
      data-pixel-icon={name}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      {PIXEL_ICONS[name].map((d, i) => (
        <path
          key={i}
          d={d}
          transform={name === "tasks" || name === "kanban" ? "translate(0 24) scale(1 -1)" : undefined}
        />
      ))}
    </svg>
  );
}
