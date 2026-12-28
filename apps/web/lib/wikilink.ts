import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
export interface WikiSuggestState {
  query: string;
  from: number;
  to: number;
  left: number;
  top: number;
  lineTop: number;
  closed: boolean;
}
export function sameSuggest(a: WikiSuggestState | null, b: WikiSuggestState | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.query === b.query &&
    a.from === b.from &&
    a.to === b.to &&
    a.closed === b.closed &&
    Math.round(a.left) === Math.round(b.left) &&
    Math.round(a.lineTop) === Math.round(b.lineTop) &&
    Math.round(a.top) === Math.round(b.top)
  );
}
interface WikiLinkOptions {
  onClickTarget: (target: string) => void;
  onSuggest: (state: WikiSuggestState | null) => void;
}
const WIKI_RE = /\[\[([^\[\]\n]+)\]\]/g;
export const WikiLink = Extension.create<WikiLinkOptions>({
  name: "wikiLink",
  addOptions() {
    return { onClickTarget: () => {}, onSuggest: () => {} };
  },
  addProseMirrorPlugins() {
    const options = this.options;
    const wake = { force: false };
    return [
      new Plugin({
        key: new PluginKey("wikilink-decorate"),
        props: {
          decorations(state) {
            const decorations: Decoration[] = [];
            const { from: selFrom, to: selTo } = state.selection;
            state.doc.descendants((node, pos) => {
              if (!node.isText) return;
              for (const match of (node.text ?? "").matchAll(WIKI_RE)) {
                const start = pos + (match.index ?? 0);
                const end = start + match[0].length;
                const touched = selFrom <= end && selTo >= start;
                if (touched) {
                  decorations.push(
                    Decoration.inline(start, end, {
                      class: "wikilink",
                      "data-target": match[1] ?? "",
                      "data-open": "1",
                    }),
                  );
                } else {
                  decorations.push(
                    Decoration.inline(start, start + 2, { class: "wikimark" }),
                    Decoration.inline(start + 2, end - 2, {
                      class: "wikilink",
                      "data-target": match[1] ?? "",
                    }),
                    Decoration.inline(end - 2, end, { class: "wikimark" }),
                  );
                }
              }
            });
            return DecorationSet.create(state.doc, decorations);
          },
          handleDOMEvents: {
            mousedown(_view, event) {
              if (event.button !== 0 || event.shiftKey) return false;
              const el = event.target;
              if (!(el instanceof HTMLElement)) return false;
              const span = el.closest(".wikilink");
              if (!span) return false;
              if (span.getAttribute("data-open") === "1") return false;
              event.preventDefault();
              options.onClickTarget(span.getAttribute("data-target") ?? "");
              return true;
            },
            contextmenu(view, event) {
              const el = event.target;
              if (!(el instanceof HTMLElement)) return false;
              const span = el.closest(".wikilink");
              if (!span) return false;
              event.preventDefault();
              const hit = view.posAtCoords({
                left: event.clientX,
                top: event.clientY,
              });
              if (hit) {
                const $pos = view.state.doc.resolve(hit.pos);
                const parentStart = $pos.start();
                const text = $pos.parent.textBetween(0, $pos.parent.content.size, undefined, "￼");
                for (const m of text.matchAll(WIKI_RE)) {
                  const s = parentStart + (m.index ?? 0);
                  const e = s + m[0].length;
                  if (hit.pos < s || hit.pos > e) continue;
                  wake.force = true;
                  view.dispatch(
                    view.state.tr.setSelection(TextSelection.create(view.state.doc, e - 2)),
                  );
                  view.focus();
                  break;
                }
              }
              return true;
            },
          },
        },
      }),
      new Plugin({
        key: new PluginKey("wikilink-suggest"),
        view() {
          let last: WikiSuggestState | null = null;
          const emit = (next: WikiSuggestState | null, force = false) => {
            if (!force && sameSuggest(last, next)) return;
            last = next;
            options.onSuggest(next);
          };
          return {
            update(view) {
              const force = wake.force;
              wake.force = false;
              const { selection } = view.state;
              if (!selection.empty || !view.hasFocus()) {
                emit(null);
                return;
              }
              const $from = selection.$from;
              const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
              const match = /\[\[([^\[\]\n]*)$/.exec(before);
              if (!match) {
                emit(null);
                return;
              }
              const after = $from.parent.textBetween(
                $from.parentOffset,
                $from.parent.content.size,
                undefined,
                "￼",
              );
              const close = /^[^\[\]\n]*\]\]/.exec(after);
              const coords = view.coordsAtPos(selection.from);
              emit(
                {
                  query: match[1] ?? "",
                  from: selection.from - match[0].length,
                  to: selection.from + (close ? close[0].length : 0),
                  left: coords.left,
                  top: coords.bottom,
                  lineTop: coords.top,
                  closed: Boolean(close),
                },
                force,
              );
            },
            destroy() {
              emit(null);
            },
          };
        },
      }),
    ];
  },
});
