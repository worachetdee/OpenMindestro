export const MASONRY_MIN_COLUMN = 240;
export const MASONRY_GAP = 12;
export function masonryColumns(width: number, min = MASONRY_MIN_COLUMN, gap = MASONRY_GAP): number {
  return Math.max(1, Math.floor((width + gap) / (min + gap)));
}
export function masonryPlace(
  heights: readonly number[],
  columns: number,
  gap = MASONRY_GAP,
): {
  places: {
    column: number;
    top: number;
  }[];
  height: number;
} {
  const bottoms = new Array<number>(Math.max(1, columns)).fill(0);
  const places = heights.map((height) => {
    let column = 0;
    let top = bottoms[0] ?? 0;
    bottoms.forEach((bottom, k) => {
      if (bottom < top - 0.5) {
        column = k;
        top = bottom;
      }
    });
    bottoms[column] = top + height + gap;
    return { column, top };
  });
  return { places, height: heights.length ? Math.max(...bottoms) - gap : 0 };
}
