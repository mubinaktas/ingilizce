import type { PartOfSpeech, Word } from '../types';
import devSample from '../data/dev-sample.json';

/**
 * Kelime bankası: src/data/words-*.json dosyalarının tamamı derleme sırasında
 * paketlenir, birleştirilir ve id'ye göre tekilleştirilir. Hiç dosya yoksa
 * (geliştirme sırasında) küçük bir örnek set kullanılır.
 */
const modules = import.meta.glob<unknown>('../data/words-*.json', { eager: true, import: 'default' });

function asArray(mod: unknown): unknown[] {
  if (Array.isArray(mod)) return mod;
  if (mod && typeof mod === 'object' && Array.isArray((mod as { words?: unknown }).words)) {
    return (mod as { words: unknown[] }).words;
  }
  return [];
}

function normalizeWord(raw: unknown): Word | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Word>;
  if (!r.word || typeof r.word !== 'string') return null;
  const word = r.word.trim();
  const id = (r.id && String(r.id).trim()) || word.toLowerCase().replace(/\s+/g, '-');
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) as string[] : []);
  return {
    id,
    word,
    partOfSpeech: (r.partOfSpeech ?? 'noun') as PartOfSpeech,
    definitionEn: r.definitionEn ?? '',
    definitionTr: r.definitionTr ?? '',
    exampleSentence: r.exampleSentence ?? '',
    sourceName: r.sourceName ?? '',
    sourceUrl: r.sourceUrl ?? '',
    ipa: (r.ipa ?? '').replace(/^\/|\/$/g, ''),
    synonyms: arr(r.synonyms),
    antonyms: arr(r.antonyms),
    topic: (r.topic ?? 'everyday').toLowerCase(),
    level: 'B1',
  };
}

function build(): { words: Word[]; isSample: boolean } {
  const map = new Map<string, Word>();
  for (const key of Object.keys(modules).sort()) {
    for (const raw of asArray(modules[key])) {
      const w = normalizeWord(raw);
      if (w && !map.has(w.id)) map.set(w.id, w);
    }
  }
  if (map.size === 0) {
    for (const raw of devSample as unknown[]) {
      const w = normalizeWord(raw);
      if (w) map.set(w.id, w);
    }
    return { words: [...map.values()], isSample: true };
  }
  return { words: [...map.values()], isSample: false };
}

const built = build();
export const WORDS: Word[] = built.words;
export const USING_SAMPLE = built.isSample;
export const WORD_MAP: Map<string, Word> = new Map(WORDS.map((w) => [w.id, w]));
export const getWord = (id: string) => WORD_MAP.get(id);


const POS_LABELS: Record<string, string> = {
  noun: 'isim',
  verb: 'fiil',
  adjective: 'sıfat',
  adverb: 'zarf',
  'phrasal verb': 'deyimsel fiil',
  preposition: 'edat',
  conjunction: 'bağlaç',
};
export const posLabel = (p: string) => POS_LABELS[p] ?? p;

const TOPIC_LABELS: Record<string, string> = {
  work: 'İş hayatı',
  business: 'Ekonomi & iş',
  economy: 'Ekonomi',
  environment: 'Çevre',
  technology: 'Teknoloji',
  health: 'Sağlık',
  society: 'Toplum',
  education: 'Eğitim',
  everyday: 'Günlük hayat',
  science: 'Bilim',
  politics: 'Siyaset',
  culture: 'Kültür',
  travel: 'Seyahat',
  media: 'Medya',
  sport: 'Spor',
  sports: 'Spor',
  food: 'Yemek',
  money: 'Para',
  communication: 'İletişim',
  emotions: 'Duygular',
  feelings: 'Duygular',
  relationships: 'İlişkiler',
  law: 'Hukuk',
  crime: 'Suç & hukuk',
  history: 'Tarih',
  nature: 'Doğa',
  general: 'Genel',
  personality: 'Kişilik',
  thinking: 'Düşünme & fikir',
  linking: 'Bağlaçlar & geçişler',
};
export function topicLabel(t: string): string {
  return TOPIC_LABELS[t] ?? t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);
}

/** Bankadaki konular, Türkçe adına göre sıralı. */
export const TOPICS: string[] = [...new Set(WORDS.map((w) => w.topic))].sort((a, b) =>
  topicLabel(a).localeCompare(topicLabel(b), 'tr'),
);

/* ---------- Cümlede kelimeyi bulma (çekimli halleriyle) ---------- */

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function stemPattern(token: string): string {
  const t = token.toLowerCase();
  let stem = t;
  if (t.length > 4 && /(e|y)$/.test(t)) stem = t.slice(0, -1);
  else if (t.length > 5 && /ie$/.test(t)) stem = t.slice(0, -2);
  // "stop" → "stopped": izin ver, son ünsüz tekrar edebilir
  const doubled = /[bcdfgklmnprstvz]$/.test(stem) && stem.length <= 6 ? `${escapeRe(stem)}${stem.slice(-1)}?` : escapeRe(stem);
  return `${doubled}[\\p{L}'’-]*`;
}

/** Kelimeyi (ve basit çekimlerini) bulan, büyük/küçük harf duyarsız bir RegExp. */
export function wordRegex(word: string, flags = 'giu'): RegExp {
  const tokens = word.trim().split(/\s+/).filter(Boolean);
  const parts = tokens.map((t, i) => (i === 0 || tokens.length === 1 ? stemPattern(t) : escapeRe(t.toLowerCase())));
  // Deyimsel fiillerde araya 0-3 kelime girebilir: "figure it out"
  const joined = parts.join(String.raw`(?:\s+[\p{L}'’-]+){0,3}?\s+`);
  return new RegExp(String.raw`(?<![\p{L}])${joined}(?![\p{L}])`, flags);
}

export function containsWord(text: string, word: string): boolean {
  return wordRegex(word, 'iu').test(text);
}

export interface TextPart {
  text: string;
  hit: boolean;
}

export function splitHighlight(text: string, word: string): TextPart[] {
  const re = wordRegex(word);
  const out: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: text.slice(last, i), hit: false });
    out.push({ text: m[0], hit: true });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false });
  return out;
}
