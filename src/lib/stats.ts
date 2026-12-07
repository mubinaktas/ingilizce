import type { DayActivity } from './storage';
import { addDays, diffDays } from './date';

export function activityTotal(a: DayActivity | undefined): number {
  if (!a) return 0;
  return a.learned + a.reviews + a.practice;
}

export function studiedOn(activity: Record<string, DayActivity>, day: string): boolean {
  const a = activity[day];
  return !!a && a.learned + a.reviews > 0;
}

/** Bugün çalışıldıysa bugünden, değilse dünden geriye ardışık gün sayısı. */
export function currentStreak(activity: Record<string, DayActivity>, today: string): number {
  let day = studiedOn(activity, today) ? today : addDays(today, -1);
  let n = 0;
  while (studiedOn(activity, day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function longestStreak(activity: Record<string, DayActivity>): number {
  const days = Object.keys(activity).filter((d) => studiedOn(activity, d)).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev && diffDays(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}
