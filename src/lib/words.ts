import type { Level, PartOfSpeech, Word } from '../types';

/**
 * Kelime bankası (A1 → C2).
 *
 * Seviye dosyaları `src/data/levels/<SEVİYE>.json` — `scripts/build-wordbank.mjs` üretir.
 * Her seviye ayrı bir parça (chunk) olarak dinamik import() ile yüklenir; böylece ana
 * JS paketi küçük kalır ve dosyalar service worker tarafından çevrimdışı için önbelleğe alınır.
 * Uygulama açılırken `loadWordBank()` beklenir (bkz. main.tsx); sonrasında WORDS / getWord
 * eşzamanlı kullanılabilir. Dışa aktarılan `let` değişkenleri ES modül "canlı bağlantı"
 * olduğundan yükleme sonrası tüm içe aktaranlar güncel değeri görür.
 */

export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export type LevelChoice = Level | 'all';

export const LEVEL_NAMES: Record<Level, string> = {
  A1: 'Başlangıç',
  A2: 'Temel',
  B1: 'Orta',
  B2: 'Orta üstü',
  C1: 'İleri',
  C2: 'Ustalık',
};
export const levelChoiceLabel = (l: LevelChoice) => (l === 'all' ? 'Karışık' : l);
export const isLevel = (v: unknown): v is Level => typeof v === 'string' && (LEVELS as string[]).includes(v);

const loaders = import.meta.glob<unknown>('../data/levels/[ABC][12].json', { import: 'default' });

/** Derleme betiğinin yazdığı kısa alan adları. */
interface Compact {
  w: string;
  i?: string;
  p?: string;
  ps?: string[];
  v?: string[];
  tr?: string;
  en?: string;
  en2?: string;
  ipa?: string;
  syn?: string[];
  ant?: string[];
  r?: number;
  f?: 1;
  t?: string;
  ex?: string;
  et?: string;
  ei?: number;
  sn?: string;
  su?: string;
}

const toId = (w: string) => w.trim().toLowerCase().replace(/\s+/g, '-');

function fromCompact(c: Compact, level: Level): Word | null {
  if (!c || typeof c.w !== 'string' || !c.w.trim()) return null;
  const word = c.w.trim();
  const tatoeba = typeof c.ei === 'number';
  return {
    id: c.i || toId(word),
    word,
    partOfSpeech: (c.p ?? 'noun') as PartOfSpeech,
    posList: c.ps,
    variants: c.v,
    definitionEn: c.en ?? '',
    definitionEn2: c.en2,
    definitionTr: c.tr ?? '',
    exampleSentence: c.ex ?? '',
    exampleTr: c.et,
    sourceName: c.sn ?? (tatoeba ? 'Tatoeba' : 'Wiktionary'),
    sourceUrl: c.su ?? (tatoeba ? `https://tatoeba.org/en/sentences/show/${c.ei}` : `https://en.wiktionary.org/wiki/${encodeURIComponent(word.replace(/ /g, '_'))}`),
    sourceLicense: tatoeba ? 'CC BY 2.0 FR' : c.sn ? undefined : 'CC BY-SA 4.0',
    ipa: (c.ipa ?? '').replace(/^\/|\/$/g, ''),
    synonyms: c.syn ?? [],
    antonyms: c.ant ?? [],
    topic: (c.t ?? 'general').toLowerCase(),
    level,
    featured: c.f === 1,
    rank: c.r,
  };
}

export let WORDS: Word[] = [];
export let WORD_MAP: Map<string, Word> = new Map();
/** Seviyeye göre kelimeler (dosyadaki sırayla: önce küratörlü, sonra sıklık). */
export let WORDS_BY_LEVEL: Record<Level, Word[]> = { A1: [], A2: [], B1: [], B2: [], C1: [], C2: [] };
/** Konular (küratörlü kelimelerin konuları + "general"), Türkçe adına göre sıralı. */
export let TOPICS: string[] = [];
export let USING_SAMPLE = false;
export const getWord = (id: string) => WORD_MAP.get(id);

/** Seçilen seviyedeki (ya da "Karışık" için tüm) kelimeler. */
export const wordsForLevel = (l: LevelChoice): Word[] => (l === 'all' ? WORDS : WORDS_BY_LEVEL[l]);

let loading: Promise<void> | null = null;

/** Tüm seviye dosyalarını paralel yükler (bir kez). */
export function loadWordBank(): Promise<void> {
  loading ??= (async () => {
    const entries = await Promise.all(
      LEVELS.map(async (l) => {
        const key = `../data/levels/${l}.json`;
        const mod = loaders[key] ? await loaders[key]() : [];
        return [l, Array.isArray(mod) ? (mod as Compact[]) : []] as const;
      }),
    );
    const map = new Map<string, Word>();
    const byLevel: Record<Level, Word[]> = { A1: [], A2: [], B1: [], B2: [], C1: [], C2: [] };
    for (const [l, list] of entries) {
      for (const c of list) {
        const w = fromCompact(c, l);
        if (!w || map.has(w.id)) continue;
        map.set(w.id, w);
        byLevel[l].push(w);
      }
    }
    if (map.size === 0) {
      const sample = (await import('../data/dev-sample.json')).default as unknown as Array<Partial<Word>>;
      for (const r of sample) {
        if (!r.word) continue;
        const w = { ...(r as Word), id: r.id || toId(r.word), level: 'B1' as Level, synonyms: r.synonyms ?? [], antonyms: r.antonyms ?? [] };
        map.set(w.id, w);
        byLevel.B1.push(w);
      }
      USING_SAMPLE = true;
    }
    WORDS = LEVELS.flatMap((l) => byLevel[l]);
    WORD_MAP = map;
    WORDS_BY_LEVEL = byLevel;
    TOPICS = [...new Set(WORDS.map((w) => w.topic))].sort((a, b) => topicLabel(a).localeCompare(topicLabel(b), 'tr'));
  })();
  return loading;
}

const POS_LABELS: Record<string, string> = {
  noun: 'isim',
  verb: 'fiil',
  adjective: 'sıfat',
  adverb: 'zarf',
  'phrasal verb': 'deyimsel fiil',
  preposition: 'edat',
  conjunction: 'bağlaç',
  pronoun: 'zamir',
  determiner: 'belirleyici',
  'modal verb': 'yardımcı fiil',
  number: 'sayı',
  interjection: 'ünlem',
  particle: 'edat',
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
