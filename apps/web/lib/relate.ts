import { lexicalTokens } from "@/lib/lexical";
export interface Relatedness {
  sim: (a: string, b: string) => number;
  order: (ids: string[]) => string[];
  topPairs: (
    minSim: number,
    limit: number,
  ) => {
    a: string;
    b: string;
    score: number;
  }[];
  explain?: (a: string, b: string, k?: number) => string[];
}
type Pair = {
  a: string;
  b: string;
  score: number;
  ordinal: number;
};
function strongestPairs(
  docs: {
    id: string;
  }[],
  sim: Relatedness["sim"],
  minSim: number,
  limit: number,
) {
  const count = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
  if (!count) return [];
  const heap: Pair[] = [];
  const worse = (a: Pair, b: Pair) =>
    a.score < b.score || (a.score === b.score && a.ordinal > b.ordinal);
  let ordinal = 0;
  for (let i = 0; i < docs.length; i++) {
    for (let j = i + 1; j < docs.length; j++, ordinal++) {
      const score = sim(docs[i]!.id, docs[j]!.id);
      if (score < minSim) continue;
      const pair = { a: docs[i]!.id, b: docs[j]!.id, score, ordinal };
      if (heap.length < count) {
        heap.push(pair);
        let k = heap.length - 1;
        while (k > 0) {
          const parent = (k - 1) >> 1;
          if (!worse(heap[k]!, heap[parent]!)) break;
          [heap[k], heap[parent]] = [heap[parent]!, heap[k]!];
          k = parent;
        }
      } else if (worse(heap[0]!, pair)) {
        heap[0] = pair;
        let k = 0;
        while (2 * k + 1 < heap.length) {
          let child = 2 * k + 1;
          if (child + 1 < heap.length && worse(heap[child + 1]!, heap[child]!)) child++;
          if (!worse(heap[child]!, heap[k]!)) break;
          [heap[k], heap[child]] = [heap[child]!, heap[k]!];
          k = child;
        }
      }
    }
  }
  return heap
    .sort((a, b) => b.score - a.score || a.ordinal - b.ordinal)
    .map(({ a, b, score }) => ({ a, b, score }));
}
export function buildRelatedness(
  docs: {
    id: string;
    text: string;
  }[],
): Relatedness {
  const tf = new Map<string, Map<string, number>>();
  const df = new Map<string, number>();
  for (const doc of docs) {
    const counts = new Map<string, number>();
    for (const token of lexicalTokens(doc.text)) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    tf.set(doc.id, counts);
    for (const token of counts.keys()) df.set(token, (df.get(token) ?? 0) + 1);
  }
  const n = Math.max(docs.length, 1);
  const vectors = new Map<string, Map<string, number>>();
  for (const doc of docs) {
    const counts = tf.get(doc.id) ?? new Map<string, number>();
    const vec = new Map<string, number>();
    let normSq = 0;
    for (const [token, count] of counts) {
      const weight = (1 + Math.log(count)) * Math.log(1 + n / (df.get(token) ?? 1));
      vec.set(token, weight);
      normSq += weight * weight;
    }
    const norm = Math.sqrt(normSq) || 1;
    for (const [token, weight] of vec) vec.set(token, weight / norm);
    vectors.set(doc.id, vec);
  }
  const sim = (a: string, b: string): number => {
    if (a === b) return 1;
    const va = vectors.get(a);
    const vb = vectors.get(b);
    if (!va || !vb) return 0;
    const [small, large] = va.size <= vb.size ? [va, vb] : [vb, va];
    let dot = 0;
    for (const [token, weight] of small) {
      const other = large.get(token);
      if (other) dot += weight * other;
    }
    return dot;
  };
  const order = (ids: string[]): string[] => {
    if (ids.length <= 2) return [...ids];
    const remaining = new Set(ids);
    const first = ids[0]!;
    remaining.delete(first);
    const ring = [first];
    while (remaining.size > 0) {
      const last = ring[ring.length - 1]!;
      let best: string | null = null;
      let bestScore = -1;
      for (const candidate of remaining) {
        const score = sim(last, candidate);
        if (score > bestScore) {
          bestScore = score;
          best = candidate;
        }
      }
      ring.push(best!);
      remaining.delete(best!);
    }
    return ring;
  };
  const topPairs = (minSim: number, limit: number) => {
    return strongestPairs(docs, sim, minSim, limit);
  };
  const explain = (a: string, b: string, k = 3): string[] => {
    const va = vectors.get(a);
    const vb = vectors.get(b);
    if (!va || !vb) return [];
    const shared: {
      token: string;
      weight: number;
    }[] = [];
    const [small, large] = va.size <= vb.size ? [va, vb] : [vb, va];
    for (const [token, weight] of small) {
      const other = large.get(token);
      if (other) shared.push({ token, weight: Math.min(weight, other) });
    }
    return shared
      .sort((x, y) => y.weight - x.weight)
      .slice(0, k)
      .map((s) => s.token);
  };
  return { sim, order, topPairs, explain };
}
