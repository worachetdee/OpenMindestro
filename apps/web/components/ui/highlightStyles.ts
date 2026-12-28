export const HIGHLIGHT = {
  motion: "ui-highlight",
  group: "ui-highlight-group",
  slot: "ui-highlight-slot",
  selected: "ui-highlight-selected",
  row: (selected = false) =>
    `ui-highlight ${selected ? "ui-highlight-selected bg-spot" : "hover:bg-spot"}`,
} as const;
