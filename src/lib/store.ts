import { useSyncExternalStore } from 'react';
import type { Rating } from '../types';
import { todayStr } from './date';
import { pickWords } from './daily';
import { applyRating } from './srs';
import {
  type AppState, type DayActivity, type Settings,
  defaultState, emptyActivity, loadState, saveState,
} from './storage';
import { WORDS, WORD_MAP } from './words';

/* Küçük, bağımlılıksız global store (useSyncExternalStore). */

let state: AppState = ensureDaily(loadState(todayStr()), todayStr());
const listeners = new Set<() => void>();
let saveFailed = false;

function emit() {
  saveFailed = !saveState(state);
  for (const l of listeners) l();
}

function set(updater: (s: AppState) => AppState) {
  state = updater(state);
  emit();
}

export function getState(): AppState {
  return state;
}
export const didSaveFail = () => saveFailed;

export function useApp(): AppState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Günün setini oluşturur / ayar değişince boyutunu düzeltir. */
export function ensureDaily(s: AppState, today: string): AppState {
  const target = s.settings.dailyCount + (s.daily?.date === today ? s.daily.extra : 0);
  if (!s.daily || s.daily.date !== today) {
    const ids = pickWords(WORDS, s.progress, new Set(), s.settings.dailyCount, today, s.settings.level);
    return { ...s, daily: { date: today, wordIds: ids, extra: 0 } };
  }
  const ids = s.daily.wordIds.filter((id) => WORD_MAP.has(id) || s.progress[id]);
  if (ids.length < target) {
    const add = pickWords(WORDS, s.progress, new Set(ids), target - ids.length, `${today}:${ids.length}`, s.settings.level);
    ids.push(...add);
  } else if (ids.length > target) {
    for (let i = ids.length - 1; i >= 0 && ids.length > target; i--) {
      if (!s.progress[ids[i]]) ids.splice(i, 1);
    }
  }
  const same = ids.length === s.daily.wordIds.length && ids.every((id, i) => id === s.daily!.wordIds[i]);
  return same ? s : { ...s, daily: { ...s.daily, wordIds: ids } };
}

export function refreshDay() {
  const next = ensureDaily(state, todayStr());
  if (next !== state) set(() => next);
}

function bumpActivity(s: AppState, today: string, f: (a: DayActivity) => DayActivity): AppState {
  const cur = s.activity[today] ?? emptyActivity();
  return { ...s, activity: { ...s.activity, [today]: f({ ...cur, ratings: { ...cur.ratings } }) } };
}

export const actions = {
  rate(wordId: string, rating: Rating) {
    const today = todayStr();
    set((s) => {
      const prev = s.progress[wordId];
      const isNew = !prev;
      const next = applyRating(prev, wordId, rating, today);
      let ns: AppState = { ...s, progress: { ...s.progress, [wordId]: next } };
      ns = bumpActivity(ns, today, (a) => {
        a.ratings[rating] += 1;
        // İlk değerlendirme "öğrenildi", sonrakiler (oturum içi tekrarlar dahil) "tekrar" sayılır.
        if (isNew) a.learned += 1;
        else a.reviews += 1;
        return a;
      });
      return ns;
    });
  },

  moreToday(n = 5) {
    const today = todayStr();
    set((s) => {
      const base = ensureDaily(s, today);
      const d = base.daily!;
      const add = pickWords(WORDS, base.progress, new Set(d.wordIds), n, `${today}:more:${d.extra}`, base.settings.level);
      return { ...base, daily: { ...d, wordIds: [...d.wordIds, ...add], extra: d.extra + add.length } };
    });
  },

  updateSettings(patch: Partial<Settings>) {
    const today = todayStr();
    set((s) => {
      let next: AppState = { ...s, settings: { ...s.settings, ...patch } };
      // Seviye değişti: bugünün henüz çalışılmamış kelimelerini yeni seviyeden yeniden seç
      if (patch.level && patch.level !== s.settings.level && s.daily?.date === today) {
        next = { ...next, daily: { ...s.daily, wordIds: s.daily.wordIds.filter((id) => s.progress[id]) } };
      }
      return ensureDaily(next, today);
    });
  },

  addSentence(wordId: string, text: string) {
    const today = todayStr();
    set((s) => {
      const list = s.sentences[wordId] ?? [];
      const item = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text, date: today };
      const ns = { ...s, sentences: { ...s.sentences, [wordId]: [item, ...list] } };
      return bumpActivity(ns, today, (a) => ({ ...a, practice: a.practice + 1 }));
    });
  },

  editSentence(wordId: string, id: string, text: string) {
    set((s) => ({
      ...s,
      sentences: {
        ...s.sentences,
        [wordId]: (s.sentences[wordId] ?? []).map((x) => (x.id === id ? { ...x, text, updated: todayStr() } : x)),
      },
    }));
  },

  deleteSentence(wordId: string, id: string) {
    set((s) => {
      const list = (s.sentences[wordId] ?? []).filter((x) => x.id !== id);
      const sentences = { ...s.sentences };
      if (list.length) sentences[wordId] = list;
      else delete sentences[wordId];
      return { ...s, sentences };
    });
  },

  recordSpeech(wordId: string, score: number) {
    const today = todayStr();
    set((s) => {
      const best = Math.max(s.speechBest[wordId] ?? 0, score);
      const ns = { ...s, speechBest: { ...s.speechBest, [wordId]: best } };
      return bumpActivity(ns, today, (a) => ({ ...a, practice: a.practice + 1 }));
    });
  },

  markNotified() {
    set((s) => ({ ...s, lastNotified: todayStr() }));
  },

  replaceAll(next: AppState) {
    set(() => ensureDaily(next, todayStr()));
  },

  resetAll() {
    const today = todayStr();
    set(() => ensureDaily(defaultState(today), today));
  },
};
