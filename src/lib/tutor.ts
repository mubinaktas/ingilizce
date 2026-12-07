import { useSyncExternalStore } from 'react';

/**
 * Yapay zeka konuşma partneri (Google Gemini API, ücretsiz katman).
 *
 * - API anahtarı YALNIZCA bu cihazın localStorage'ında, ana kayıttan ayrı bir
 *   anahtarda tutulur; yedek dosyasına (dışa aktarma) girmez.
 * - İstekler doğrudan tarayıcıdan generativelanguage.googleapis.com'a gider
 *   (CORS açık); arada bizim sunucumuz yok.
 * - Ses kaydı (WAV, base64) + konuşma geçmişi gönderilir; model katı JSON döner.
 */

/* ======================= Ayarlar (cihaza özel) ======================= */

export const AI_KEY = 'kelime-defteri-ai';
export const SESSIONS_KEY = 'kelime-defteri-konusma';
export const MAX_SESSIONS = 20;

export type CorrectionStyle = 'instant' | 'summary';

export interface AiSettings {
  apiKey: string;
  model: string;
  style: CorrectionStyle;
  speakReplies: boolean;
  showTranslation: boolean;
}

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export const MODEL_OPTIONS: Array<{ id: string; label: string; note: string }> = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', note: 'Önerilen · hızlı, ücretsiz günlük kotası yüksek' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', note: 'Yedek · kota dolarsa bunu dene' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', note: 'Daha ayrıntılı geri bildirim · ücretsiz kotası daha düşük' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', note: 'En akıllı · ücretsiz kotası çok düşük (günde ~20 istek)' },
];

const DEFAULT_AI: AiSettings = {
  apiKey: '',
  model: DEFAULT_MODEL,
  style: 'instant',
  speakReplies: true,
  showTranslation: false,
};

function loadAi(): AiSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(AI_KEY) || '{}') as Partial<AiSettings>;
    const s = { ...DEFAULT_AI, ...raw };
    if (s.style !== 'instant' && s.style !== 'summary') s.style = 'instant';
    if (typeof s.model !== 'string' || !s.model.trim()) s.model = DEFAULT_MODEL;
    if (typeof s.apiKey !== 'string') s.apiKey = '';
    return s;
  } catch {
    return { ...DEFAULT_AI };
  }
}

let ai: AiSettings = typeof localStorage !== 'undefined' ? loadAi() : { ...DEFAULT_AI };
const aiListeners = new Set<() => void>();

export function getAi(): AiSettings {
  return ai;
}

export function updateAi(patch: Partial<AiSettings>) {
  ai = { ...ai, ...patch };
  try {
    localStorage.setItem(AI_KEY, JSON.stringify(ai));
  } catch {
    /* depolama dolu olabilir */
  }
  aiListeners.forEach((l) => l());
}

export function useAi(): AiSettings {
  return useSyncExternalStore(
    (l) => {
      aiListeners.add(l);
      return () => aiListeners.delete(l);
    },
    () => ai,
  );
}

/* ======================= Senaryolar ======================= */

export interface Scenario {
  id: string;
  title: string;
  desc: string;
  role: string; // modele verilen rol
  opener: string; // ilk replik (istek harcamamak için yerelde)
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'free',
    title: 'Serbest sohbet',
    desc: 'Günün, hobilerin, planların… ne istersen.',
    role: 'a friendly English-speaking friend having a relaxed everyday chat',
    opener: "Hi! It's nice to talk to you. How has your day been so far?",
  },
  {
    id: 'interview',
    title: 'İş görüşmesi',
    desc: 'Kendini tanıt, deneyimlerini anlat, sorulara cevap ver.',
    role: 'a polite but professional interviewer at a mid-sized international company interviewing the learner for a job they want',
    opener: 'Good morning, and thank you for coming in today. Could you start by telling me a little about yourself?',
  },
  {
    id: 'cafe',
    title: 'Kafede sipariş',
    desc: 'İçecek ve yiyecek sipariş et, soru sor, ödeme yap.',
    role: 'a friendly barista at a busy London café called Bean & Leaf; the learner is the customer',
    opener: 'Hi there, welcome to Bean & Leaf! What can I get for you today?',
  },
  {
    id: 'travel',
    title: 'Seyahat',
    desc: 'Havalimanı, otel, yol tarifi, bilet alma.',
    role: 'a helpful hotel receptionist in Edinburgh; the learner is a guest who has just arrived (you may also act as other travel staff if the learner changes the situation)',
    opener: "Good evening and welcome! Do you have a reservation with us?",
  },
  {
    id: 'uni',
    title: 'Üniversite / ders',
    desc: 'Hocayla ya da sınıf arkadaşıyla ödev, sınav, proje konuşması.',
    role: 'a friendly classmate at an English-speaking university talking about lessons, assignments and exams',
    opener: "Hey! Have you started the assignment for next week yet? I'm a bit lost, to be honest.",
  },
  {
    id: 'daily',
    title: 'Günlük hayat',
    desc: 'Komşu, market, doktor randevusu, telefon görüşmesi.',
    role: 'a friendly neighbour who meets the learner in the building; talk about everyday life, errands and small problems',
    opener: "Oh, hello! I haven't seen you for a while. What have you been up to?",
  },
  {
    id: 'words',
    title: 'Bugünün kelimeleriyle',
    desc: 'Bugün öğrendiğin kelimeleri kullanmanı sağlayan bir sohbet.',
    role: "a friendly conversation partner who steers the chat so that the learner naturally needs to use today's target words",
    opener: "Let's practise your new words! I'll ask you some questions, and try to use as many of them as you can. Ready? First question: what did you do this morning?",
  },
];

export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];

/* ======================= Veri tipleri ======================= */

export type CorrectionType = 'grammar' | 'vocabulary' | 'word-order' | 'naturalness';
export type Severity = 'low' | 'medium' | 'high';

export interface Correction {
  original: string;
  corrected: string;
  explanationTr: string;
  type: CorrectionType;
}

export interface PronIssue {
  word: string;
  issueTr: string;
  tip: string;
  ipa: string;
  severity: Severity;
}

export interface Scores {
  fluency: number;
  grammar: number;
  pronunciation: number;
}

export interface TurnAnalysis {
  transcript: string;
  reply: string;
  replyTr: string;
  betterVersion: string;
  corrections: Correction[];
  pronunciation: PronIssue[];
  feedbackTr: string;
  scores: Scores;
  usedTargetWords: string[];
}

export interface TutorTurn {
  id: string;
  role: 'user' | 'partner';
  text: string;
  at: number;
  input?: 'voice' | 'text';
  /** Yalnızca kullanıcı turlarında: modelin bu tura ilişkin değerlendirmesi */
  analysis?: Omit<TurnAnalysis, 'reply' | 'replyTr'>;
  /** Partner turlarında: Türkçe çeviri */
  tr?: string;
}

export interface TutorSession {
  id: string;
  scenarioId: string;
  startedAt: number;
  endedAt?: number;
  targetWords: string[]; // kelimeler (İngilizce yazımlarıyla)
  turns: TutorTurn[];
  model: string;
}

export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/* ======================= Oturum geçmişi ======================= */

function loadSessions(): TutorSession[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SESSIONS_KEY) || '[]');
    return Array.isArray(raw) ? (raw as TutorSession[]).filter((s) => s && typeof s.id === 'string' && Array.isArray(s.turns)) : [];
  } catch {
    return [];
  }
}

let sessions: TutorSession[] = typeof localStorage !== 'undefined' ? loadSessions() : [];
const sessListeners = new Set<() => void>();

function persistSessions() {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  } catch {
    // Yer kalmadıysa en eski yarısını at ve tekrar dene.
    sessions = sessions.slice(0, Math.max(1, Math.floor(sessions.length / 2)));
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    } catch {
      /* yok say */
    }
  }
  sessListeners.forEach((l) => l());
}

export function useSessions(): TutorSession[] {
  return useSyncExternalStore(
    (l) => {
      sessListeners.add(l);
      return () => sessListeners.delete(l);
    },
    () => sessions,
  );
}

export const getSession = (id: string) => sessions.find((s) => s.id === id);

export function saveSession(s: TutorSession) {
  const rest = sessions.filter((x) => x.id !== s.id);
  sessions = [s, ...rest].sort((a, b) => b.startedAt - a.startedAt).slice(0, MAX_SESSIONS);
  persistSessions();
}

export function deleteSession(id: string) {
  sessions = sessions.filter((s) => s.id !== id);
  persistSessions();
}

/** Yedekten geri yükleme sırasında çağrılır (bilinmeyen/bozuk veriyi yok sayar). */
export function replaceSessions(list: unknown) {
  if (!Array.isArray(list)) return;
  sessions = (list as TutorSession[])
    .filter((s) => s && typeof s.id === 'string' && Array.isArray(s.turns) && typeof s.startedAt === 'number')
    .slice(0, MAX_SESSIONS);
  persistSessions();
}

export function createSession(scenarioId: string, targetWords: string[]): TutorSession {
  const sc = scenarioById(scenarioId);
  const opener = sc.opener;
  const s: TutorSession = {
    id: uid(),
    scenarioId: sc.id,
    startedAt: Date.now(),
    targetWords,
    model: getAi().model,
    turns: [{ id: uid(), role: 'partner', text: opener, at: Date.now() }],
  };
  saveSession(s);
  return s;
}

/* ======================= İstem (prompt) ======================= */

function systemPrompt(session: TutorSession): string {
  const sc = scenarioById(session.scenarioId);
  const words = session.targetWords.length
    ? `\nTARGET WORDS the learner studied today: ${session.targetWords.join(', ')}. Steer the conversation so the learner has natural chances to use them (one at a time). List in "usedTargetWords" any of these the learner used correctly in THIS turn.`
    : '\nThere are no target words; return an empty "usedTargetWords" array.';
  return `You are an English conversation partner AND a careful English tutor inside a vocabulary app.
The learner is a native TURKISH speaker at CEFR B1 level, practising speaking on a phone.

ROLE-PLAY: You are ${sc.role}. Stay in character in "reply".${words}

FOR EVERY LEARNER TURN return JSON only, following the schema:
- "transcript": exactly what the learner said, word for word, INCLUDING their grammar mistakes, false starts and wrong words. Do NOT correct it. For typed input, copy the text. If the audio is silent or unintelligible, use "" and in "reply" politely ask them to say it again.
- "reply": your next line in the role-play. Natural spoken English at B1 level (clear, common words, max ~2 short sentences, under 35 words) and ALWAYS end with a question or prompt that keeps the conversation going. Never correct the learner inside "reply" – corrections go only in the other fields.
- "replyTr": Turkish translation of "reply".
- "corrections": real mistakes in THIS turn only (max 4, most important first). "original" must be an exact substring of "transcript"; "corrected" is the fixed version of that phrase; "explanationTr" is a short, friendly explanation IN TURKISH (one or two sentences, mention the rule); "type" is grammar | vocabulary | word-order | naturalness ("naturalness" = grammatical but a native speaker would say it differently). Ignore capitalisation and punctuation. If there are no mistakes return [].
- "betterVersion": the whole learner turn rewritten as a natural native speaker would say it (keep their meaning). If it was already perfect, repeat it.
- "pronunciation": ONLY when audio was provided. Listen carefully to the actual sounds. Report up to 3 words that were clearly mispronounced or hard to understand. Typical problems for Turkish speakers: "th" (/θ/ /ð/ said as t/d/s/z), w vs v, short vs long vowels (ship/sheep, full/fool), /æ/ vs /e/, the schwa /ə/, missing word stress or wrong stress, final consonant clusters, "-ed" endings (/t/ /d/ /ɪd/), silent letters, pronouncing words as spelled. For each: "word" (as in the transcript), "issueTr" (what went wrong, IN TURKISH, concrete), "tip" (how to say it: a simple respelling with the stressed syllable in CAPITALS, e.g. "KUM-fuh-tuh-bl", plus a short Turkish hint if useful), "ipa" (British IPA without slashes), "severity" low | medium | high. Be honest: if the pronunciation was clear, return []. Do NOT invent problems. For typed input always return [].
- "feedbackTr": one short, warm, specific sentence IN TURKISH (what was good + one thing to focus on).
- "scores": integers 1-5 for "fluency", "grammar" and "pronunciation" of THIS turn (for typed input set pronunciation to 0 and judge fluency from the writing).
Be encouraging but accurate. Use Turkish only in the *Tr fields and Turkish hints.`;
}

const STR = { type: 'STRING' } as const;
const INT = { type: 'INTEGER' } as const;

const TURN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    transcript: STR,
    reply: STR,
    replyTr: STR,
    corrections: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          original: STR,
          corrected: STR,
          explanationTr: STR,
          type: { type: 'STRING', enum: ['grammar', 'vocabulary', 'word-order', 'naturalness'] },
        },
        required: ['original', 'corrected', 'explanationTr', 'type'],
        propertyOrdering: ['original', 'corrected', 'explanationTr', 'type'],
      },
    },
    betterVersion: STR,
    pronunciation: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          word: STR,
          issueTr: STR,
          tip: STR,
          ipa: STR,
          severity: { type: 'STRING', enum: ['low', 'medium', 'high'] },
        },
        required: ['word', 'issueTr', 'tip', 'ipa', 'severity'],
        propertyOrdering: ['word', 'issueTr', 'tip', 'ipa', 'severity'],
      },
    },
    feedbackTr: STR,
    scores: {
      type: 'OBJECT',
      properties: { fluency: INT, grammar: INT, pronunciation: INT },
      required: ['fluency', 'grammar', 'pronunciation'],
      propertyOrdering: ['fluency', 'grammar', 'pronunciation'],
    },
    usedTargetWords: { type: 'ARRAY', items: STR },
  },
  required: ['transcript', 'reply', 'replyTr', 'corrections', 'betterVersion', 'pronunciation', 'feedbackTr', 'scores', 'usedTargetWords'],
  propertyOrdering: ['transcript', 'corrections', 'betterVersion', 'pronunciation', 'feedbackTr', 'scores', 'usedTargetWords', 'reply', 'replyTr'],
};

export interface FocusResult {
  heard: string;
  correct: boolean;
  score: number;
  feedbackTr: string;
  tip: string;
}

const FOCUS_SCHEMA = {
  type: 'OBJECT',
  properties: { heard: STR, correct: { type: 'BOOLEAN' }, score: INT, feedbackTr: STR, tip: STR },
  required: ['heard', 'correct', 'score', 'feedbackTr', 'tip'],
  propertyOrdering: ['heard', 'correct', 'score', 'feedbackTr', 'tip'],
};

/* ======================= API çağrısı ======================= */

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export class TutorError extends Error {
  code: 'no-key' | 'invalid-key' | 'quota' | 'region' | 'model' | 'network' | 'server' | 'blocked' | 'parse' | 'too-large' | 'other';
  retryAfter?: number;
  constructor(code: TutorError['code'], message: string, retryAfter?: number) {
    super(message);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

interface ApiErrorBody {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: Array<{ '@type'?: string; reason?: string; retryDelay?: string; violations?: Array<{ quotaId?: string }> }>;
  };
}

function mapError(status: number, body: ApiErrorBody | null): TutorError {
  const e = mapErrorInner(status, body);
  const reasons = (body?.error?.details ?? []).map((d) => d.reason ?? '').filter(Boolean).join(', ');
  const tech = [status || '', body?.error?.status ?? '', reasons].filter(Boolean).join(' · ');
  if (tech) e.message += ` (Teknik ayrıntı: ${tech})`;
  return e;
}

/** Kopyala-yapıştırda gelebilen boşluk, satır sonu, görünmez karakter ve tırnakları temizler. */
export function cleanKey(k: string): string {
  return k.replace(/[\s\u200B-\u200D\u2060\uFEFF"'`“”‘’]/g, '');
}

function mapErrorInner(status: number, body: ApiErrorBody | null): TutorError {
  const err = body?.error;
  const msg = err?.message ?? '';
  const reasons = (err?.details ?? []).map((d) => d.reason ?? '').join(' ');
  if (/ACCESS_TOKEN_TYPE_UNSUPPORTED/.test(reasons)) {
    return new TutorError('invalid-key', 'Google bu anahtarı kabul etmedi. Anahtarın tamamı kopyalanmamış olabilir (AI Studio\'da "Copy key" düğmesiyle kopyala) ya da anahtar silinmiş olabilir. Olmazsa AI Studio\'da yeni bir anahtar oluşturup tekrar dene.');
  }
  if (/API_KEY_INVALID|API key not valid|API_KEY_.*EXPIRED/i.test(reasons + ' ' + msg)) {
    return new TutorError('invalid-key', 'API anahtarı geçersiz. Ayarlar > Yapay zeka bölümünde anahtarı kontrol et (başında/sonunda boşluk kalmış olabilir) ya da AI Studio\'dan yeni bir anahtar oluştur.');
  }
  if (/location is not supported|not available in your (country|region)/i.test(msg)) {
    return new TutorError('region', 'Google bu API\'yi şu an bulunduğun konumda sunmuyor. VPN kullanıyorsan kapatıp tekrar dene.');
  }
  if (status === 429 || err?.status === 'RESOURCE_EXHAUSTED') {
    const delay = (err?.details ?? []).find((d) => d.retryDelay)?.retryDelay;
    const secs = delay ? Math.ceil(parseFloat(delay)) : undefined;
    const daily = /per.?day|PerDay|RequestsPerDay/i.test(msg + JSON.stringify(err?.details ?? []));
    return new TutorError(
      'quota',
      daily
        ? 'Bu modelin bugünkü ücretsiz kotası doldu. Kota Türkiye saatiyle sabah ~10:00–11:00 civarı (Pasifik gece yarısı) yenilenir. Ayarlar\'dan başka bir modele (ör. Gemini 3.1 Flash-Lite) geçerek hemen devam edebilirsin.'
        : `Ücretsiz katmanın dakikalık istek sınırına ulaşıldı. ${secs ? `${secs} saniye` : 'Yaklaşık bir dakika'} bekleyip tekrar dene.`,
      secs,
    );
  }
  if (status === 404 || err?.status === 'NOT_FOUND') {
    return new TutorError('model', `"${getAi().model}" modeli bulunamadı ya da artık kullanılmıyor. Ayarlar'dan listedeki başka bir modeli seç.`);
  }
  if (status === 403 || err?.status === 'PERMISSION_DENIED') {
    return new TutorError('invalid-key', 'Bu anahtarın Gemini API\'ye erişim izni yok. AI Studio\'dan (aistudio.google.com) yeni bir anahtar oluşturmayı dene.');
  }
  if (status === 413 || /payload|too large|exceeds/i.test(msg)) {
    return new TutorError('too-large', 'Kayıt çok uzun oldu. Daha kısa parçalar halinde konuş (en fazla ~1 dakika).');
  }
  if (status >= 500) {
    return new TutorError('server', 'Google\'ın sunucusu şu an yoğun ya da geçici bir sorun var. Birkaç saniye sonra tekrar dene.');
  }
  return new TutorError('other', `Beklenmeyen bir hata oluştu${msg ? `: ${msg}` : ''}.`);
}

interface Part {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}
interface Content {
  role: 'user' | 'model';
  parts: Part[];
}

async function callGemini(contents: Content[], system: string, schema: object, signal?: AbortSignal, temperature = 0.6): Promise<unknown> {
  const { apiKey: rawKey, model } = getAi();
  const apiKey = cleanKey(rawKey);
  if (!apiKey) throw new TutorError('no-key', 'Önce Ayarlar\'dan ücretsiz bir Gemini API anahtarı eklemelisin.');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new TutorError('network', 'İnternet bağlantısı yok. Yapay zeka partneri çevrimiçi çalışır.');
  }
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/${encodeURIComponent(model.trim())}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature },
      }),
      signal,
    });
  } catch (e) {
    if ((e as DOMException)?.name === 'AbortError') throw e;
    throw new TutorError('network', 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.');
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* gövde yok */
  }
  if (!res.ok) throw mapError(res.status, body as ApiErrorBody);
  const b = body as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> }; finishReason?: string }>;
    promptFeedback?: { blockReason?: string };
  };
  if (b?.promptFeedback?.blockReason) throw new TutorError('blocked', 'İstek güvenlik filtresine takıldı. Farklı bir şekilde söylemeyi dene.');
  const cand = b?.candidates?.[0];
  const text = (cand?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
  if (!text) {
    if (cand?.finishReason === 'SAFETY') throw new TutorError('blocked', 'Yanıt güvenlik filtresine takıldı. Farklı bir şekilde söylemeyi dene.');
    throw new TutorError('parse', 'Model boş yanıt verdi. Tekrar dene.');
  }
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    throw new TutorError('parse', 'Yanıt anlaşılamadı. Tekrar dene.');
  }
}

/* ---- Doğrulama: modelden gelen JSON'u güvenli tiplere çevir ---- */

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const clamp = (v: unknown, lo: number, hi: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
};
const oneOf = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);

export function sanitizeTurn(raw: unknown, voice: boolean): TurnAnalysis {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const arr = (v: unknown) => (Array.isArray(v) ? v : []) as Array<Record<string, unknown>>;
  const transcript = str(r.transcript);
  const scores = (r.scores && typeof r.scores === 'object' ? r.scores : {}) as Record<string, unknown>;
  return {
    transcript,
    reply: str(r.reply) || "Sorry, could you say that again?",
    replyTr: str(r.replyTr),
    betterVersion: str(r.betterVersion),
    corrections: arr(r.corrections)
      .map((c) => ({
        original: str(c.original),
        corrected: str(c.corrected),
        explanationTr: str(c.explanationTr),
        type: oneOf(c.type, ['grammar', 'vocabulary', 'word-order', 'naturalness'] as const, 'grammar'),
      }))
      .filter((c) => c.corrected && c.original.toLowerCase() !== c.corrected.toLowerCase())
      .slice(0, 6),
    pronunciation: voice
      ? arr(r.pronunciation)
          .map((p) => ({
            word: str(p.word),
            issueTr: str(p.issueTr),
            tip: str(p.tip),
            ipa: str(p.ipa).replace(/^\/|\/$/g, ''),
            severity: oneOf(p.severity, ['low', 'medium', 'high'] as const, 'medium'),
          }))
          .filter((p) => p.word)
          .slice(0, 4)
      : [],
    feedbackTr: str(r.feedbackTr),
    scores: {
      fluency: clamp(scores.fluency, 1, 5),
      grammar: clamp(scores.grammar, 1, 5),
      pronunciation: voice ? clamp(scores.pronunciation, 1, 5) : 0,
    },
    usedTargetWords: Array.isArray(r.usedTargetWords) ? (r.usedTargetWords as unknown[]).map(str).filter(Boolean) : [],
  };
}

export interface UserInput {
  text?: string;
  audio?: { mimeType: string; base64: string };
}

/** Konuşmanın bir sonraki adımı: kullanıcının sesi/yazısı → değerlendirme + partnerin cevabı. */
export async function sendTurn(session: TutorSession, input: UserInput, signal?: AbortSignal): Promise<TurnAnalysis> {
  const contents: Content[] = [];
  // Önceki turlar metin olarak (ses yalnızca son turda gönderilir; kota/veri tasarrufu).
  for (const t of session.turns.slice(-16)) {
    const role = t.role === 'partner' ? 'model' : 'user';
    const text = t.role === 'user' ? `Learner (${t.input === 'voice' ? 'spoken' : 'typed'}): ${t.text}` : t.text;
    const last = contents[contents.length - 1];
    if (last && last.role === role) last.parts.push({ text });
    else contents.push({ role, parts: [{ text }] });
  }
  // Gemini sohbet geçmişi "user" ile başlamalı.
  if (contents[0]?.role === 'model') contents.unshift({ role: 'user', parts: [{ text: '(The learner opens the app and the conversation starts.)' }] });

  const parts: Part[] = [];
  if (input.audio) {
    parts.push({ text: 'Learner (spoken) – the recording is attached. Transcribe it faithfully and evaluate grammar AND pronunciation:' });
    parts.push({ inlineData: { mimeType: input.audio.mimeType, data: input.audio.base64 } });
  } else {
    parts.push({ text: `Learner (typed, no audio – do not evaluate pronunciation): ${input.text ?? ''}` });
  }
  const last = contents[contents.length - 1];
  if (last && last.role === 'user') last.parts.push(...parts);
  else contents.push({ role: 'user', parts });

  const raw = await callGemini(contents, systemPrompt(session), TURN_SCHEMA, signal);
  const out = sanitizeTurn(raw, !!input.audio);
  if (!input.audio && !out.transcript) out.transcript = (input.text ?? '').trim();
  return out;
}

/** Tek bir kelime/ifade için odaklı telaffuz kontrolü ("tekrar dene"). */
export async function checkPronunciation(target: string, audio: { mimeType: string; base64: string }, signal?: AbortSignal): Promise<FocusResult> {
  const system = `You are a strict but kind English pronunciation coach for a native Turkish speaker (B1).
The learner tries to say the target word or phrase. Listen to the actual sounds in the recording.
Return JSON: "heard" = what you actually heard (approximate respelling if mispronounced), "correct" = true only if a native listener would understand it easily and the main sounds and word stress are right, "score" = 1-5, "feedbackTr" = one or two short sentences IN TURKISH saying exactly what was right or wrong (sounds, stress), "tip" = how to say it (simple respelling with the stressed syllable in CAPITALS + a short Turkish hint). If the recording is silent or a different word, say so in feedbackTr and set score 1.`;
  const raw = (await callGemini(
    [{ role: 'user', parts: [{ text: `Target: "${target}"` }, { inlineData: { mimeType: audio.mimeType, data: audio.base64 } }] }],
    system,
    FOCUS_SCHEMA,
    signal,
    0.2,
  )) as Record<string, unknown>;
  return {
    heard: str(raw?.heard),
    correct: raw?.correct === true,
    score: clamp(raw?.score, 1, 5),
    feedbackTr: str(raw?.feedbackTr),
    tip: str(raw?.tip),
  };
}

/** Ayarlardaki "Dene" butonu: küçük bir istekle anahtarı ve modeli doğrular. */
export async function testKey(): Promise<string> {
  const raw = (await callGemini(
    [{ role: 'user', parts: [{ text: 'Reply with {"ok": "Hello!"}' }] }],
    'You are a connectivity test. Return JSON.',
    { type: 'OBJECT', properties: { ok: STR }, required: ['ok'] },
    undefined,
    0,
  )) as Record<string, unknown>;
  return str(raw?.ok) || 'OK';
}

/* ======================= Oturum özeti ======================= */

export interface SessionSummary {
  userTurns: number;
  corrections: Array<Correction & { turnId: string }>;
  pronunciation: Array<PronIssue & { turnId: string }>;
  avg: Scores;
  usedTargetWords: string[];
  practiseWords: string[];
}

export function summarize(s: TutorSession): SessionSummary {
  const users = s.turns.filter((t) => t.role === 'user' && t.analysis);
  const corrections = users.flatMap((t) => t.analysis!.corrections.map((c) => ({ ...c, turnId: t.id })));
  const pronunciation = users.flatMap((t) => t.analysis!.pronunciation.map((p) => ({ ...p, turnId: t.id })));
  const avgOf = (k: keyof Scores) => {
    const v = users.map((t) => t.analysis!.scores[k]).filter((n) => n > 0);
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : 0;
  };
  const used = new Set<string>();
  users.forEach((t) => t.analysis!.usedTargetWords.forEach((w) => used.add(w.toLowerCase())));
  const practise = new Set<string>();
  pronunciation.forEach((p) => practise.add(p.word.toLowerCase().replace(/[^\p{L}'\s-]/gu, '').trim()));
  corrections
    .filter((c) => c.type === 'vocabulary')
    .forEach((c) => c.corrected.split(/\s+/).length <= 3 && practise.add(c.corrected.toLowerCase().replace(/[^\p{L}'\s-]/gu, '').trim()));
  return {
    userTurns: s.turns.filter((t) => t.role === 'user').length,
    corrections,
    pronunciation,
    avg: { fluency: avgOf('fluency'), grammar: avgOf('grammar'), pronunciation: avgOf('pronunciation') },
    usedTargetWords: [...used],
    practiseWords: [...practise].filter(Boolean),
  };
}

export const TYPE_LABEL: Record<CorrectionType, string> = {
  grammar: 'Dil bilgisi',
  vocabulary: 'Kelime seçimi',
  'word-order': 'Kelime sırası',
  naturalness: 'Daha doğal',
};

export const SEVERITY_LABEL: Record<Severity, string> = { low: 'küçük', medium: 'orta', high: 'önemli' };

/** Ayarlar > yedekten geri yükle: dosyada konuşma geçmişi varsa onu da geri getirir. */
export function restoreTutorFromBackup(text: string) {
  try {
    const data = JSON.parse(text) as { tutorSessions?: unknown };
    if (data && Array.isArray(data.tutorSessions)) replaceSessions(data.tutorSessions);
  } catch {
    /* yok say */
  }
}
