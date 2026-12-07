/**
 * Konuşma tanıma (Web Speech API) + söylenen cümleyi hedef cümleyle
 * kelime kelime karşılaştırma (LCS hizalaması).
 */

/* ---- Minimal tip tanımları (lib.dom'da her ortamda yok) ---- */
interface SRAlternative { transcript: string; confidence: number }
interface SRResult { isFinal: boolean; length: number; [i: number]: SRAlternative }
interface SRResultList { length: number; [i: number]: SRResult }
export interface SREvent { resultIndex: number; results: SRResultList }
export interface SRErrorEvent { error: string; message?: string }
export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type SRCtor = new () => SpeechRecognitionLike;

export function getRecognitionCtor(): SRCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const recognitionSupported = () => getRecognitionCtor() !== null;

export function recognitionErrorText(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Mikrofon izni verilmedi. Tarayıcı ya da telefon ayarlarından bu siteye mikrofon izni verip tekrar dene.';
    case 'no-speech':
      return 'Ses algılanmadı. Telefonu biraz daha yakın tutup tekrar dene.';
    case 'audio-capture':
      return 'Mikrofona ulaşılamadı. Başka bir uygulama mikrofonu kullanıyor olabilir.';
    case 'network':
      return 'Tarayıcının konuşma tanıma servisine ulaşılamadı (bazı tarayıcılar bunun için internet bağlantısı ister).';
    case 'language-not-supported':
      return 'Bu cihaz seçilen İngilizce aksanı için konuşma tanımayı desteklemiyor. Ayarlardan diğer aksanı dene.';
    case 'aborted':
      return '';
    default:
      return 'Konuşma tanıma beklenmedik şekilde durdu. Tekrar dene.';
  }
}

/* ---- Karşılaştırma ---- */

const NUM_WORDS: Record<string, string> = {
  '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five',
  '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten',
};

export function normalizeToken(t: string): string {
  let s = t.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^\p{L}\p{N}']+/gu, '');
  s = s.replace(/^'+|'+$/g, '');
  return NUM_WORDS[s] ?? s;
}

export function tokenize(text: string): string[] {
  return text
    .replace(/[—–-]+/g, ' ')
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);
}

export interface CompareToken {
  /** Hedef cümledeki orijinal yazım (noktalama dahil) */
  display: string;
  matched: boolean;
}

export interface CompareResult {
  tokens: CompareToken[];
  matched: number;
  total: number;
  extra: string[]; // söylenip hedefte olmayan kelimeler
  percent: number;
}

/** İki kelime dizisinin en uzun ortak alt dizisi (LCS) — eşleşen indeks çiftleri. */
export function lcsPairs(a: string[], b: string[]): Array<[number, number]> {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = tokensEqual(a[i], b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const pairs: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (tokensEqual(a[i], b[j])) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

/** Küçük farkları (çoğul -s, kısaltmalar) hoş görür. */
export function tokensEqual(a: string, b: string): boolean {
  if (a === b) return true;
  const strip = (s: string) => s.replace(/'s$|s'$|'$/, '').replace(/s$/, '');
  return strip(a) === strip(b) && strip(a).length > 2;
}

export function compareSentence(expected: string, spoken: string): CompareResult {
  const rawTokens = expected.replace(/[—–]+/g, ' ').split(/\s+/).filter(Boolean);
  const display: string[] = [];
  const exp: string[] = [];
  for (const t of rawTokens) {
    const parts = t.split(/-/).length > 1 && /\p{L}-\p{L}/u.test(t) ? t.split('-') : [t];
    for (const p of parts) {
      const n = normalizeToken(p);
      if (!n) continue;
      display.push(parts.length > 1 ? p : t);
      exp.push(n);
    }
  }
  const got = tokenize(spoken);
  const pairs = lcsPairs(exp, got);
  const matchedIdx = new Set(pairs.map(([i]) => i));
  const usedSpoken = new Set(pairs.map(([, j]) => j));
  const tokens = exp.map((_, i) => ({ display: display[i], matched: matchedIdx.has(i) }));
  const total = exp.length;
  const matched = matchedIdx.size;
  return {
    tokens,
    matched,
    total,
    extra: got.filter((_, j) => !usedSpoken.has(j)),
    percent: total ? Math.round((matched / total) * 100) : 0,
  };
}
