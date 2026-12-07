/** Local-date helpers. All dates are stored as local `YYYY-MM-DD` strings. */

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayStr(now: Date = new Date()): string {
  return toDateStr(now);
}

export function parseDateStr(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(s: string, days: number): string {
  const d = parseDateStr(s);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

/** Whole days from a to b (b - a). Uses noon to avoid DST issues. */
export function diffDays(a: string, b: string): number {
  const da = parseDateStr(a);
  const db = parseDateStr(b);
  da.setHours(12);
  db.setHours(12);
  return Math.round((db.getTime() - da.getTime()) / 86_400_000);
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const SHORT_DAYS = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];

export function formatLongDate(s: string): string {
  const d = parseDateStr(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${DAYS[d.getDay()]}`;
}

export function formatShortDate(s: string): string {
  const d = parseDateStr(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function weekdayName(s: string): string {
  return DAYS[parseDateStr(s).getDay()];
}

/** Monday = 0 … Sunday = 6 */
export function mondayIndex(s: string): number {
  return (parseDateStr(s).getDay() + 6) % 7;
}

export function relativeDay(target: string, today: string): string {
  const n = diffDays(today, target);
  if (n === 0) return 'bugün';
  if (n === 1) return 'yarın';
  if (n === -1) return 'dün';
  if (n > 1) return `${n} gün sonra`;
  return `${-n} gün önce`;
}
