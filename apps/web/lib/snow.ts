export const GRAIN = 4;
export const LEDGE_CAP = 9;
export const FLOOR_CAP = 6;
export type Point = {
  x: number;
  y: number;
};
export type Bank = Point & {
  width: number;
  depth: Uint8Array;
  sheltered: Uint8Array;
  fresh: boolean;
  floor: boolean;
};
export type Flake = Point & {
  speed: number;
  drift: number;
  phase: number;
  radius: number;
};
export type Powder = Point & {
  vx: number;
  vy: number;
  amount: number;
  source: Bank;
};
export type Spill = (source: Bank, x: number, amount: number, impulse: number) => void;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
export function snowBank(x: number, y: number, width: number, previous?: Bank, floor = false): Bank {
  const count = Math.max(0, Math.floor(width / GRAIN));
  if (previous?.depth.length === count) {
    Object.assign(previous, { x, y, width });
    return previous;
  }
  const depth = new Uint8Array(count);
  if (previous) {
    depth.set(previous.depth.subarray(0, count));
    return Object.assign(previous, { x, y, width, depth, sheltered: new Uint8Array(count) });
  }
  if (!floor) {
    for (let i = 0; i < count; i++) {
      const t = i + y * 0.15 + x * 0.09;
      depth[i] = Math.max(0, Math.round(1.9 + Math.sin(t / 6) + Math.sin(t / 2.3) + Math.cos(t * 1.8)));
    }
  }
  return { x, y, width, depth, sheltered: new Uint8Array(count), fresh: true, floor };
}
export function shelter(
  banks: readonly Bank[],
  sky: Float32Array,
  covers: readonly {
    x: number;
    right: number;
    y: number;
  }[] = [],
) {
  sky.fill(Infinity);
  for (const cover of covers) {
    const end = Math.min(cover.right, sky.length);
    for (let x = Math.max(0, cover.x); x < end; x++) {
      if (cover.y < sky[x]!) sky[x] = cover.y;
    }
  }
  for (const bank of banks) {
    if (bank.floor) continue;
    const end = Math.min(sky.length, bank.x + bank.width);
    for (let x = Math.max(0, bank.x); x < end; x++) {
      if (bank.y < sky[x]!) sky[x] = bank.y;
    }
  }
  for (const bank of banks) {
    for (let i = 0; i < bank.depth.length; i++) {
      const x = bank.x + (i + 0.5) * GRAIN;
      const blocked = x < 0 || x >= sky.length || sky[x]! < bank.y;
      bank.sheltered[i] = Number(blocked);
      if (blocked && bank.fresh) bank.depth[i] = 0;
    }
    bank.fresh = false;
  }
}
export function flake(width: number, height: number, initial = false, random = Math.random): Flake {
  const size = random();
  return {
    x: random() * width,
    y: initial ? random() * height : -5,
    speed: 24 + size * 39,
    drift: 4 + random() * 13,
    phase: random() * 2 * Math.PI,
    radius: 0.65 + size * 1.3,
  };
}
function land(x: number, last: number, y: number, banks: readonly Bank[], loose?: Powder) {
  let target: Bank | undefined,
    index = -1,
    nearest = Infinity;
  for (const bank of banks) {
    if (
      bank === loose?.source ||
      bank.y < last ||
      bank.y > y + LEDGE_CAP ||
      x < bank.x ||
      x >= bank.x + bank.width
    )
      continue;
    const i = Math.floor((x - bank.x) / GRAIN);
    if (i >= bank.depth.length || (!loose && bank.sheltered[i])) continue;
    const edge = bank.y - bank.depth[i]!;
    if (edge <= y && edge < nearest) {
      target = bank;
      index = i;
      nearest = edge;
    }
  }
  if (!target) return false;
  const cap = target.floor ? FLOOR_CAP : LEDGE_CAP;
  const depth = target.depth;
  if (loose) {
    depth[index] = Math.min(cap, depth[index]! + loose.amount);
  } else {
    for (let i = Math.max(index - 1, 0); i <= Math.min(index + 1, depth.length - 1); i++) {
      if (!target.sheltered[i]) depth[i] = Math.min(cap, depth[i]! + (i === index ? 2 : 1));
    }
  }
  return true;
}
export function fall(
  p: Flake,
  dt: number,
  time: number,
  width: number,
  height: number,
  banks: readonly Bank[],
) {
  const last = p.y;
  p.y += dt * p.speed;
  p.x += dt * (p.drift * Math.sin(time * 0.95 + p.phase) + 8 * Math.sin(time * 0.33));
  if (p.x > width + 4) p.x = -4;
  if (p.x < -4) p.x = width + 4;
  return land(p.x, last, p.y, banks) || p.y > height + 4;
}
export function powder(
  x: number,
  y: number,
  amount: number,
  impulse: number,
  source: Bank,
  random = Math.random,
): Powder {
  return {
    x,
    y,
    amount,
    source,
    vx: clamp(impulse, -148, 148) + (random() - 0.5) * 48,
    vy: 26 + random() * 62,
  };
}
export function drop(p: Powder, dt: number, width: number, height: number, banks: readonly Bank[]) {
  const last = p.y;
  p.vy = Math.min(750, p.vy + 980 * dt);
  p.vx *= Math.exp(-2.8 * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  return p.x < 0 || p.x >= width || land(p.x, last, p.y, banks, p) || p.y > height + 4;
}
export function dislodge(
  bank: Bank,
  x: number,
  y: number,
  width: number,
  dt: number,
  spill: Spill,
  random = Math.random,
) {
  const dx = x - bank.x,
    dy = y - bank.y;
  const distance = Math.hypot(dx, dy);
  const speed = distance / Math.max(dt, 1 / 60);
  const shake = clamp((speed - 190) / 600, 0, 1) * Math.min(0.65, distance / 90);
  const count = Math.floor(width / GRAIN);
  if (!shake && count >= bank.depth.length) return;
  for (let i = 0; i < bank.depth.length; i++) {
    const n = bank.depth[i]!;
    if (!n) continue;
    const trailing = dx > 0 ? 1 - i / bank.depth.length : i / bank.depth.length;
    const lost = i >= count;
    if (!lost && random() > shake * (0.5 + trailing)) continue;
    const amount = lost ? n : Math.ceil(n * (0.35 + random() * 0.55));
    bank.depth[i] = n - amount;
    spill(bank, bank.x + (i + 0.5) * GRAIN, amount, dx * 2);
  }
}
function strokeDistance(start: Point, end: Point, x: number, y: number) {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const d2 = dx * dx + dy * dy;
  const t = d2 ? clamp(((x - start.x) * dx + (y - start.y) * dy) / d2, 0, 1) : 0;
  return Math.hypot(x - start.x - t * dx, y - start.y - t * dy);
}
export function brush(
  banks: readonly Bank[],
  start: Point,
  end: Point,
  radius: number,
  spill?: Spill,
  impulse = 0,
) {
  let changed = false;
  for (const bank of banks) {
    if (
      bank.y < Math.min(start.y, end.y) - radius ||
      bank.y > Math.max(start.y, end.y) + radius + LEDGE_CAP
    )
      continue;
    const from = Math.max(0, Math.floor((Math.min(start.x, end.x) - radius - bank.x) / GRAIN));
    const to = Math.min(
      bank.depth.length,
      Math.ceil((Math.max(start.x, end.x) + radius - bank.x) / GRAIN),
    );
    for (let i = from; i < to; i++) {
      const n = bank.depth[i]!;
      if (!n) continue;
      const x = bank.x + (i + 0.5) * GRAIN;
      const distance = strokeDistance(start, end, x, bank.y - n * 0.5);
      if (distance >= radius) continue;
      const remaining = Math.floor(n * Math.max(0, (distance / radius - 0.78) / 0.22));
      bank.depth[i] = remaining;
      if (!bank.floor) spill?.(bank, x, n - remaining, impulse);
      changed = true;
    }
  }
  return changed;
}
