/**
 * SM-2 benzeri aralıklı tekrar algoritması.
 * Tüm fonksiyonlar saftır (pure): aynı girdi → aynı çıktı.
 */
import type { Rating, UserWordProgress } from '../types';
import { addDays, diffDays } from './date';

export const DEFAULT_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MASTERED_INTERVAL = 21;

export const RATINGS: Rating[] = ['again', 'hard', 'medium', 'easy'];

export const RATING_LABELS: Record<Rating, string> = {
  again: 'Tekrar',
  hard: 'Zor',
  medium: 'Orta',
  easy: 'Kolay',
};

export interface SrsState {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
}

export const INITIAL_SRS: SrsState = { easeFactor: DEFAULT_EASE, intervalDays: 0, repetitions: 0 };

const clampEase = (e: number) => Math.max(MIN_EASE, Math.round(e * 100) / 100);

/** Bir değerlendirmeden sonra yeni ease / aralık / tekrar sayısı. */
export function nextSrs(prev: SrsState, rating: Rating): SrsState {
  const { easeFactor: ease, intervalDays: interval, repetitions: reps } = prev;
  switch (rating) {
    case 'again':
      return { easeFactor: clampEase(ease - 0.2), intervalDays: 0, repetitions: 0 };
    case 'hard':
      return {
        easeFactor: clampEase(ease - 0.15),
        intervalDays: Math.max(1, Math.round(interval * 1.2)),
        repetitions: reps + 1,
      };
    case 'medium': {
      const next = reps === 0 ? 1 : reps === 1 ? 3 : Math.max(1, Math.round(interval * ease));
      return { easeFactor: clampEase(ease), intervalDays: next, repetitions: reps + 1 };
    }
    case 'easy': {
      const next = reps === 0 ? 3 : reps === 1 ? 5 : Math.max(1, Math.round(interval * ease * 1.3));
      return { easeFactor: clampEase(ease + 0.15), intervalDays: next, repetitions: reps + 1 };
    }
  }
}

/** Bir kelimeyi değerlendirip yeni ilerleme kaydını döndürür. */
export function applyRating(
  prev: UserWordProgress | undefined,
  wordId: string,
  rating: Rating,
  today: string,
): UserWordProgress {
  const base: SrsState = prev ?? INITIAL_SRS;
  const next = nextSrs(base, rating);
  const wasLearned = !!prev && prev.repetitions > 0;
  return {
    wordId,
    easeFactor: next.easeFactor,
    intervalDays: next.intervalDays,
    repetitions: next.repetitions,
    nextReviewDate: addDays(today, next.intervalDays),
    lastResult: rating,
    timesReviewed: (prev?.timesReviewed ?? 0) + 1,
    firstSeen: prev?.firstSeen ?? today,
    lastReviewed: today,
    lapses: (prev?.lapses ?? 0) + (rating === 'again' && wasLearned ? 1 : 0),
  };
}

/** Her bir seçenek için bir sonraki aralığı (gün) önizler — butonların altında gösterilir. */
export function previewIntervals(prev: SrsState | undefined): Record<Rating, number> {
  const base = prev ?? INITIAL_SRS;
  return {
    again: nextSrs(base, 'again').intervalDays,
    hard: nextSrs(base, 'hard').intervalDays,
    medium: nextSrs(base, 'medium').intervalDays,
    easy: nextSrs(base, 'easy').intervalDays,
  };
}

export function isDue(p: UserWordProgress, today: string): boolean {
  return diffDays(p.nextReviewDate, today) >= 0;
}

export function isMastered(p: UserWordProgress): boolean {
  return p.intervalDays >= MASTERED_INTERVAL;
}

export type WordStatus = 'new' | 'learning' | 'mastered';

export function wordStatus(p: UserWordProgress | undefined): WordStatus {
  if (!p) return 'new';
  return isMastered(p) ? 'mastered' : 'learning';
}

/** Aralığı kısa Türkçe metne çevirir: "bugün", "3 gün", "2 hf", "4 ay". */
export function formatInterval(days: number): string {
  if (days <= 0) return 'bugün';
  if (days < 14) return `${days} gün`;
  if (days < 60) return `${Math.round(days / 7)} hafta`;
  if (days < 365) return `${Math.round(days / 30)} ay`;
  return `${(days / 365).toFixed(1).replace('.', ',')} yıl`;
}

/** Tekrar kuyruğu sıralaması: en çok gecikmiş önce, sonra düşük ease. */
export function sortDue(list: UserWordProgress[], today: string): UserWordProgress[] {
  return [...list].sort((a, b) => {
    const od = diffDays(a.nextReviewDate, today) - diffDays(b.nextReviewDate, today);
    if (od !== 0) return -od;
    return a.easeFactor - b.easeFactor;
  });
}
