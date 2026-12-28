import type { ReactNode } from "react";
import { WorkIcon } from "@/components/WorkIcon";
import { Musing } from "@/components/Musing";
export function NodePanelCard({
  title,
  meta,
  isTask = false,
  isGoal = false,
  noteId,
  status = null,
  summary,
  summarizing = false,
  readingLabel,
  viewTransitionName,
  onTitleClick,
  titleActionLabel,
  children,
}: {
  title: string;
  meta: ReactNode;
  isTask?: boolean;
  isGoal?: boolean;
  noteId?: string | null;
  status?: "open" | "done" | null;
  summary?: ReactNode;
  summarizing?: boolean;
  readingLabel?: ReactNode;
  viewTransitionName?: string;
  onTitleClick?: () => void;
  titleActionLabel?: string;
  children?: ReactNode;
}) {
  return (
    <>
      <div
        aria-hidden
        data-node-panel-morph-shell
        className="absolute inset-0 z-0 overflow-visible rounded-corner border border-line-strong bg-surface"
        style={{ viewTransitionName }}
      >
        <svg data-node-panel-pointer>
          <path data-node-panel-pointer-fill />
          <path data-node-panel-pointer-stroke />
        </svg>
      </div>
      <div
        data-node-panel-card
        data-node-panel-card-shared
        className="relative z-[1] overflow-hidden rounded-corner"
      >
        <div className="px-3 py-2">
          {onTitleClick ? (
            <button
              type="button"
              data-node-panel-title
              onClick={onTitleClick}
              aria-label={titleActionLabel}
              className="block w-full rounded-corner-sm text-left text-sm text-ink hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
            >
              {isTask && (
                <WorkIcon goal={isGoal} noteId={noteId} status={status} className="mr-1 align-[-1px]" />
              )}
              {title}
            </button>
          ) : (
            <p className="text-sm text-ink">
              {isTask && (
                <WorkIcon goal={isGoal} noteId={noteId} status={status} className="mr-1 align-[-1px]" />
              )}
              {title}
            </p>
          )}
          <p className="mt-0.5 truncate text-3xs text-ink-2">{meta}</p>
          {(summarizing || summary) && (
            <div
              data-node-summary
              className="mt-1.5 flex items-center border-t border-line pt-1.5 text-2xs leading-snug text-ink-2"
            >
              {summarizing ? (
                <>
                  <div data-node-summary-loader className="mr-1.5 shrink-0">
                    <Musing size={16} />
                  </div>
                  <span className="min-w-0 opacity-60">{readingLabel}</span>
                </>
              ) : (
                <span className="min-w-0">{summary}</span>
              )}
            </div>
          )}
        </div>
        {children}
      </div>
    </>
  );
}
