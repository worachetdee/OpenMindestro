"use client";
import { useEffect, useState } from "react";
import { Popout } from "@/components/ui/Popout";
import type { Editor } from "@tiptap/react";
import { DEFAULT_SPEC, type ColKind, type ColSpec } from "@/lib/coltype";
import { CURRENCIES, redressTable } from "@/lib/tablesum";
import { EV } from "@/lib/events";
import { useT } from "@/lib/i18n";
import { BTN, MENU } from "@/lib/ui";
import { EDITOR } from "@/locales/editor";
interface Ask {
  tablePos: number;
  col: number;
  columns: number;
  x: number;
  y: number;
}
const KIND_KEYS: {
  kind: ColKind;
  key: keyof typeof EDITOR;
}[] = [
  { kind: "text", key: "colText" },
  { kind: "number", key: "colNumber" },
  { kind: "quantity", key: "colQuantity" },
  { kind: "money", key: "colMoney" },
  { kind: "date", key: "colDate" },
];
export function ColKindMenu({ editor }: { editor: Editor | null }) {
  const te = useT(EDITOR);
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    const open = (event: Event) => {
      setAsk((event as CustomEvent<Ask>).detail);
    };
    window.addEventListener(EV.colKind, open);
    return () => window.removeEventListener(EV.colKind, open);
  }, []);
  if (!ask || !editor || typeof document === "undefined") return null;
  const node = editor.state.doc.nodeAt(ask.tablePos);
  const current: ColSpec[] =
    (node?.attrs.cols as ColSpec[] | null) ??
    Array.from({ length: ask.columns }, () => ({ ...DEFAULT_SPEC }));
  const mine = current[ask.col] ?? { ...DEFAULT_SPEC };
  const money = current.filter((c) => c.kind === "money");
  const hasMoney = money.length > 0;
  const tableCoin = money.find((c) => c.symbol)?.symbol ?? "";
  const setCurrency = (symbol: string) => {
    const table = editor.state.doc.nodeAt(ask.tablePos);
    if (!table) return;
    const cols = Array.from({ length: ask.columns }, (_, i) => {
      const spec = { ...DEFAULT_SPEC, ...(current[i] ?? {}) };
      return spec.kind === "money" ? { ...spec, symbol } : spec;
    });
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(ask.tablePos, undefined, {
        ...table.attrs,
        cols,
      }),
    );
    redressTable(editor, ask.tablePos);
  };
  const write = (next: Partial<ColSpec>) => {
    const table = editor.state.doc.nodeAt(ask.tablePos);
    if (!table) return;
    const cols = Array.from({ length: ask.columns }, (_, i) => ({
      ...DEFAULT_SPEC,
      ...(current[i] ?? {}),
    }));
    const before = cols[ask.col] ?? DEFAULT_SPEC;
    const after = { ...before, ...next };
    if (after.kind === "money" && !after.symbol && tableCoin) {
      after.symbol = tableCoin;
    }
    cols[ask.col] = after;
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(ask.tablePos, undefined, {
        ...table.attrs,
        cols,
      }),
    );
    redressTable(editor, ask.tablePos);
  };
  return (
    <Popout
      anchor={{ left: ask.x, right: ask.x, bottom: ask.y }}
      align="left"
      width="w-52"
      onClose={() => setAsk(null)}
      hook={{ "data-colkind-menu": "", role: "dialog", "aria-label": te("colKind") }}
    >
      <p className="px-3 py-2 text-2xs uppercase tracking-[0.08em] text-ink-2">{te("colKind")}</p>
      <div className={MENU.panelSeparator} />
      <div className={MENU.group}>
        {KIND_KEYS.map(({ kind, key }) => (
          <button
            key={kind}
            type="button"
            data-colkind={kind}
            aria-pressed={mine.kind === kind}
            onClick={() => {
              write({ kind });
              if (kind !== "money") setAsk(null);
            }}
            className={`${BTN.actionRow} text-ink ${mine.kind === kind ? "bg-spot" : ""}`}
          >
            {te(key)}
          </button>
        ))}
      </div>

      {hasMoney && (
        <>
          <div className={MENU.panelSeparator} />
          <div className="p-1">
            <p className="px-2 pb-1 pt-1 text-2xs text-ink-2">{te("colCurrency")}</p>
            <div className="flex flex-wrap gap-1 px-2 pb-2 text-xs">
              {CURRENCIES.map((symbol) => (
                <button
                  key={symbol || "none"}
                  type="button"
                  data-colkind-currency={symbol || "none"}
                  aria-pressed={tableCoin === symbol}
                  onClick={() => setCurrency(symbol)}
                  className={`${BTN.pill(tableCoin === symbol)} px-2 py-1`}
                >
                  {symbol || te("colNoSymbol")}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      {mine.kind === "money" && (
        <>
          <div className={MENU.panelSeparator} />
          <div className="p-1">
            <p className="px-2 pb-1 pt-1 text-2xs text-ink-2">{te("colDecimals")}</p>
            <div className="flex gap-1 px-2 pb-2 text-xs">
              {[0, 1, 2, 3, 4].map((places) => (
                <button
                  key={places}
                  type="button"
                  data-colkind-places={places}
                  aria-pressed={mine.places === places}
                  onClick={() => write({ places })}
                  className={`${BTN.pill(mine.places === places)} px-2 py-1`}
                >
                  {places}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </Popout>
  );
}
