import type { Level, UserWordProgress, Word } from '../types';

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

const LEVEL_ORDER: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** Küratörlü kelimeler: konuları karıştırarak (her konudan sırayla bir tane). */
function interleaveTopics(pool: Word[], rnd: () => number): Word[] {
  const byTopic = new Map<string, Word[]>();
  for (const w of shuffle(pool, rnd)) {
    const list = byTopic.get(w.topic) ?? [];
    list.push(w);
    byTopic.set(w.topic, list);
  }
  const topics = shuffle([...byTopic.keys()].sort(), rnd);
  const out: Word[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const t of topics) {
      const w = byTopic.get(t)!.shift();
      if (w) {
        out.push(w);
        added = true;
      }
    }
  }
  return out;
}

/**
 * Bir seviye içinden `count` kelime: önce küratörlü (featured) kelimeler, sonra sıklık
 * sırası. Çeşitlilik için en sık 2×count adaylık pencereden tohuma bağlı seçilir.
 */
function pickFromLevel(pool: Word[], count: number, rnd: () => number): Word[] {
  if (count <= 0 || pool.length === 0) return [];
  const featured = interleaveTopics(pool.filter((w) => w.featured), rnd);
  const out = featured.slice(0, count);
  if (out.length >= count) return out;
  const rest = pool
    .filter((w) => !w.featured)
    .sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || (a.id < b.id ? -1 : 1));
  const need = count - out.length;
  const window = rest.slice(0, Math.max(need * 2, need + 4));
  const chosen = shuffle(window, rnd).slice(0, need);
  chosen.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
  return [...out, ...chosen];
}

/**
 * Günün kelimelerini seçer: henüz görülmemiş kelimelerden, seçilen seviyeden,
 * tarihe göre deterministik. "Karışık" (all) seçiliyse seviyeler sırayla dönüşümlü gelir.
 */
export function pickWords(
  words: Word[],
  progress: Record<string, UserWordProgress>,
  exclude: Set<string>,
  count: number,
  seed: string,
  level: Level | 'all' = 'B1',
): string[] {
  if (count <= 0) return [];
  const rnd = mulberry32(hashStr(seed));
  const pool = words
    .filter((w) => !progress[w.id] && !exclude.has(w.id) && (level === 'all' || w.level === level))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (level !== 'all') return pickFromLevel(pool, count, rnd).map((w) => w.id);

  // Karışık: her seviyeden yeterince aday al, sonra A1→C2 sırayla birer birer dağıt
  const per = Math.ceil(count / LEVEL_ORDER.length) + 1;
  const queues = LEVEL_ORDER.map((l) => pickFromLevel(pool.filter((w) => w.level === l), per + count, rnd));
  const start = Math.floor(rnd() * LEVEL_ORDER.length);
  const out: string[] = [];
  let added = true;
  while (out.length < count && added) {
    added = false;
    for (let k = 0; k < queues.length && out.length < count; k++) {
      const w = queues[(start + k) % queues.length].shift();
      if (w) {
        out.push(w.id);
        added = true;
      }
    }
  }
  return out;
}
