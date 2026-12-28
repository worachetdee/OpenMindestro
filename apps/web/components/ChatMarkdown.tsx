"use client";
import { Fragment, useRef, useState, type ReactNode } from "react";
import { findByTitle, type CorpusNote } from "@/lib/corpus";
import { snippet } from "@/lib/text";
import { useT } from "@/lib/i18n";
import { MIND } from "@/locales/mind";
import { WorkIcon } from "@/components/WorkIcon";
const PEEK_W = 240;
const PEEK_DELAY = 250;
interface Peek {
  x: number;
  y: number;
  up: boolean;
  note: CorpusNote | null;
}
function WikiChip({ title, onWiki }: { title: string; onWiki: (title: string) => void }) {
  const tm = useT(MIND);
  const [peek, setPeek] = useState<Peek | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hovered = useRef(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const enter = () => {
    hovered.current = true;
    timer.current = setTimeout(() => {
      void (async () => {
        const note = await findByTitle(title);
        const rect = btnRef.current?.getBoundingClientRect();
        if (!hovered.current || !rect) return;
        const x = Math.min(Math.max(rect.left, 8), window.innerWidth - PEEK_W - 8);
        const up = rect.top > 220;
        setPeek({ x, y: up ? rect.top - 6 : rect.bottom + 6, up, note });
      })();
    }, PEEK_DELAY);
  };
  const leave = () => {
    hovered.current = false;
    if (timer.current) clearTimeout(timer.current);
    setPeek(null);
  };
  const note = peek?.note ?? null;
  const body = note ? snippet(note.content_md) : null;
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        data-chat-wikilink={title}
        onClick={() => {
          leave();
          onWiki(title);
        }}
        onMouseEnter={enter}
        onMouseLeave={leave}
        className="cursor-pointer rounded-none border-b border-line-strong bg-spot px-px align-baseline hover:bg-line"
      >
        {title}
      </button>
      {peek && (
        <span
          data-wiki-peek
          className="motion-pop pointer-events-none fixed z-panel block w-60 overflow-hidden rounded-corner border border-line-strong bg-surface px-3 py-2 text-left text-xs"
          style={{
            left: peek.x,
            top: peek.y,
            transform: peek.up ? "translateY(-100%)" : undefined,
          }}
        >
          <span className="block text-sm text-ink">
            {note?.kind === "task" && (
              <WorkIcon
                goal={note.is_goal === 1}
                noteId={note.id}
                status={note.task_status}
                className="mr-1 align-[-1px]"
              />
            )}
            {title}
          </span>
          <span className="mt-0.5 block text-3xs text-ink-2">
            {note
              ? note.kind === "task"
                ? tm("taskStatus", {
                    status: note.task_status === "done" ? tm("statusDone") : tm("statusOpen"),
                  })
                : tm("note")
              : tm("phantom")}
          </span>
          {body && (
            <span className="mt-1.5 block border-t border-line pt-1.5 text-2xs leading-snug text-ink-2">
              {body}
            </span>
          )}
        </span>
      )}
    </>
  );
}
function inline(text: string, onWiki: (title: string) => void, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\[\[([^\[\]\n]+)\]\]|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`/g;
  let last = 0;
  let k = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = `${keyBase}-${k++}`;
    if (m[1] !== undefined) {
      out.push(<WikiChip key={key} title={m[1]} onWiki={onWiki} />);
    } else if (m[2] !== undefined) {
      out.push(<strong key={key}>{inline(m[2], onWiki, key)}</strong>);
    } else if (m[3] !== undefined) {
      out.push(<em key={key}>{inline(m[3], onWiki, key)}</em>);
    } else if (m[4] !== undefined) {
      out.push(
        <code key={key} className="rounded-corner-sm bg-spot px-1 font-mono text-[0.9em]">
          {m[4]}
        </code>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
export function ChatMarkdown({ text, onWiki }: { text: string; onWiki: (title: string) => void }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="flex min-w-0 flex-col gap-2 break-words">
      {blocks.map((block, bi) => {
        const lines = block.split("\n").filter((l) => l.trim().length > 0);
        if (lines.length === 0) return null;
        if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
          return (
            <ul key={bi} className="flex list-disc flex-col gap-1 pl-5">
              {lines.map((l, li) => (
                <li key={li}>{inline(l.replace(/^\s*[-•]\s+/, ""), onWiki, `${bi}-${li}`)}</li>
              ))}
            </ul>
          );
        }
        const heading = lines.length === 1 && lines[0]!.match(/^#{1,3}\s+(.*)$/);
        if (heading) {
          return (
            <p key={bi} className="font-medium text-ink">
              {inline(heading[1] ?? "", onWiki, `${bi}h`)}
            </p>
          );
        }
        return (
          <p key={bi}>
            {lines.map((l, li) => (
              <Fragment key={li}>
                {li > 0 && <br />}
                {inline(l, onWiki, `${bi}-${li}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
