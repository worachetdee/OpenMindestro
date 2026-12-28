"use client";
import { createPortal } from "react-dom";
import { type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { ACTIVATION } from "@/locales/activation";
import { Button } from "@/components/ui/Button";
export type SetupImport = {
  footer: HTMLElement;
  next: () => void;
  busy: boolean;
};
export function ImportActions({
  setup,
  done,
  children,
  className,
}: {
  setup?: SetupImport;
  done: boolean;
  children: ReactNode;
  className: string;
}) {
  const t = useT(ACTIVATION);
  if (!setup) return <div className={className}>{children}</div>;
  return createPortal(
    <div className="flex flex-wrap items-center justify-end gap-2">
      {children}
      {done && (
        <Button
          size="large"
          variant="primary"
          data-onboarding-next
          disabled={setup.busy}
          onClick={setup.next}
        >
          {t("continue")}
        </Button>
      )}
    </div>,
    setup.footer,
  );
}
