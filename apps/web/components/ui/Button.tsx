"use client";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Musing } from "@/components/Musing";
import { PixelIcon } from "@/components/PixelIcon";
import type { PixelIconName } from "@/lib/pixelicons";
import {
  BUTTON_SIZE,
  buttonClass,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/buttonStyles";
export { BUTTON_SIZE } from "@/components/ui/buttonStyles";
export type { ButtonSize, ButtonVariant } from "@/components/ui/buttonStyles";
type ButtonBaseProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed"> & {
  selected?: boolean;
  busy?: boolean;
  icon?: PixelIconName;
  trailingIcon?: PixelIconName;
  iconOnly?: boolean;
  children?: ReactNode;
};
export type ButtonProps = ButtonBaseProps &
  (
    | {
        size: "compact";
        variant?: "quiet";
      }
    | {
        size?: Exclude<ButtonSize, "compact">;
        variant?: ButtonVariant;
      }
  );
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant: requestedVariant,
    size = "regular",
    selected = false,
    busy = false,
    icon,
    trailingIcon,
    iconOnly = false,
    disabled,
    className = "",
    children,
    ...props
  },
  ref,
) {
  const dimensions = BUTTON_SIZE[size];
  const variant = requestedVariant ?? (size === "compact" ? "quiet" : "secondary");
  const stateful = variant === "toggle" || variant === "softToggle" || variant === "choice";
  return (
    <button
      {...props}
      type={props.type ?? "button"}
      ref={ref}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      aria-pressed={stateful ? selected : undefined}
      data-button-size={size}
      data-button-variant={variant}
      data-button-selected={selected ? "true" : "false"}
      data-button-icon-only={iconOnly ? "true" : undefined}
      data-button-busy={busy ? "true" : undefined}
      className={`${buttonClass({
        size,
        variant,
        selected,
        iconOnly,
      })} disabled:cursor-default disabled:opacity-40 data-[button-busy=true]:opacity-100 ${className}`}
    >
      <span className="relative inline-flex min-w-0 items-center justify-center gap-[inherit]">
        <span
          data-button-content
          className={`inline-flex min-w-0 items-center justify-center gap-[inherit] ${busy ? "invisible" : ""}`}
        >
          {icon ? <PixelIcon name={icon} size={dimensions.icon} /> : null}
          {children}
          {trailingIcon ? <PixelIcon name={trailingIcon} size={dimensions.icon} /> : null}
        </span>
        {busy ? (
          <span
            data-button-loader
            aria-hidden
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <Musing size={dimensions.icon + 4} />
          </span>
        ) : null}
      </span>
    </button>
  );
});
