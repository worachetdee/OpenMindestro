import type { Editor } from "@tiptap/core";
import { PIXEL_ICONS, type PixelIconName } from "@/lib/pixelicons";
export function svgIcon(name: PixelIconName, size: number): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  for (const d of PIXEL_ICONS[name]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  return svg;
}
export function watchGutter(editor: Editor, dom: HTMLElement): () => void {
  const place = () => {
    const column = editor.view.dom.getBoundingClientRect();
    const host = editor.view.dom.closest(".overflow-y-auto") ?? document.body;
    const room = host.getBoundingClientRect().right - column.right;
    dom.classList.toggle("gutterless", room < 52);
  };
  const ro = new ResizeObserver(place);
  ro.observe(editor.view.dom);
  place();
  return () => ro.disconnect();
}
