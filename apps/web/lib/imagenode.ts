import Image from "@tiptap/extension-image";
import { Fragment, Slice } from "@tiptap/pm/model";
import { dropPoint } from "@tiptap/pm/transform";
import { ATTACHMENT_SCHEME, resolveAttachment } from "@/lib/attachments";
import { svgIcon, watchGutter } from "@/lib/blockrail";
import { readLang, tr } from "@/lib/i18n";
import { EDITOR, TOOL_TIPS } from "@/locales/editor";
import { buttonClass } from "@/components/ui/buttonStyles";
function hostOf(url: string): string {
  try {
    return new URL(url).host || "remote";
  } catch {
    return "remote";
  }
}
type ImgSize = "100" | "75" | "50";
function sizeOf(alt: string): ImgSize {
  if (alt.endsWith("|75")) return "75";
  if (alt.endsWith("|50")) return "50";
  return "100";
}
function baseAlt(alt: string): string {
  return alt.replace(/\|(75|50)$/, "");
}
function withSize(alt: string, size: ImgSize): string {
  const base = baseAlt(alt);
  return size === "100" ? base : `${base}|${size}`;
}
function mountImg(container: HTMLElement, src: string, alt: string): void {
  container.textContent = "";
  const img = document.createElement("img");
  img.referrerPolicy = "no-referrer";
  img.src = src;
  if (alt) img.alt = alt;
  container.appendChild(img);
}
function mountPlaceholder(container: HTMLElement, src: string, alt: string): void {
  container.textContent = "";
  if (!/^https?:\/\//i.test(src)) {
    const missing = document.createElement("span");
    missing.setAttribute("data-missing-image", "");
    missing.className =
      "block rounded-corner border border-dashed border-line-strong p-3 text-sm text-ink-2 [overflow-wrap:anywhere]";
    missing.textContent = [alt, tr(EDITOR.imageUnavailable, readLang())].filter(Boolean).join(" · ");
    container.appendChild(missing);
    return;
  }
  const door = document.createElement("button");
  door.type = "button";
  door.setAttribute("data-remote-image", hostOf(src));
  door.className = "remote-image-door";
  door.textContent = [alt, "↗ " + hostOf(src)].filter(Boolean).join(" ");
  door.addEventListener("click", (e) => {
    e.preventDefault();
    if (/^https?:\/\//i.test(src)) window.open(src, "_blank", "noopener,noreferrer");
  });
  container.appendChild(door);
}
function mountAttachmentUnavailable(frame: HTMLElement, src: string, alt: string): void {
  const message = document.createElement("span");
  message.setAttribute("role", "status");
  message.className = "text-xs leading-4 text-ink-2";
  message.textContent = tr(EDITOR.imageUnavailable, readLang());
  const retry = document.createElement("button");
  retry.type = "button";
  retry.setAttribute("data-attachment-retry", "");
  retry.setAttribute("data-button-size", "small");
  retry.setAttribute("data-button-variant", "secondary");
  retry.className = buttonClass({ size: "small", variant: "secondary" });
  retry.textContent = tr(EDITOR.retryImage, readLang());
  retry.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    mountMedia(frame, src, alt);
  });
  const notice = document.createElement("div");
  notice.className = "flex flex-wrap items-center gap-2 p-3";
  notice.append(message, retry);
  frame.replaceChildren(notice);
}
function mountMedia(frame: HTMLElement, src: string, alt: string): void {
  if (src.startsWith(ATTACHMENT_SCHEME)) {
    const id = src.slice(ATTACHMENT_SCHEME.length);
    frame.textContent = alt;
    void resolveAttachment(id).then(
      (url) => {
        if (url) mountImg(frame, url, alt);
        else mountAttachmentUnavailable(frame, src, alt);
      },
      () => mountAttachmentUnavailable(frame, src, alt),
    );
  } else if (src.startsWith("data:image/")) {
    mountImg(frame, src, alt);
  } else {
    mountPlaceholder(frame, src, alt);
  }
}
const tip = (title: string) => tr(TOOL_TIPS[title] ?? { en: title }, readLang());
// Keep source attributes inert even in the detached parsing document. The
// node view below resolves local bytes or offers a link the user can open.
type Renderer = { renderer: { rules: { image?: (...args: unknown[]) => string } } };
const guarded = new WeakSet<Renderer>();
function guardImage(md: Renderer) {
  const render = md.renderer.rules.image;
  if (!render || guarded.has(md)) return;
  guarded.add(md);
  md.renderer.rules.image = (...args) =>
    render(...args).replace(/(<img\b[^>]*?\s)src=/i, "$1data-remote-src=");
}
export const ImageNode = Image.extend({
  addStorage() {
    return { ...this.parent?.(), markdown: { parse: { setup: guardImage } } };
  },
  renderHTML({ HTMLAttributes }) {
    const { src, ...rest } = HTMLAttributes;
    const url = String(src ?? "");
    if (url.startsWith("data:image/")) return ["img", HTMLAttributes];
    const key = url.startsWith(ATTACHMENT_SCHEME) ? "data-attachment-src" : "data-remote-src";
    return ["img", { ...rest, [key]: url }];
  },
  parseHTML() {
    return [
      { tag: "img[data-attachment-src]" },
      { tag: "img[data-remote-src]" },
      ...(this.parent?.() ?? []),
    ];
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      src: {
        default: null,
        parseHTML: (el: HTMLElement) =>
          el.getAttribute("data-attachment-src") ??
          el.getAttribute("data-remote-src") ??
          el.getAttribute("src"),
      },
    };
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement("figure");
      dom.setAttribute("data-image", "");
      dom.className = "blockstand";
      dom.contentEditable = "false";
      dom.addEventListener("dragstart", (event) => {
        const img = frame.querySelector("img");
        if (!event.dataTransfer || !img) return;
        const ghost = img.cloneNode() as HTMLImageElement;
        ghost.className = "image-drag-ghost";
        document.body.appendChild(ghost);
        event.dataTransfer.setDragImage(ghost, 20, 20);
        setTimeout(() => ghost.remove(), 0);
      });
      const frame = document.createElement("div");
      frame.className = "image-frame";
      const caption = document.createElement("figcaption");
      caption.className = "image-caption";
      caption.contentEditable = "true";
      caption.setAttribute("data-image-caption", "");
      caption.setAttribute("data-placeholder", tr(EDITOR.captionPlaceholder, readLang()));
      const attrsNow = () => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos === undefined) return null;
        const n = editor.state.doc.nodeAt(pos);
        return n ? { pos, attrs: n.attrs } : null;
      };
      const patchAttrs = (patch: Record<string, unknown>) => {
        const now = attrsNow();
        if (!now) return;
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(now.pos, undefined, {
            ...now.attrs,
            ...patch,
          }),
        );
      };
      caption.addEventListener("blur", () => {
        const text = caption.textContent?.trim() || null;
        if (!text) dom.classList.remove("caption-open");
        patchAttrs({ title: text });
      });
      caption.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          caption.blur();
        }
      });
      const applySize = (alt: string) => {
        const size = sizeOf(alt);
        dom.classList.toggle("img-w75", size === "75");
        dom.classList.toggle("img-w50", size === "50");
      };
      const rail = document.createElement("aside");
      rail.className = "tabletools";
      rail.contentEditable = "false";
      rail.setAttribute("data-image-tools", "");
      const cluster = document.createElement("div");
      cluster.className = "tabletools-inner";
      const VERBS: {
        hook: string;
        label?: string;
        icon?: "trash" | "title";
        title: string;
        divide?: boolean;
        run: () => void;
      }[] = [
        {
          hook: "imgFull",
          label: "1:1",
          title: "Full width",
          run: () => {
            const now = attrsNow();
            if (now)
              patchAttrs({
                alt: withSize(String(now.attrs.alt ?? ""), "100"),
              });
          },
        },
        {
          hook: "img75",
          label: "75",
          title: "Three-quarter width",
          run: () => {
            const now = attrsNow();
            if (now)
              patchAttrs({
                alt: withSize(String(now.attrs.alt ?? ""), "75"),
              });
          },
        },
        {
          hook: "img50",
          label: "50",
          title: "Half width, text wraps",
          run: () => {
            const now = attrsNow();
            if (now)
              patchAttrs({
                alt: withSize(String(now.attrs.alt ?? ""), "50"),
              });
          },
        },
        {
          hook: "imgCaption",
          icon: "title",
          title: "Caption",
          run: () => {
            dom.classList.add("caption-open");
            caption.focus();
          },
        },
        {
          hook: "imgDel",
          icon: "trash",
          title: "Delete image",
          divide: true,
          run: () => {
            const now = attrsNow();
            if (!now) return;
            const n = editor.state.doc.nodeAt(now.pos);
            if (!n) return;
            editor.view.dispatch(editor.state.tr.delete(now.pos, now.pos + n.nodeSize));
          },
        },
      ];
      const handle = document.createElement("div");
      handle.className = "tabletools-handle";
      handle.setAttribute("data-drag-handle", "");
      handle.title = tip("Move image");
      handle.appendChild(svgIcon("grip", 14));
      let lifted = false;
      const dropLine = document.createElement("div");
      dropLine.className = "table-drop-line";
      const measureAt = (x: number, y: number) => {
        const chrome: HTMLElement[] = Array.from(editor.view.dom.querySelectorAll(".tabletools"));
        chrome.push(dropLine);
        for (const c of chrome) c.style.visibility = "hidden";
        try {
          return editor.view.posAtCoords({ left: x, top: y });
        } finally {
          for (const c of chrome) c.style.visibility = "";
        }
      };
      const showLine = (x: number, y: number) => {
        const now = attrsNow();
        if (!now) return;
        const n = editor.state.doc.nodeAt(now.pos);
        const at = measureAt(x, y);
        if (!n || !at) {
          dropLine.remove();
          return;
        }
        const seat = dropPoint(editor.state.doc, at.pos, new Slice(Fragment.from(n), 0, 0));
        if (seat === null) {
          dropLine.remove();
          return;
        }
        const coords = editor.view.coordsAtPos(seat);
        const column = editor.view.dom.getBoundingClientRect();
        dropLine.style.left = `${column.left}px`;
        dropLine.style.width = `${column.width}px`;
        dropLine.style.top = `${coords.top - 1}px`;
        if (!dropLine.isConnected) document.body.appendChild(dropLine);
      };
      const setDown = () => {
        lifted = false;
        dom.classList.remove("table-lifting");
        dropLine.remove();
      };
      handle.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        try {
          handle.setPointerCapture(event.pointerId);
        } catch {}
        lifted = true;
        dom.classList.add("table-lifting");
      });
      handle.addEventListener("pointermove", (event) => {
        if (!lifted) return;
        showLine(event.clientX, event.clientY);
      });
      handle.addEventListener("pointerup", (event) => {
        if (!lifted) return;
        setDown();
        const now = attrsNow();
        if (!now) return;
        const n = editor.state.doc.nodeAt(now.pos);
        const at = measureAt(event.clientX, event.clientY);
        if (!n || !at) return;
        const trx = editor.state.tr.delete(now.pos, now.pos + n.nodeSize);
        const target = trx.mapping.map(at.pos);
        const seat = dropPoint(trx.doc, target, new Slice(Fragment.from(n), 0, 0));
        if (seat === null) return;
        trx.insert(seat, n);
        editor.view.dispatch(trx);
      });
      handle.addEventListener("pointercancel", setDown);
      cluster.appendChild(handle);
      for (const v of VERBS) {
        if (v.divide) {
          const hr = document.createElement("div");
          hr.className = "tabletools-divide";
          cluster.appendChild(hr);
        }
        const b = document.createElement("button");
        b.type = "button";
        if (v.icon) b.appendChild(svgIcon(v.icon, 14));
        else b.textContent = v.label ?? "";
        b.title = tip(v.title);
        b.setAttribute("aria-label", b.title);
        b.setAttribute("data-imgtool", v.hook);
        b.addEventListener("mousedown", (event) => event.preventDefault());
        b.addEventListener("click", () => v.run());
        cluster.appendChild(b);
      }
      rail.appendChild(cluster);
      let mountedSrc: string | null = null;
      const seat = (n: typeof node) => {
        const alt = String(n.attrs.alt ?? "");
        applySize(alt);
        const src = String(n.attrs.src ?? "");
        if (src !== mountedSrc) {
          mountedSrc = src;
          mountMedia(frame, src, baseAlt(alt));
        }
        if (document.activeElement !== caption) {
          caption.textContent = String(n.attrs.title ?? "");
          dom.classList.toggle("caption-open", Boolean(n.attrs.title));
        }
      };
      seat(node);
      dom.append(frame, caption, rail);
      const unwatchGutter = watchGutter(editor, dom);
      return {
        dom,
        ignoreMutation() {
          return true;
        },
        stopEvent(event: Event) {
          const t = event.target as Node;
          return (
            rail.contains(t) ||
            caption.contains(t) ||
            (t instanceof Element && Boolean(t.closest("[data-attachment-retry]")))
          );
        },
        update(next) {
          if (next.type.name !== "image") return false;
          if (next.attrs.src !== node.attrs.src) return false;
          seat(next);
          return true;
        },
        destroy() {
          dropLine.remove();
          unwatchGutter();
        },
      };
    };
  },
});
