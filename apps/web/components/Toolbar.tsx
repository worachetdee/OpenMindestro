"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PixelIcon } from "@/components/PixelIcon";
import type { Editor } from "@tiptap/react";
import { tr, useLang } from "@/lib/i18n";
import { TOOL_TIPS } from "@/locales/editor";
import { SETTINGS } from "@/locales/settings";
import { EV } from "@/lib/events";
import { topOverlay } from "@/lib/overlaystack";
import { foldSet, lineWidth, measurable } from "@/lib/onelinebar";
import {
  applyTypeTheme,
  readTypeTheme,
  typeThemeBodyFace,
  typeThemeFace,
  TYPE_THEMES,
  type TypeTheme,
} from "@/lib/typetheme";
interface Tool {
  key: string;
  label: ReactNode;
  title: string;
  isActive?: (editor: Editor) => boolean;
  when?: (editor: Editor) => boolean;
  run: (editor: Editor) => void;
}
type FamilyKey = "marks" | "blocks" | "lists" | "inserts";
const MARKS: Tool[] = [
  {
    key: "bold",
    label: "B",
    title: "Bold",
    isActive: (e) => e.isActive("bold"),
    run: (e) => e.chain().focus().toggleBold().run(),
  },
  {
    key: "italic",
    label: "I",
    title: "Italic",
    isActive: (e) => e.isActive("italic"),
    run: (e) => e.chain().focus().toggleItalic().run(),
  },
  {
    key: "strike",
    label: "S̶",
    title: "Strikethrough",
    isActive: (e) => e.isActive("strike"),
    run: (e) => e.chain().focus().toggleStrike().run(),
  },
  {
    key: "code",
    label: "</>",
    title: "Inline code",
    isActive: (e) => e.isActive("code"),
    run: (e) => e.chain().focus().toggleCode().run(),
  },
];
const BLOCKS: Tool[] = [
  {
    key: "h1",
    label: "h1",
    title: "Heading 1",
    isActive: (e) => e.isActive("heading", { level: 1 }),
    run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    key: "h2",
    label: "h2",
    title: "Heading 2",
    isActive: (e) => e.isActive("heading", { level: 2 }),
    run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    key: "h3",
    label: "h3",
    title: "Heading 3",
    isActive: (e) => e.isActive("heading", { level: 3 }),
    run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(),
  },
];
const LISTS: Tool[] = [
  {
    key: "bullet",
    label: "▪ list",
    title: "Bullet list",
    isActive: (e) => e.isActive("bulletList"),
    run: (e) => e.chain().focus().toggleBulletList().run(),
  },
  {
    key: "ordered",
    label: "1. list",
    title: "Numbered list",
    isActive: (e) => e.isActive("orderedList"),
    run: (e) => e.chain().focus().toggleOrderedList().run(),
  },
  {
    key: "task",
    label: "☐ task",
    title: "Task list",
    isActive: (e) => e.isActive("taskList"),
    run: (e) => e.chain().focus().toggleTaskList().run(),
  },
];
const INSERTS: Tool[] = [
  {
    key: "quote",
    label: <PixelIcon name="quote" size={14} />,
    title: "Quote",
    isActive: (e) => e.isActive("blockquote"),
    run: (e) => e.chain().focus().toggleBlockquote().run(),
  },
  {
    key: "codeblock",
    label: "{ }",
    title: "Code block",
    isActive: (e) => e.isActive("codeBlock"),
    run: (e) => e.chain().focus().toggleCodeBlock().run(),
  },
  {
    key: "rule",
    label: "──",
    title: "Divider",
    run: (e) => e.chain().focus().setHorizontalRule().run(),
  },
  {
    key: "table",
    label: <PixelIcon name="table" size={14} />,
    title: "Table",
    when: (e) => !e.isActive("table"),
    run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
];
const FAMILY: Record<FamilyKey, Tool[]> = {
  marks: MARKS,
  blocks: BLOCKS,
  lists: LISTS,
  inserts: INSERTS,
};
type BarContext = "prose" | "selection" | "list" | "table";
function readContext(editor: Editor): BarContext {
  if (editor.isActive("table")) return "table";
  if (editor.isActive("bulletList") || editor.isActive("orderedList") || editor.isActive("taskList")) {
    return "list";
  }
  return editor.state.selection.empty ? "prose" : "selection";
}
const ORDER: Record<BarContext, FamilyKey[]> = {
  prose: ["marks", "blocks", "lists", "inserts"],
  selection: ["marks", "blocks", "lists", "inserts"],
  list: ["lists", "marks", "blocks", "inserts"],
  table: ["marks", "blocks", "lists", "inserts"],
};
const CONTEXT_FOLD: Record<BarContext, FamilyKey[]> = {
  prose: [],
  selection: [],
  list: [],
  table: ["blocks", "lists", "inserts"],
};
const TIME_TOOLS: Tool[] = [
  {
    key: "undo",
    label: <PixelIcon name="undo" size={14} />,
    title: "Undo",
    run: (e) => e.chain().focus().undo().run(),
  },
  {
    key: "redo",
    label: <PixelIcon name="redo" size={14} />,
    title: "Redo",
    run: (e) => e.chain().focus().redo().run(),
  },
];
export function Toolbar({
  editor,
  trailing,
  wand,
  sidebarToggle,
  onImageFiles,
  typeTheme: typeThemeProp,
  typeThemeInherited = false,
  onTypeTheme,
}: {
  editor: Editor | null;
  trailing?: ReactNode;
  wand?: ReactNode;
  sidebarToggle?: ReactNode;
  onImageFiles?: (files: File[]) => void;
  typeTheme?: TypeTheme;
  typeThemeInherited?: boolean;
  onTypeTheme?: (theme: TypeTheme | null) => void;
}) {
  const lang = useLang();
  const tip = (title: string) => tr(TOOL_TIPS[title] ?? { en: title }, lang);
  const [typeOpen, setTypeOpen] = useState(false);
  const [editorSize, setEditorSize] = useState<"s" | "m" | "l">("m");
  useEffect(() => {
    try {
      const stored = localStorage.getItem("om-editor-size");
      if (stored === "s" || stored === "l") setEditorSize(stored);
    } catch {}
  }, []);
  const pickSize = (size: "s" | "m" | "l") => {
    setEditorSize(size);
    try {
      if (size === "m") localStorage.removeItem("om-editor-size");
      else localStorage.setItem("om-editor-size", size);
    } catch {}
    if (size === "m") delete document.documentElement.dataset.editorSize;
    else document.documentElement.dataset.editorSize = size;
  };
  const typeMenuRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [typeShift, setTypeShift] = useState(0);
  useLayoutEffect(() => {
    if (!typeOpen) {
      setTypeShift(0);
      return;
    }
    const el = typeMenuRef.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const over = box.right - (window.innerWidth - 8);
    const under = 8 - box.left;
    if (over > 0) setTypeShift(-over);
    else if (under > 0) setTypeShift(under);
  }, [typeOpen]);
  const [typeThemeState, setTypeTheme] = useState<TypeTheme>(() => typeThemeProp ?? "simplicity");
  const typeTheme = typeThemeInherited ? typeThemeState : (typeThemeProp ?? typeThemeState);
  const pickTheme = (theme: TypeTheme | null) => {
    if (onTypeTheme) onTypeTheme(theme);
    else if (theme) applyTypeTheme(theme);
  };
  const typeRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    setTypeTheme(readTypeTheme());
    const sync = () => setTypeTheme(readTypeTheme());
    window.addEventListener(EV.typeTheme, sync);
    return () => window.removeEventListener(EV.typeTheme, sync);
  }, []);
  useEffect(() => {
    if (!typeOpen) return;
    const away = (event: MouseEvent) => {
      if (!typeRef.current?.contains(event.target as Node)) setTypeOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        topOverlay()
      )
        return;
      setTypeOpen(false);
      typeRef.current?.querySelector("button")?.focus({ preventScroll: true });
      event.preventDefault();
    };
    window.addEventListener("mousedown", away);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", escape);
    };
  }, [typeOpen]);
  const [sizeOpen, setSizeOpen] = useState(false);
  const sizeRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!sizeOpen) return;
    const away = (event: MouseEvent) => {
      if (!sizeRef.current?.contains(event.target as Node)) setSizeOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        topOverlay()
      )
        return;
      setSizeOpen(false);
      sizeRef.current?.querySelector("button")?.focus({ preventScroll: true });
      event.preventDefault();
    };
    window.addEventListener("mousedown", away);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", escape);
    };
  }, [sizeOpen]);
  const typeName: Record<TypeTheme, string> = {
    simplicity: tr(SETTINGS.typeSimplicity!, lang),
    novelist: tr(SETTINGS.typeNovelist!, lang),
    professional: tr(SETTINGS.typeProfessional!, lang),
  };
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);
  const barRef = useRef<HTMLDivElement | null>(null);
  const flowRef = useRef<HTMLDivElement | null>(null);
  const [context, setContext] = useState<BarContext>("prose");
  useEffect(() => {
    if (!editor) return;
    const read = () => setContext(readContext(editor));
    read();
    editor.on("selectionUpdate", read);
    editor.on("update", read);
    return () => {
      editor.off("selectionUpdate", read);
      editor.off("update", read);
    };
  }, [editor]);
  const [narrow, setNarrow] = useState(false);
  const fullNeedRef = useRef(0);
  const baseCtxFold = new Set(CONTEXT_FOLD[context]);
  const ctxFold =
    narrow && !expanded
      ? new Set([...baseCtxFold, ...ORDER[context].filter((key) => key !== "marks")])
      : baseCtxFold;
  const ctxFoldRef = useRef(false);
  ctxFoldRef.current = ctxFold.size > 0;
  useLayoutEffect(() => {
    const el = flowRef.current;
    if (!el) return;
    const clamp = () => {
      const kids = measurable(el);
      for (const kid of kids) kid.style.visibility = "";
      if (expanded) return;
      if (!narrow) {
        const lastMark = kids.findLastIndex((kid) => kid.dataset.barFamily === "marks");
        fullNeedRef.current = lastMark < 0 ? 0 : lineWidth(el, kids.slice(0, lastMark + 1));
      }
      const fold = foldSet(kids);
      for (const kid of fold) kid.style.visibility = "hidden";
      const isNarrow = el.clientWidth < Math.max(380, fullNeedRef.current);
      setNarrow(isNarrow);
      setClipped(fold.size > 0 || ctxFoldRef.current || isNarrow);
    };
    clamp();
    const ro = new ResizeObserver(clamp);
    ro.observe(el);
    const mo = new MutationObserver(clamp);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    let fontsAlive = true;
    document.fonts?.ready
      .then(() => {
        if (fontsAlive) clamp();
      })
      .catch(() => undefined);
    return () => {
      fontsAlive = false;
      ro.disconnect();
      mo.disconnect();
    };
  }, [expanded, editor, context, narrow]);
  const closingRef = useRef(false);
  const collapse = () => {
    const el = flowRef.current;
    if (!el || closingRef.current) return;
    if (el.closest("[data-compact-ui]")) {
      setExpanded(false);
      return;
    }
    closingRef.current = true;
    const excess = [...foldSet(measurable(el))];
    for (const kid of excess) {
      kid.style.transition = "opacity 150ms ease";
      kid.style.opacity = "0";
    }
    setTimeout(() => {
      el.style.height = `${el.scrollHeight}px`;
      el.style.overflow = "hidden";
      requestAnimationFrame(() => {
        el.style.transition = "height 200ms ease";
        el.style.height = "44px";
      });
      let settled = false;
      const done = (event?: Event) => {
        if (
          event instanceof TransitionEvent &&
          (event.target !== el || event.propertyName !== "height")
        ) {
          return;
        }
        if (settled) return;
        settled = true;
        closingRef.current = false;
        el.removeEventListener("transitionend", done);
        setExpanded(false);
      };
      el.addEventListener("transitionend", done);
      setTimeout(() => done(), 280);
    }, 160);
  };
  useEffect(() => {
    if (!expanded) return;
    const away = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-editor-popout]")) return;
      if (!barRef.current?.contains(event.target as Node)) collapse();
    };
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        topOverlay()
      )
        return;
      if (typeOpen || sizeOpen) return;
      collapse();
      barRef.current
        ?.querySelector<HTMLButtonElement>("[data-toolbar-more]")
        ?.focus({ preventScroll: true });
      event.preventDefault();
    };
    window.addEventListener("mousedown", away);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", escape);
    };
  }, [expanded, typeOpen, sizeOpen]);
  useLayoutEffect(() => {
    const el = flowRef.current;
    if (!el) return;
    if (!expanded) {
      el.style.height = "";
      el.style.overflow = "";
      el.style.transition = "";
      for (const kid of Array.from(el.children) as HTMLElement[]) {
        kid.style.opacity = "";
        kid.style.transition = "";
      }
      return;
    }
    const excess = [...foldSet(measurable(el))];
    for (const kid of excess) kid.style.opacity = "0";
    el.style.height = "44px";
    el.style.overflow = "hidden";
    const grow = requestAnimationFrame(() => {
      el.style.transition = "height 200ms ease";
      el.style.height = `${el.scrollHeight}px`;
    });
    let fadeTimer: ReturnType<typeof setTimeout> | null = null;
    let arrived = false;
    const done = (event?: Event) => {
      if (
        event instanceof TransitionEvent &&
        (event.target !== el || event.propertyName !== "height")
      ) {
        return;
      }
      if (arrived || closingRef.current) return;
      arrived = true;
      el.removeEventListener("transitionend", done);
      el.style.height = "";
      el.style.overflow = "";
      el.style.transition = "";
      for (const kid of excess) {
        kid.style.transition = "opacity 150ms ease";
        requestAnimationFrame(() => {
          kid.style.opacity = "1";
        });
      }
      fadeTimer = setTimeout(() => {
        if (closingRef.current) return;
        for (const kid of excess) {
          kid.style.opacity = "";
          kid.style.transition = "";
        }
      }, 200);
    };
    el.addEventListener("transitionend", done);
    const fallback = setTimeout(() => done(), 280);
    return () => {
      cancelAnimationFrame(grow);
      clearTimeout(fallback);
      if (fadeTimer) clearTimeout(fadeTimer);
      el.removeEventListener("transitionend", done);
    };
  }, [expanded]);
  if (!editor) return null;
  const toolButton = (
    tool: Tool,
    family?: FamilyKey,
    style?: {
      display: string;
    },
  ) =>
    tool.when && !tool.when(editor) ? null : (
      <button
        key={tool.key}
        type="button"
        data-tool={tool.key}
        data-bar-family={family}
        style={style}
        title={tip(tool.title)}
        aria-label={tip(tool.title)}
        aria-pressed={tool.isActive ? tool.isActive(editor) : undefined}
        onMouseDown={(event) => {
          event.preventDefault();
          tool.run(editor);
        }}
        onClick={(event) => {
          if (event.detail === 0) tool.run(editor);
        }}
        className={`flex h-8 min-w-7 items-center justify-center px-1.5 text-sm ${
          tool.isActive?.(editor) ? "bg-ink text-bg" : "text-ink-2 hover:bg-spot hover:text-ink"
        }`}
      >
        {tool.label}
      </button>
    );
  return (
    <div ref={barRef} data-toolbar className="relative h-11 border-b border-line select-none">
      {expanded && (
        <span data-tool-heading aria-hidden className="hidden">
          {tip("All tools")}
        </span>
      )}
      <div
        ref={flowRef}
        data-toolbar-flow={expanded ? "expanded" : "line"}
        data-toolbar-narrow={narrow || undefined}
        className={`flex flex-wrap content-start items-center gap-x-1 gap-y-1 px-4 py-1.5 ${sidebarToggle ? "pr-20 md:pr-28" : "pr-20"} ${
          expanded ? "absolute inset-x-0 top-0 z-scrim border-b border-line bg-bg" : "h-full"
        }`}
      >
        <span
          ref={typeRef}
          className="relative"
          style={narrow && !expanded ? { display: "none" } : undefined}
        >
          <button
            type="button"
            data-tool="type"
            title={tip("Type")}
            aria-label={tip("Type")}
            aria-expanded={typeOpen}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setTypeOpen((v) => !v);
            }}
            className={`flex h-8 items-center gap-1 px-2 text-sm ${
              typeOpen ? "bg-spot text-ink" : "text-ink-2 hover:bg-spot hover:text-ink"
            }`}
          >
            <span data-type-current style={typeThemeFace(typeTheme)}>
              {typeName[typeTheme]}
            </span>
            <span aria-hidden>
              <PixelIcon name="chevronDown" size={12} />
            </span>
          </button>

          {typeOpen && (
            <div
              ref={typeMenuRef}
              style={{ transform: `translateX(${typeShift}px)` }}
              className="absolute left-0 top-full z-float mt-1 min-w-56"
            >
              <div
                data-type-menu
                className="motion-pop flex flex-col gap-0.5 rounded-corner border border-line-strong bg-surface p-1"
              >
                {TYPE_THEMES.map((opt) => {
                  const isDefault = opt === typeThemeState;
                  const selected = typeThemeInherited ? isDefault : typeTheme === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      data-type-option={opt}
                      aria-pressed={selected}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        pickTheme(onTypeTheme && isDefault ? null : opt);
                        setTypeOpen(false);
                      }}
                      className={`block w-full rounded-corner-sm px-2.5 py-1.5 text-left ${selected ? "bg-spot" : "hover:bg-spot"}`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span className="block text-sm" style={typeThemeFace(opt)}>
                          {typeName[opt]}
                        </span>
                        {isDefault && (
                          <span
                            data-type-default
                            className="inline-flex shrink-0 items-center rounded-corner-sm bg-bg px-1 text-3xs font-medium leading-4 text-ink-2"
                          >
                            {tr(SETTINGS.typeDefault!, lang)}
                          </span>
                        )}
                      </span>
                      <span
                        data-type-sample
                        className="block text-xs text-ink-2"
                        style={typeThemeBodyFace(opt)}
                      >
                        {tr(SETTINGS.typeSample!, lang)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </span>

        <span
          ref={sizeRef}
          className="relative"
          style={narrow && !expanded ? { display: "none" } : undefined}
        >
          <button
            type="button"
            data-tool="size"
            title={tr(SETTINGS.editorSize!, lang)}
            aria-label={tr(SETTINGS.editorSize!, lang)}
            aria-expanded={sizeOpen}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setSizeOpen((v) => !v);
            }}
            className={`flex h-8 items-center gap-1 px-2 ${
              sizeOpen ? "bg-spot text-ink" : "text-ink-2 hover:bg-spot hover:text-ink"
            }`}
          >
            <span
              data-editor-size-current
              style={{
                fontSize: editorSize === "s" ? 11 : editorSize === "l" ? 15 : 13,
              }}
            >
              Aa
            </span>
            <span aria-hidden>
              <PixelIcon name="chevronDown" size={12} />
            </span>
          </button>
          {sizeOpen && (
            <div
              data-size-menu
              className="motion-pop absolute left-0 top-full z-float mt-1 flex items-center gap-1.5 rounded-corner border border-line-strong bg-surface p-1.5"
            >
              {(["s", "m", "l"] as const).map((size) => (
                <button
                  key={size}
                  type="button"
                  data-editor-size-option={size}
                  aria-pressed={editorSize === size}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    pickSize(size);
                    setSizeOpen(false);
                  }}
                  className={`rounded-corner-sm border px-2 py-0.5 ${
                    editorSize === size
                      ? "border-line-strong bg-spot text-ink"
                      : "border-line text-ink-2 hover:text-ink"
                  }`}
                  style={{ fontSize: size === "s" ? 11 : size === "m" ? 13 : 15 }}
                >
                  Aa
                </button>
              ))}
            </div>
          )}
        </span>
        <span aria-hidden className="mx-1.5 h-4 w-px bg-line" />

        {ORDER[context].flatMap((key, index) => {
          const folded = !expanded && ctxFold.has(key);
          const style = folded ? { display: "none" } : undefined;
          const row = [];
          if (index > 0) {
            row.push(
              <span
                key={`div-${key}`}
                aria-hidden
                data-bar-div
                data-bar-family={key}
                style={style}
                className="mx-1.5 h-4 w-px bg-line"
              />,
            );
          }
          for (const tool of FAMILY[key]) {
            const button = toolButton(tool, key, style);
            if (button) row.push(button);
          }
          return row;
        })}
        {onImageFiles && !(narrow && !expanded) && (
          <>
            <button
              type="button"
              data-tool="image"
              title={tip("Image")}
              aria-label={tip("Image")}
              onMouseDown={(event) => {
                event.preventDefault();
              }}
              onClick={() => imageInputRef.current?.click()}
              className="flex h-8 min-w-7 items-center justify-center px-1.5 text-ink-2 hover:bg-spot hover:text-ink"
            >
              <PixelIcon name="image" size={14} />
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              data-image-input
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (files.length > 0) onImageFiles(files);
              }}
            />
          </>
        )}

        {!(narrow && !expanded) && (
          <>
            <span aria-hidden data-bar-div className="mx-1.5 h-4 w-px bg-line" />
            {TIME_TOOLS.map((tool) => toolButton(tool))}
          </>
        )}
        {trailing}
      </div>
      {(wand || sidebarToggle || clipped || expanded) && (
        <span
          data-toolbar-pinned
          className="absolute right-2 top-1.5 z-panel flex h-8 items-center gap-1.5"
        >
          {wand}
          {sidebarToggle}
          {(clipped || expanded) && (
            <>
              <span aria-hidden className="h-4 w-px bg-line" />
              <button
                type="button"
                data-toolbar-more
                aria-expanded={expanded}
                title={tip("All tools")}
                aria-label={tip("All tools")}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (expanded) collapse();
                  else setExpanded(true);
                }}
                className={`flex h-8 min-w-7 items-center justify-center px-1 ${
                  expanded ? "bg-ink text-bg" : "text-ink-2 hover:bg-spot hover:text-ink"
                }`}
              >
                <PixelIcon name={expanded ? "close" : "more-v"} size={14} />
              </button>
            </>
          )}
        </span>
      )}
    </div>
  );
}
