export function measurable(el: HTMLElement): HTMLElement[] {
  return (Array.from(el.children) as HTMLElement[]).filter(
    (kid) => kid.offsetHeight > 0 || kid.hasAttribute("data-bar-folded"),
  );
}
export function lineWidth(el: HTMLElement, kids: HTMLElement[]): number {
  const style = getComputedStyle(el);
  const gap = parseFloat(style.columnGap) || 0;
  let need = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  kids.forEach((kid, index) => {
    const kidStyle = getComputedStyle(kid);
    need +=
      kid.getBoundingClientRect().width +
      parseFloat(kidStyle.marginLeft) +
      parseFloat(kidStyle.marginRight) +
      (index > 0 ? gap : 0);
  });
  return Math.ceil(need);
}
export function foldSet(kids: HTMLElement[]): Set<HTMLElement> {
  const centers = kids.map((kid) => kid.offsetTop + kid.offsetHeight / 2);
  const base = Math.min(...centers);
  const wrapped = centers.map((c) => c > base + 8);
  const isDiv = (kid: HTMLElement) => kid.hasAttribute("data-bar-div");
  const isPin = (kid: HTMLElement) => kid.hasAttribute("data-bar-pin");
  const fold = new Set<HTMLElement>();
  let i = 0;
  while (i < kids.length) {
    if (isDiv(kids[i]!)) {
      i += 1;
      continue;
    }
    let j = i;
    while (j < kids.length && !isDiv(kids[j]!)) j += 1;
    if (wrapped.slice(i, j).some(Boolean)) {
      for (let x = i; x < j; x++) {
        const kid = kids[x]!;
        if (!isPin(kid)) fold.add(kid);
      }
    }
    i = j;
  }
  kids.forEach((kid, idx) => {
    if (!isDiv(kid)) return;
    const shown = (k: HTMLElement) => !isDiv(k) && !fold.has(k);
    if (!kids.slice(0, idx).some(shown) || !kids.slice(idx + 1).some(shown) || wrapped[idx]) {
      fold.add(kid);
    }
  });
  return fold;
}
