import { HIGHLIGHT } from "./highlightStyles";
export const CARD = {
  work: "rounded-corner border border-line-strong bg-surface",
  authored: "rounded-corner border border-line-strong bg-surface",
  interactive: `${HIGHLIGHT.motion} text-left hover:bg-spot focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink`,
  title: "min-w-0 text-sm font-medium leading-5 text-ink",
  detail: "text-xs leading-relaxed text-ink-2",
  inset: "p-3",
  choiceGrid: `${HIGHLIGHT.group} grid auto-rows-fr gap-3 sm:grid-cols-2`,
  choice: `${HIGHLIGHT.motion} min-h-24 min-w-0 rounded-corner border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink disabled:opacity-40`,
  choiceIdle: "border-line bg-transparent hover:bg-spot",
  choiceSelected: `${HIGHLIGHT.selected} border-line-strong bg-spot`,
  choiceDetail: "mt-1 block text-xs leading-5 text-ink-2",
} as const;
export const SETUP = {
  heading:
    "font-display font-bold leading-[1.05] tracking-[-0.025em] text-[clamp(1.875rem,4.4vw,3rem)] text-ink outline-none",
  lead: "mt-4 max-w-3xl text-base leading-relaxed text-ink-2 sm:text-lg",
  plate: "rounded-plate border border-line bg-surface p-4 sm:p-5",
  title: "min-w-0 text-base font-medium leading-6 text-ink",
  detail: "mt-1 block text-sm leading-relaxed text-ink-2",
  note: "text-sm leading-relaxed text-ink-2",
  label: "text-sm font-medium leading-5 text-ink-2",
  choiceGrid: `${HIGHLIGHT.group} grid auto-rows-fr gap-3 sm:grid-cols-2 sm:gap-4`,
  choice: `${HIGHLIGHT.motion} min-h-28 min-w-0 rounded-plate border p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink disabled:opacity-40 sm:p-5`,
  choiceIdle: "border-line bg-surface hover:bg-spot",
  choiceSelected: `${HIGHLIGHT.selected} border-ink bg-spot`,
} as const;
