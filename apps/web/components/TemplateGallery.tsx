"use client";
const PAGE_W = 400;
const PAGE_H = 566;
const THUMB = 0.5;
import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useDialog } from "@/lib/useDialog";
import { createPortal } from "react-dom";
import { tr, useLang, useT } from "@/lib/i18n";
import { fillTemplate, listUserTemplates, matchCategory, type UserTemplate } from "@/lib/templates";
import { stripColLines } from "@/lib/coltype";
import { BTN } from "@/lib/ui";
import { LOCAL } from "@/locales/local";
import { EDITOR } from "@/locales/editor";
import { CATEGORIES, TEMPLATES } from "@/locales/templates";
import { LAYER } from "@/lib/layers";
interface Row {
  key: string;
  hook: {
    [attr: string]: string;
  };
  name: string;
  body: string;
  user: boolean;
  task?: boolean;
  goal?: boolean;
  family: string;
}
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\[\[[^\]]*\]\]|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        const link = /^\[\[([^\]]*)\]\]$/.exec(part);
        if (link) {
          const label = (link[1] ?? "").trim();
          if (!label)
            return (
              <span
                key={i}
                data-link-hole
                className="inline-block w-10 border-b border-dashed border-line-strong align-baseline"
              />
            );
          return (
            <span key={i} className="text-ink underline decoration-line-strong underline-offset-2">
              {label}
            </span>
          );
        }
        const bold = /^\*\*([^*]+)\*\*$/.exec(part);
        if (bold)
          return (
            <strong key={i} className="font-semibold text-ink">
              {bold[1]}
            </strong>
          );
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}
function renderLine(ln: string, i: number) {
  if (ln.startsWith("## "))
    return (
      <h2 key={i} className="mt-5 font-display text-base font-bold text-ink first:mt-0">
        <Inline text={ln.slice(3)} />
      </h2>
    );
  if (/^- \[ \]/.test(ln))
    return (
      <p key={i} className="mt-1.5 flex items-center gap-2 text-sm text-ink-2">
        <span aria-hidden className="inline-block h-3 w-3 shrink-0 border border-line-strong" />
        <Inline text={ln.slice(5).trim() || "…"} />
      </p>
    );
  if (ln.startsWith("- "))
    return (
      <p key={i} className="mt-1.5 text-sm text-ink-2">
        •&nbsp;
        <Inline text={ln.slice(2).trim() || "…"} />
      </p>
    );
  if (ln === "-")
    return (
      <p key={i} className="mt-1.5 text-sm text-ink-2">
        •&nbsp;…
      </p>
    );
  if (ln.startsWith("> "))
    return (
      <p
        key={i}
        className="mt-2 border-l-2 border-line-strong pl-2.5 text-sm italic leading-relaxed text-ink-2"
      >
        <Inline text={ln.slice(2)} />
      </p>
    );
  if (
    /^#[a-z]/.test(ln.trim()) &&
    ln
      .trim()
      .split(/\s+/)
      .every((t) => /^#[a-z][\w-]*$/.test(t))
  )
    return (
      <p key={i} className="mt-2 flex gap-1.5">
        {ln
          .trim()
          .split(/\s+/)
          .map((tag, j) => (
            <span
              key={j}
              className="rounded-corner-sm border border-line px-1 py-px text-3xs text-ink-2"
            >
              {tag}
            </span>
          ))}
      </p>
    );
  if (ln.trim())
    return (
      <p key={i} className="mt-2 text-sm leading-relaxed text-ink-2">
        <Inline text={ln} />
      </p>
    );
  return null;
}
function splitRow(raw: string): string[] {
  const trimmed = raw
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "");
  return trimmed.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}
function isRule(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-+:?$/.test(c));
}
function Grid({ rows }: { rows: string[][] }) {
  return (
    <table className="mt-2 w-full table-fixed border-collapse">
      <tbody>
        {rows.map((cells, r) => (
          <tr key={r}>
            {cells.map((c, ci) => (
              <td
                key={ci}
                className={`border border-line px-1 py-0.5 align-top text-2xs ${r === 0 ? "font-semibold text-ink" : "text-ink-2"}`}
              >
                {c ? <Inline text={c} /> : "\u00a0"}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function Preview({ body }: { body: string }) {
  const lines = stripColLines(body).split("\n");
  const out: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i] ?? "";
    if (ln.trim().startsWith("|")) {
      const rows: string[][] = [];
      const at = i;
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
        const cells = splitRow(lines[i] ?? "");
        i += 1;
        if (!isRule(cells)) rows.push(cells);
      }
      i -= 1;
      if (rows.length) out.push(<Grid key={`t${at}`} rows={rows} />);
      continue;
    }
    out.push(<Fragment key={i}>{renderLine(ln, i)}</Fragment>);
  }
  return <div data-template-preview>{out}</div>;
}
export function TemplateGallery({
  onClose,
  onUse,
}: {
  onClose: () => void;
  onUse: (body: string, asTask?: boolean, asGoal?: boolean) => void;
}) {
  const te = useT(EDITOR),
    l = useT(LOCAL);
  const lang = useLang();
  const [loadError, setLoadError] = useState(false);
  const [userTpls, setUserTpls] = useState<UserTemplate[]>([]);
  useEffect(() => {
    let dead = false;
    void listUserTemplates()
      .then((t) => {
        if (!dead) setUserTpls(t);
      })
      .catch(() => {
        if (!dead) setLoadError(true);
      });
    return () => {
      dead = true;
    };
  }, []);
  const { rows, families } = useMemo(() => {
    const out: Row[] = [];
    const fams: string[] = [];
    type Shape = Omit<Row, "family">;
    const userShape = (t: UserTemplate): Shape => ({
      key: `u-${t.id}`,
      hook: { "data-template-user": t.id },
      name: t.name,
      body: t.body,
      task: t.task,
      goal: t.goal,
      user: true,
    });
    const add = (family: string, items: Shape[]) => {
      if (!items.length) return;
      fams.push(family);
      out.push(...items.map((i) => ({ ...i, family })));
    };
    for (const cat of CATEGORIES) {
      add(tr(cat.name, lang), [
        ...TEMPLATES.filter((t) => t.category === cat.id).map((t) => ({
          key: t.id,
          hook: { "data-template": t.id },
          task: t.task ?? false,
          goal: t.goal ?? false,
          name: tr(t.name, lang),
          body: tr(t.body, lang),
          user: false,
        })),
        ...userTpls.filter((t) => matchCategory(t.category) === cat.id).map(userShape),
      ]);
    }
    const custom = new Map<string, Shape[]>();
    for (const t of userTpls) {
      if (!t.category || matchCategory(t.category)) continue;
      const list = custom.get(t.category) ?? [];
      list.push(userShape(t));
      custom.set(t.category, list);
    }
    for (const [name, items] of custom) add(name, items);
    add(te("tplYours"), userTpls.filter((t) => !t.category).map(userShape));
    return { rows: out, families: fams };
  }, [userTpls, lang, te]);
  const [fam, setFam] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [selKey, setSelKey] = useState<string | null>(null);
  const onQuery = (value: string) => {
    setQ(value);
    if (value.trim()) setFam(null);
  };
  const pickFamily = (name: string | null) => {
    setFam(name);
    setQ("");
  };
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (needle)
      return rows.filter((r) =>
        `${r.name}\n${stripColLines(r.body)}\n${r.family}`.toLowerCase().includes(needle),
      );
    return fam ? rows.filter((r) => r.family === fam) : rows;
  }, [rows, fam, q]);
  const active = shown.find((r) => r.key === selKey) ?? shown[0];
  const dialog = useRef<HTMLDivElement>(null);
  useDialog(dialog, onClose, { level: LAYER.flow });
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      data-template-modal
      className="motion-fade fixed inset-0 z-flow flex items-center justify-center scrim p-4"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={te("template")}
        ref={dialog}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        className="motion-pop flex h-full max-h-[680px] w-full max-w-4xl flex-col overflow-hidden rounded-corner border border-line-strong bg-surface"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <span className="shrink-0 py-2.5 font-display text-sm font-bold text-ink">
            {te("template")}
          </span>

          <div className="w-full border-l border-line pl-3">
            <input
              type="text"
              value={q}
              onChange={(event) => onQuery(event.target.value)}
              placeholder={te("tplSearch")}
              aria-label={te("tplSearch")}
              data-template-search
              className="w-full bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-ink-2"
            />
          </div>
        </div>

        {families.length > 1 && (
          <div className="flex flex-wrap items-center gap-1 border-b border-line px-4 py-2 text-xs">
            <button
              type="button"
              data-template-fam="__all"
              aria-pressed={fam === null}
              onClick={() => pickFamily(null)}
              className={`${BTN.pill(fam === null)} px-2 py-1`}
            >
              {te("tplAll")}
            </button>
            {families.map((name) => (
              <button
                key={name}
                type="button"
                data-template-fam={name}
                aria-pressed={fam === name}
                onClick={() => pickFamily(fam === name ? null : name)}
                className={`${BTN.pill(fam === name)} px-2 py-1`}
              >
                {name}
              </button>
            ))}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto bg-spot p-4">
          <div
            className="grid justify-center gap-3"
            style={{
              gridTemplateColumns: `repeat(auto-fill, ${PAGE_W * THUMB + 2}px)`,
            }}
          >
            {shown.map((row) => (
              <button
                key={row.key}
                type="button"
                {...row.hook}
                data-template-card
                aria-pressed={active?.key === row.key}
                onClick={() => setSelKey(row.key)}
                onDoubleClick={() => onUse(fillTemplate(row.body, lang), row.task, row.goal)}
                className={`overflow-hidden rounded-corner border bg-surface text-left ${
                  active?.key === row.key ? "border-ink" : "border-line-strong hover:bg-spot"
                }`}
              >
                <div
                  aria-hidden
                  className="overflow-hidden bg-bg"
                  style={{ width: PAGE_W * THUMB, height: PAGE_H * THUMB }}
                >
                  <div
                    className="p-8"
                    style={{
                      width: PAGE_W,
                      height: PAGE_H,
                      transform: `scale(${THUMB})`,
                      transformOrigin: "top left",
                    }}
                  >
                    <Preview body={fillTemplate(row.body, lang, true)} />
                  </div>
                </div>
                <span className="block truncate border-t border-line px-2 py-1.5 text-xs text-ink">
                  {row.name}
                </span>
              </button>
            ))}
          </div>
          {shown.length === 0 && (
            <p data-template-empty className="text-sm text-ink-2">
              {te("tplNoMatch")}
            </p>
          )}

          {userTpls.length === 0 && !q.trim() && (
            <p className="mt-3 text-2xs leading-relaxed text-ink-2">
              {loadError ? <span role="alert">{l("tplRead")}</span> : te("tplTeach")}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-line px-4 py-2.5">
          <span className="flex-1" />
          <button type="button" onClick={onClose} className={`${BTN.quiet} px-2 py-1 text-xs`}>
            {te("tplCancel")}
          </button>
          <button
            type="button"
            disabled={!active}
            data-template-use
            onClick={() => active && onUse(fillTemplate(active.body, lang), active.task, active.goal)}
            className={`${BTN.primary} px-3 py-1.5 text-xs`}
          >
            {te("useTemplate")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
