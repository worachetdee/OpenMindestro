"use client";
import { BANNER } from "@/lib/ui";
export function DraftGreeting({
  show,
  leaving,
  greeting,
}: {
  show: boolean;
  leaving: boolean;
  greeting: string;
}) {
  if (!show) return null;
  return (
    <div
      data-draft-greet
      className={`motion-fade pointer-events-none fixed inset-x-0 top-0 z-10 flex flex-col items-center transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${leaving ? "-translate-y-24 opacity-0" : "translate-y-0 opacity-100"}`}
    >
      <div aria-hidden className="h-[40px]" />
      <div data-draft-banner className={`${BANNER} relative max-w-md px-3 py-2 text-sm text-ink-2`}>
        {greeting || " "}

        <span
          aria-hidden
          className="absolute bottom-full left-1/2 h-3 w-3 -translate-x-1/2 translate-y-1/2 rotate-45 bg-spot"
        />
      </div>
    </div>
  );
}
