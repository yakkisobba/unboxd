import type { DiaryEntry } from './scraper';

export type TimeWindow = '1m' | '3m' | '6m' | '12m';

export type TimeRange =
  | { type: 'rolling'; days: number }        // e.g. last 30 days
  | { type: 'month'; year: number; month: number }; // calendar month

export interface MonthStats {
  year: number;
  month: number; // 0-indexed
  label: string;
  top4: DiaryEntry[];
  totalWatched: number;
  avgRating: number | null;
}

export interface WindowStats {
  window: TimeWindow;
  label: string;
  topFilm: DiaryEntry | null;
  totalWatched: number;
  avgRating: number | null;
  ratedCount: number;
}

export interface HeatmapDay {
  date: string; // YYYY-MM-DD
  count: number;
  future?: boolean; // day hasn't happened yet (current month)
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** YYYY-MM-DD in the user's local time zone (diary dates are local, toISOString is UTC). */
export function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getWindowCutoff(window: TimeWindow): string {
  const d = new Date();
  switch (window) {
    case '1m': d.setMonth(d.getMonth() - 1); break;
    case '3m': d.setMonth(d.getMonth() - 3); break;
    case '6m': d.setMonth(d.getMonth() - 6); break;
    case '12m': d.setFullYear(d.getFullYear() - 1); break;
  }
  return toLocalDateStr(d);
}

/** First and last day (inclusive, YYYY-MM-DD, local time) covered by a range. */
export function getRangeBounds(range: TimeRange): { start: string; end: string } {
  if (range.type === 'rolling') {
    const start = new Date();
    start.setDate(start.getDate() - range.days);
    return { start: toLocalDateStr(start), end: toLocalDateStr(new Date()) };
  }
  return {
    start: toLocalDateStr(new Date(range.year, range.month, 1)),
    end:   toLocalDateStr(new Date(range.year, range.month + 1, 0)), // day 0 of next month = last day
  };
}

export function getCutoff(range: TimeRange): string {
  return getRangeBounds(range).start;
}

export function filterEntries(entries: DiaryEntry[], range: TimeRange) {
  const { start, end } = getRangeBounds(range);
  return entries.filter(e => e.date >= start && e.date <= end);
}

function sortByRatingThenDate(entries: DiaryEntry[]): DiaryEntry[] {
  return [...entries].sort((a, b) => {
    // 1. Highest rating first (null rating goes to bottom)
    const ra = a.rating ?? -1;
    const rb = b.rating ?? -1;
    if (rb !== ra) return rb - ra;
    // 2. Most recent date first
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    // 3. Alphabetical
    return a.title.localeCompare(b.title);
  });
}

export function getMonthStats(entries: DiaryEntry[], range: TimeRange): MonthStats {
  const filtered = filterEntries(entries, range);
  const sorted = sortByRatingThenDate(filtered);

  const rated = filtered.filter(e => e.rating !== null);

  return {
    year: range.type === 'month' ? range.year : 0,
    month: range.type === 'month' ? range.month : 0,
    label:
      range.type === 'month'
        ? `${MONTH_NAMES[range.month]} ${range.year}`
        : `Last ${range.days} Days`,
    top4: sorted.slice(0, 4),
    totalWatched: filtered.length,
    avgRating:
      rated.length > 0
        ? rated.reduce((s, e) => s + e.rating!, 0) / rated.length
        : null,
  };
}

export function getWindowStats(entries: DiaryEntry[], range: TimeRange): WindowStats {
  const filtered = filterEntries(entries, range);
  const sorted = sortByRatingThenDate(filtered);
  const rated = filtered.filter(e => e.rating !== null);

  const label =
    range.type === 'rolling'
      ? `Last ${range.days} Days`
      : `${MONTH_NAMES[range.month]} ${range.year}`;

  return {
    window: range.type === 'rolling' ? `${range.days}d` as any : '1m',
    label,
    topFilm: sorted[0] ?? null,
    totalWatched: filtered.length,
    avgRating:
      rated.length > 0
        ? rated.reduce((s, e) => s + e.rating!, 0) / rated.length
        : null,
    ratedCount: rated.length,
  };
}

/** One entry per day of the range, oldest first. */
export function getHeatmapData(
  entries: DiaryEntry[],
  range: TimeRange = { type: 'rolling', days: 29 },
): HeatmapDay[] {
  const countMap = new Map<string, number>();
  for (const e of entries) {
    countMap.set(e.date, (countMap.get(e.date) ?? 0) + 1);
  }

  const { start, end } = getRangeBounds(range);
  const today = toLocalDateStr(new Date());
  const result: HeatmapDay[] = [];

  const [y, m, d] = start.split('-').map(Number);
  for (const cur = new Date(y, m - 1, d); toLocalDateStr(cur) <= end; cur.setDate(cur.getDate() + 1)) {
    const dateStr = toLocalDateStr(cur);
    result.push({
      date: dateStr,
      count: countMap.get(dateStr) ?? 0,
      future: dateStr > today,
    });
  }

  return result;
}

export function getAvailableMonths(entries: DiaryEntry[]): { year: number; month: number; label: string }[] {
  const seen = new Set<string>();
  const months: { year: number; month: number; label: string }[] = [];

  for (const e of entries) {
    if (!e.date) continue;
    const [yr, mo] = e.date.split('-').map(Number);
    const key = `${yr}-${mo}`;
    if (!seen.has(key)) {
      seen.add(key);
      months.push({ year: yr, month: mo - 1, label: `${MONTH_NAMES[mo - 1]} ${yr}` });
    }
  }

  return months.sort((a, b) => b.year - a.year || b.month - a.month);
}

export function getRatingDistribution(entries: DiaryEntry[]): { rating: number; count: number }[] {
  const dist = new Map<number, number>();
  for (const e of entries) {
    if (e.rating !== null) {
      dist.set(e.rating, (dist.get(e.rating) ?? 0) + 1);
    }
  }
  const allRatings = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  return allRatings.map(r => ({ rating: r, count: dist.get(r) ?? 0 }));
}
