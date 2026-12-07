import type { UserWordProgress, Word } from '../types';

/** FNV-1a: metinden 32 bit tohum. */
export function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Günün kelimelerini seçer: henüz görülmemiş kelimelerden, konuları
 * karıştırarak (her konudan sırayla bir tane), tarihe göre deterministik.
 */
export function pickWords(
  words: Word[],
  progress: Record<string, UserWordProgress>,
  exclude: Set<string>,
  count: number,
  seed: string,
): string[] {
  if (count <= 0) return [];
  const rnd = mulberry32(hashStr(seed));
  const pool = words
    .filter((w) => !progress[w.id] && !exclude.has(w.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const byTopic = new Map<string, Word[]>();
  for (const w of shuffle(pool, rnd)) {
    const list = byTopic.get(w.topic) ?? [];
    list.push(w);
    byTopic.set(w.topic, list);
  }
  const topics = shuffle([...byTopic.keys()].sort(), rnd);
  const out: string[] = [];
  while (out.length < count) {
    let added = false;
    for (const t of topics) {
      const list = byTopic.get(t)!;
      const w = list.shift();
      if (w) {
        out.push(w.id);
        added = true;
        if (out.length >= count) break;
      }
    }
    if (!added) break;
  }
  return out;
}
