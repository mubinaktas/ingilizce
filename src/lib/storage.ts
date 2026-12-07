import type { Level, Rating, UserWordProgress } from '../types';

/** Tek, sürümlü localStorage anahtarı. */
export const STORAGE_KEY = 'kelime-defteri';
export const STATE_VERSION = 1;

export type Theme = 'system' | 'light' | 'dark';
export type Accent = 'en-US' | 'en-GB';

export interface Settings {
  dailyCount: number; // 3–20
  level: Level | 'all'; // günlük yeni kelimelerin seviyesi; 'all' = karışık
  reminderEnabled: boolean;
  reminderTime: string; // HH:MM
  voiceURI: string | null;
  accent: Accent;
  rate: number; // 0.7 | 0.85 | 1
  theme: Theme;
}

export interface DayActivity {
  learned: number; // ilk kez öğrenilen kelime
  reviews: number; // tekrar oturumundaki değerlendirmeler
  ratings: Record<Rating, number>;
  practice: number; // konuşma / cümle alıştırmaları
}

export interface SavedSentence {
  id: string;
  text: string;
  date: string; // YYYY-MM-DD
  updated?: string;
}

export interface DailySet {
  date: string;
  wordIds: string[];
  extra: number; // "biraz daha" ile eklenen
}

export interface AppState {
  version: number;
  createdAt: string;
  progress: Record<string, UserWordProgress>;
  daily: DailySet | null;
  activity: Record<string, DayActivity>;
  sentences: Record<string, SavedSentence[]>;
  speechBest: Record<string, number>;
  settings: Settings;
  lastNotified: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  dailyCount: 8,
  level: 'B1',
  reminderEnabled: true,
  reminderTime: '20:00',
  voiceURI: null,
  accent: 'en-GB',
  rate: 1,
  theme: 'system',
};

export function emptyActivity(): DayActivity {
  return { learned: 0, reviews: 0, ratings: { again: 0, hard: 0, medium: 0, easy: 0 }, practice: 0 };
}

export function defaultState(today: string): AppState {
  return {
    version: STATE_VERSION,
    createdAt: today,
    progress: {},
    daily: null,
    activity: {},
    sentences: {},
    speechBest: {},
    settings: { ...DEFAULT_SETTINGS },
    lastNotified: null,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Eski sürümleri güncel sürüme taşır. Yeni bir sürüm eklendiğinde buraya
 * `if (v < 2) { ...; v = 2 }` şeklinde adım eklenir.
 */
export function migrate(raw: unknown, today: string): AppState {
  const base = defaultState(today);
  if (!isObj(raw)) return base;
  const v = typeof raw.version === 'number' ? raw.version : 0;
  if (v > STATE_VERSION) {
    // Daha yeni bir sürümden gelmiş: bilinen alanları koru.
    console.warn('Kayıt daha yeni bir sürümden geliyor:', v);
  }
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(isObj(raw.settings) ? (raw.settings as Partial<Settings>) : {}) };
  settings.dailyCount = Math.min(20, Math.max(3, Math.round(Number(settings.dailyCount) || 8)));
  if (![0.7, 0.85, 1].includes(settings.rate)) settings.rate = 1;
  if (!['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'all'].includes(settings.level)) settings.level = 'B1';
  if (!['system', 'light', 'dark'].includes(settings.theme)) settings.theme = 'system';
  if (!['en-US', 'en-GB'].includes(settings.accent)) settings.accent = 'en-GB';
  if (!/^\d{2}:\d{2}$/.test(settings.reminderTime)) settings.reminderTime = '20:00';

  const progress: Record<string, UserWordProgress> = {};
  if (isObj(raw.progress)) {
    for (const [id, p] of Object.entries(raw.progress)) {
      if (!isObj(p) || typeof p.nextReviewDate !== 'string') continue;
      const q = p as unknown as UserWordProgress;
      progress[id] = {
        wordId: id,
        easeFactor: Number(q.easeFactor) || 2.5,
        intervalDays: Number(q.intervalDays) || 0,
        repetitions: Number(q.repetitions) || 0,
        nextReviewDate: q.nextReviewDate,
        lastResult: q.lastResult ?? 'medium',
        timesReviewed: Number(q.timesReviewed) || 0,
        firstSeen: q.firstSeen ?? q.nextReviewDate,
        lastReviewed: q.lastReviewed,
        lapses: Number(q.lapses) || 0,
      };
    }
  }

  const activity: Record<string, DayActivity> = {};
  if (isObj(raw.activity)) {
    for (const [d, a] of Object.entries(raw.activity)) {
      if (!isObj(a)) continue;
      const e = emptyActivity();
      e.learned = Number(a.learned) || 0;
      e.reviews = Number(a.reviews) || 0;
      e.practice = Number(a.practice) || 0;
      if (isObj(a.ratings)) for (const r of ['again', 'hard', 'medium', 'easy'] as Rating[]) e.ratings[r] = Number(a.ratings[r]) || 0;
      activity[d] = e;
    }
  }

  const daily = isObj(raw.daily) && typeof raw.daily.date === 'string' && Array.isArray(raw.daily.wordIds)
    ? { date: raw.daily.date, wordIds: (raw.daily.wordIds as unknown[]).map(String), extra: Number(raw.daily.extra) || 0 }
    : null;

  return {
    version: STATE_VERSION,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : today,
    progress,
    daily,
    activity,
    sentences: isObj(raw.sentences) ? (raw.sentences as Record<string, SavedSentence[]>) : {},
    speechBest: isObj(raw.speechBest) ? (raw.speechBest as Record<string, number>) : {},
    settings,
    lastNotified: typeof raw.lastNotified === 'string' ? raw.lastNotified : null,
  };
}

export function loadState(today: string): AppState {
  try {
    const txt = localStorage.getItem(STORAGE_KEY);
    if (!txt) return defaultState(today);
    return migrate(JSON.parse(txt), today);
  } catch (e) {
    console.warn('Kayıt okunamadı, sıfırdan başlanıyor', e);
    return defaultState(today);
  }
}

export function saveState(s: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    return true;
  } catch (e) {
    console.warn('Kayıt yazılamadı', e);
    return false;
  }
}

export interface ExportFile {
  app: 'kelime-defteri';
  exportedAt: string;
  state: AppState;
  /** Yapay zeka konuşma geçmişi (ayrı anahtarda tutulur; API anahtarı ASLA eklenmez). */
  tutorSessions?: unknown;
}

export function exportJson(s: AppState): string {
  const file: ExportFile = { app: 'kelime-defteri', exportedAt: new Date().toISOString(), state: s };
  try {
    const t = JSON.parse(localStorage.getItem('kelime-defteri-konusma') || 'null');
    if (Array.isArray(t) && t.length) file.tutorSessions = t;
  } catch {
    /* yok say */
  }
  return JSON.stringify(file, null, 2);
}

/** Dışa aktarılmış dosyayı doğrular ve güncel sürüme taşır. Hata durumunda Error fırlatır. */
export function parseImport(text: string, today: string): AppState {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Dosya geçerli bir JSON değil.');
  }
  const inner = isObj(data) && data.app === 'kelime-defteri' && isObj(data.state) ? data.state : data;
  if (!isObj(inner) || !isObj(inner.progress)) {
    throw new Error('Bu dosya bir Kelime Defteri yedeği gibi görünmüyor.');
  }
  return migrate(inner, today);
}
