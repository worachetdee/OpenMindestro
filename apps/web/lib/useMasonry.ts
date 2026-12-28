"use client";
import { useLayoutEffect, type RefObject } from "react";
import { MASONRY_GAP, masonryColumns, masonryPlace } from "@/lib/masonry";
export function useMasonry(ref: RefObject<HTMLElement | null>, on: boolean) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || !on) return;
    const tiles = () =>
      [...box.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
    let frame = 0;
    let width = -1;
    const place = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      width = box.clientWidth;
      const columns = masonryColumns(width);
      const column = (width - MASONRY_GAP * (columns - 1)) / columns;
      box.style.setProperty("--masonry-column", `${column}px`);
      const items = tiles();
      const { places, height } = masonryPlace(
        items.map((item) => item.getBoundingClientRect().height),
        columns,
      );
      items.forEach((item, index) => {
        const place = places[index];
        if (place)
          item.style.transform = `translate(${place.column * (column + MASONRY_GAP)}px, ${place.top}px)`;
      });
      box.style.height = `${height}px`;
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    const resize = new ResizeObserver((entries) => {
      if (entries.some((entry) => entry.target !== box || box.clientWidth !== width)) soon();
    });
    resize.observe(box);
    for (const item of tiles()) resize.observe(item);
    const mutation = new MutationObserver((records) => {
      for (const record of records) {
        record.removedNodes.forEach((node) => node instanceof Element && resize.unobserve(node));
        record.addedNodes.forEach((node) => node instanceof Element && resize.observe(node));
      }
      place();
    });
    mutation.observe(box, { childList: true });
    place();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutation.disconnect();
      box.style.removeProperty("--masonry-column");
      box.style.height = "";
      for (const item of tiles()) item.style.transform = "";
    };
  }, [ref, on]);
}
