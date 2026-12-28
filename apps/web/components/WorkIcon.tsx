"use client";
import { PixelIcon } from "@/components/PixelIcon";
import type { TaskStatus } from "@/lib/corpus";
import { useT } from "@/lib/i18n";
import { WORK_STATUS } from "@/locales/work";
import { useTaskColumn } from "@/lib/useTaskBoard";
import type { TaskColumn } from "@/lib/task-board";
export function WorkTypeIcon({
  goal = false,
  size = 12,
  className = "",
}: {
  goal?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      data-work-type={goal ? "goal" : "task"}
      className={`inline-flex shrink-0 items-center justify-center align-[-1px] leading-none text-ink-2 ${className}`}
    >
      <PixelIcon name={goal ? "goal" : "task"} size={size} />
    </span>
  );
}
export function WorkStatusTag({
  status = null,
  noteId,
  stage,
  size = 10,
  className = "",
}: {
  status?: TaskStatus | null;
  noteId?: string | null;
  stage?: TaskColumn;
  size?: number;
  className?: string;
}) {
  const done = status === "done";
  const saved = useTaskColumn(noteId);
  const column = done ? undefined : (stage ?? saved);
  const t = useT(WORK_STATUS);
  const compact = size < 9;
  return (
    <span
      data-work-status={column?.id ?? (done ? "done" : "open")}
      title={column?.title}
      className={`inline-flex min-w-0 items-center justify-center rounded-corner-sm bg-spot align-[-1px] font-medium ${column ? "max-w-32" : "shrink-0"} ${done ? "text-done" : "text-task"} ${
        compact ? "px-0.5 text-[6px] leading-[9px]" : "px-1 text-[9px] leading-4"
      } ${className}`}
    >
      {column ? <span className="truncate">{column.title}</span> : t(done ? "done" : "open")}
    </span>
  );
}
export function WorkIcon({
  goal = false,
  status = null,
  noteId,
  size = 12,
  className = "",
}: {
  goal?: boolean;
  status?: TaskStatus | null;
  noteId?: string | null;
  size?: number;
  className?: string;
}) {
  return (
    <span
      data-work-icon={goal ? "goal" : "task"}
      className={`inline-flex shrink-0 items-center gap-0.5 align-[-1px] leading-none ${className}`}
    >
      <WorkTypeIcon goal={goal} size={size} />
      <WorkStatusTag noteId={noteId} status={status} size={Math.max(8, size - 2)} />
    </span>
  );
}
