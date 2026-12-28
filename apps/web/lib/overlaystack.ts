export type OverlayLayer = {
  panel: HTMLElement;
  level: number;
  modal: boolean;
};
const layers: OverlayLayer[] = [];
export function topOverlay() {
  return layers.reduce<OverlayLayer | undefined>(
    (top, layer) => (!top || layer.level >= top.level ? layer : top),
    undefined,
  );
}
export function topModal() {
  return layers
    .filter((layer) => layer.modal)
    .reduce<
      OverlayLayer | undefined
    >((top, layer) => (!top || layer.level >= top.level ? layer : top), undefined);
}
export function registerOverlay(panel: HTMLElement, level: number, modal = false) {
  const layer = { panel, modal, level };
  layers.push(layer);
  return layer;
}
export function unregisterOverlay(layer: OverlayLayer) {
  const index = layers.indexOf(layer);
  if (index >= 0) layers.splice(index, 1);
}
export function dialogOwnsTarget(dialog: OverlayLayer, target: Node | null) {
  return Boolean(
    target && layers.some((layer) => layer.level >= dialog.level && layer.panel.contains(target)),
  );
}
