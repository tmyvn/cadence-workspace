/**
 * Timezone-safe date utilities operating strictly on local YYYY-MM-DD strings
 * so dates never shift backward/forward across UTC midnight boundaries.
 */

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getTodayKey(): string {
  return toLocalDateKey(new Date());
}

export function parseLocalDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(dateKey: string, days: number): string {
  const d = parseLocalDate(dateKey);
  d.setDate(d.getDate() + days);
  return toLocalDateKey(d);
}

export function addMonths(dateKey: string, months: number): string {
  const d = parseLocalDate(dateKey);
  const targetMonth = d.getMonth() + months;
  d.setDate(1);
  d.setMonth(targetMonth);
  return toLocalDateKey(d);
}

export function diffDays(startKey: string, endKey: string): number {
  const a = parseLocalDate(startKey);
  const b = parseLocalDate(endKey);
  const msPerDay = 86_400_000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

export function getStartOfWeek(dateKey: string): string {
  // Monday as first day of week
  const d = parseLocalDate(dateKey);
  const day = d.getDay(); // 0=Sun..6=Sat
  const offset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + offset);
  return toLocalDateKey(d);
}

export function getStartOfMonth(dateKey: string): string {
  const d = parseLocalDate(dateKey);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;
}

export function getDaysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

export function getMonthGridDates(anchorDateKey: string): { dateKey: string; inCurrentMonth: boolean }[] {
  const anchor = parseLocalDate(anchorDateKey);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const firstOfMonth = `${year}-${pad2(month + 1)}-01`;
  const gridStart = getStartOfWeek(firstOfMonth);
  const cells: { dateKey: string; inCurrentMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const key = addDays(gridStart, i);
    const d = parseLocalDate(key);
    cells.push({
      dateKey: key,
      inCurrentMonth: d.getMonth() === month && d.getFullYear() === year,
    });
  }
  return cells;
}

export function getWeekDates(anchorDateKey: string): string[] {
  const start = getStartOfWeek(anchorDateKey);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function formatShortDate(dateKey: string): string {
  const d = parseLocalDate(dateKey);
  const today = getTodayKey();
  if (dateKey === today) return 'Today';
  if (dateKey === addDays(today, 1)) return 'Tomorrow';
  if (dateKey === addDays(today, -1)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatFullDate(dateKey: string): string {
  const d = parseLocalDate(dateKey);
  return d.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatMonthYear(dateKey: string): string {
  const d = parseLocalDate(dateKey);
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function formatWeekdayShort(dateKey: string): string {
  const d = parseLocalDate(dateKey);
  return d.toLocaleDateString(undefined, { weekday: 'short' });
}

export function isOverdueDate(dateKey: string | undefined, status: string): boolean {
  if (!dateKey || status === 'done' || status === 'archived') return false;
  return dateKey < getTodayKey();
}

export function addMinutesToTime(timeHHMM: string, durationMinutes: number): string {
  const [h, m] = timeHHMM.split(':').map(Number);
  const total = (h || 0) * 60 + (m || 0) + durationMinutes;
  const clamped = ((total % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

export function timeToMinutes(timeHHMM: string): number {
  const [h, m] = timeHHMM.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatTimeDisplay(timeHHMM: string): string {
  const [h, m] = timeHHMM.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12}${suffix}` : `${h12}:${pad2(m)}${suffix}`;
}

export function formatDurationSeconds(totalSeconds: number): string {
  const mins = Math.round(totalSeconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

export function formatTimerMMSS(ms: number): string {
  const clampedSeconds = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(clampedSeconds / 60);
  const secs = clampedSeconds % 60;
  return `${pad2(mins)}:${pad2(secs)}`;
}

export function getDetectedTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
