import { HIGHLIGHT } from "./highlightStyles";
export type ButtonSize = "compact" | "small" | "regular" | "large";
export type ButtonVariant =
  | "primary"
  | "secondary"
  | "quiet"
  | "danger"
  | "toggle"
  | "softToggle"
  | "choice"
  | "menuRow"
  | "suggest";
export const BUTTON_SIZE: Record<
  ButtonSize,
  {
    height: 24 | 28 | 32 | 36;
    icon: 10 | 12 | 14;
    labelClass: string;
    iconClass: string;
  }
> = {
  compact: {
    height: 24,
    icon: 10,
    labelClass: "h-6 gap-1 px-2 text-xs leading-4",
    iconClass: "h-6 w-6",
  },
  small: {
    height: 28,
    icon: 12,
    labelClass: "h-7 gap-1.5 px-2 text-xs leading-4",
    iconClass: "h-7 w-7",
  },
  regular: {
    height: 32,
    icon: 14,
    labelClass: "h-8 gap-1.5 px-2.5 text-sm leading-5",
    iconClass: "h-8 w-8",
  },
  large: {
    height: 36,
    icon: 14,
    labelClass: "h-9 gap-1.5 px-3 text-sm leading-5",
    iconClass: "h-9 w-9",
  },
};
export type ButtonClassOptions = {
  size?: ButtonSize;
  variant?: ButtonVariant;
  selected?: boolean;
  iconOnly?: boolean;
};
export function buttonClass({
  size = "regular",
  variant = "secondary",
  selected = false,
  iconOnly = false,
}: ButtonClassOptions = {}): string {
  const dimensions = BUTTON_SIZE[size];
  return `box-border inline-flex shrink-0 items-center justify-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${iconOnly ? dimensions.iconClass : dimensions.labelClass} ${buttonVariantClass(variant, selected)}`;
}
export function buttonVariantClass(variant: ButtonVariant, selected: boolean): string {
  return `${HIGHLIGHT.motion} ${variantAppearance(variant, selected)}`;
}
function variantAppearance(variant: ButtonVariant, selected: boolean): string {
  switch (variant) {
    case "primary":
      return "rounded-corner border border-transparent bg-ink text-bg hover:bg-ink-2";
    case "secondary":
      return "rounded-corner border border-line-strong bg-surface text-ink hover:bg-spot";
    case "quiet":
      return "rounded-corner border border-transparent text-ink-2 hover:bg-spot hover:text-ink";
    case "danger":
      return "rounded-corner border border-flag bg-surface text-flag hover:bg-spot";
    case "toggle":
      return selected
        ? "rounded-corner border border-ink bg-ink text-bg"
        : "rounded-corner border border-line-strong bg-surface text-ink-2 hover:bg-spot hover:text-ink";
    case "softToggle":
    case "choice":
      return selected
        ? `${HIGHLIGHT.selected} rounded-corner border border-transparent bg-spot text-ink`
        : "rounded-corner border border-transparent bg-transparent text-ink-2 hover:bg-spot hover:text-ink";
    case "menuRow":
      return selected
        ? `${HIGHLIGHT.selected} w-full justify-start rounded-corner-sm border border-transparent bg-spot text-left text-ink`
        : "w-full justify-start rounded-corner-sm border border-transparent bg-surface text-left text-ink hover:bg-spot";
    case "suggest":
      return selected
        ? "rounded-full border border-transparent bg-line-strong text-ink"
        : "rounded-full border border-transparent bg-line text-ink hover:bg-line-strong";
  }
}
