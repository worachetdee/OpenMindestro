import { buttonVariantClass } from "@/components/ui/buttonStyles";
import { HIGHLIGHT } from "@/components/ui/highlightStyles";
export { HIGHLIGHT } from "@/components/ui/highlightStyles";
export const BTN = {
  secondary: buttonVariantClass("secondary", false),
  quiet: buttonVariantClass("quiet", false),
  primary: buttonVariantClass("primary", false),
  toggle: (on: boolean) => buttonVariantClass("toggle", on),
  toggleSoft: (on: boolean) => buttonVariantClass("softToggle", on),
  armed: buttonVariantClass("danger", false),
  pill: (on: boolean) => buttonVariantClass("choice", on),
  actionRow: `${HIGHLIGHT.motion} block min-h-7 w-full rounded-corner-sm px-2 py-1.5 text-left text-xs leading-4 hover:bg-spot focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink`,
  suggest: (on: boolean) => buttonVariantClass("suggest", on),
} as const;
export const MENU = {
  group: `${HIGHLIGHT.group} flex flex-col gap-0.5 p-1`,
  separator: "mx-2 my-1 border-t border-line",
  panelSeparator: "mx-3 border-t border-line",
} as const;
export const TAB_CONTROL = {
  cluster: "flex w-fit max-w-full flex-wrap items-center gap-1.5",
  secondaryRow: "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 pt-1",
  contextLeft: "w-fit max-w-full justify-self-start",
  displayRight: `${HIGHLIGHT.group} flex shrink-0 justify-self-end gap-1.5 text-xs`,
  displayChoiceSize: "small" as const,
  floorYieldLabel: "responsive-floor-yield-label",
  face: "inline-flex h-9 items-center gap-1.5 px-3 text-xs",
  separator: "mx-0.5 h-5 w-px shrink-0 bg-line",
  group: `${HIGHLIGHT.group} flex h-9 min-w-0 items-center overflow-hidden rounded-corner border border-line-strong bg-surface p-[3px]`,
  segment: `${HIGHLIGHT.motion} inline-flex h-7 min-w-7 items-center justify-center gap-1.5 rounded-corner-sm border border-transparent bg-surface px-2 text-xs text-ink-2 hover:bg-spot hover:text-ink`,
  groupSeparator: "mx-1 h-4 shrink-0 border-l border-line",
} as const;
export const TAB_HEADING = {
  group: "flex min-w-0 items-baseline gap-x-3",
  meta: "flex min-w-0 items-baseline gap-2",
} as const;
export const SCROLL = {
  stickyFade: "sticky-scroll-fade",
  viewportFade: "scroll-viewport-fade relative min-h-0 flex-1",
  edgeTop: "scroll-edge-fade scroll-edge-fade-top",
  edgeBottom: "scroll-edge-fade scroll-edge-fade-bottom",
} as const;
export const DRAWER_CONTROL = {
  group:
    "flex h-[30px] items-stretch overflow-hidden rounded-corner-sm border border-line-strong bg-surface [&_button]:h-7 [&_button]:rounded-none [&_button]:border-transparent",
  standalone:
    "pointer-events-auto inline-flex h-[30px] min-w-[30px] items-center justify-center rounded-corner-sm border border-line-strong bg-surface text-ink-2 hover:bg-spot hover:text-ink",
  segment:
    "inline-flex h-7 min-w-7 items-center justify-center rounded-none border border-transparent bg-surface text-ink-2 hover:bg-spot hover:text-ink",
  separator: "shrink-0 self-stretch border-l border-line",
} as const;
export const DRAWER = {
  sheet: ({ desktop, shown, fill = false }: { desktop: boolean; shown: boolean; fill?: boolean }) => {
    const motion =
      "transition-transform duration-sheet ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none";
    if (desktop) {
      return `fixed inset-y-2 right-2 z-panel flex w-full max-w-md flex-col overflow-hidden rounded-corner border border-line-strong bg-surface outline-none ${motion} ${shown ? "translate-x-0" : "translate-x-[calc(100%+0.5rem)]"}`;
    }
    return `fixed inset-x-0 bottom-0 z-panel flex flex-col overflow-hidden border-t border-line-strong bg-surface pb-[env(safe-area-inset-bottom)] outline-none ${motion} ${shown ? "translate-y-0" : "translate-y-full"} ${
      fill ? "top-0 pt-[env(safe-area-inset-top)]" : "max-h-[80vh] rounded-t-corner"
    }`;
  },
  catcher: "motion-fade fixed inset-0 z-scrim",
} as const;
export const BANNER = "rounded-corner bg-spot";
