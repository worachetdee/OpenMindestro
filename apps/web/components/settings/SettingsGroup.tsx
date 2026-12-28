import { useId, type ReactNode } from "react";
export function SettingsGroup({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} data-settings-group className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="font-display text-base font-medium leading-6 text-ink">
          {title}
        </h2>
        {action}
      </div>
      <div className="flex min-w-0 flex-col gap-3 text-sm leading-5">{children}</div>
    </section>
  );
}
