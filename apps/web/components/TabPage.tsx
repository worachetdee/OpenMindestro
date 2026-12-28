import type { ReactNode } from "react";
import { TAB_HEADING } from "@/lib/ui";
export function TabPage({
  title,
  meta,
  sub,
  controls,
  bleed = false,
  hideHeader = false,
  headerEndInset = 0,
  children,
}: {
  title: string;
  meta?: ReactNode;
  sub?: ReactNode;
  controls?: ReactNode;
  bleed?: boolean;
  hideHeader?: boolean;
  headerEndInset?: number;
  children: ReactNode;
}) {
  const head = (
    <header
      data-tab-head
      className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 pb-3 pt-5 transition-[padding-right] duration-300 ease-out motion-reduce:transition-none"
      style={{ paddingRight: headerEndInset || undefined }}
    >
      <div data-tab-heading className={TAB_HEADING.group}>
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        {meta ? (
          <div data-tab-meta className={TAB_HEADING.meta}>
            {meta}
          </div>
        ) : null}
      </div>
      {controls}
      {sub ? <p className="w-full text-sm text-ink-2">{sub}</p> : null}
    </header>
  );
  if (bleed) {
    return (
      <main data-tab-page className="motion-page flex min-h-0 flex-1 flex-col">
        <div className="pointer-events-none relative z-[1] mx-auto w-full max-w-4xl px-6">
          {hideHeader ? <h1 className="sr-only">{title}</h1> : head}
        </div>
        {children}
      </main>
    );
  }
  return (
    <main data-tab-page className="motion-page flex min-h-0 flex-1 flex-col">
      <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col px-6">
        {hideHeader ? <h1 className="sr-only">{title}</h1> : head}
        {children}
      </div>
    </main>
  );
}
