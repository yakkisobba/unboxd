import type { DiaryEntry } from './scraper';

/** The current month's box stays sealed until this day of the month. */
export const MIN_DAYS_TO_UNBOX = 7;

/** How many months back the shelf goes (the scraper fetches 12 months). */
export const MONTHS_ON_SHELF = 12;

const NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export interface MonthOption {
  year: number;
  month: number;      // 0-indexed
  label: string;      // "November 2026"
  name: string;       // "November"
  short: string;      // "NOV"
  count: number;      // films logged that month
  inProgress: boolean;
  locked: boolean;    // current month, not enough days yet
  cutOff: boolean;    // the RSS feed ran out partway through it — needs the export
  daysLeft: number;   // days until it unlocks
}

/**
 * Newest month first, starting with the current month and going back to the
 * oldest month we have entries for (max MONTHS_ON_SHELF). The RSS feed only
 * has ~50 entries, so months older than that are unknown, not empty.
 */
export function getMonthOptions(
  entries: DiaryEntry[],
  today = new Date(),
  cutOffMonth: string | null = null,   // "YYYY-MM" the feed cut off (see scrapeDiaryRSS)
): MonthOption[] {
  const counts = new Map<string, number>();
  let oldestKey: string | null = null;
  for (const e of entries) {
    if (!e.date) continue;
    const key = e.date.slice(0, 7); // YYYY-MM
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!oldestKey || key < oldestKey) oldestKey = key;
  }
  // show the cut-off month on the shelf too, so it's clear why it's missing
  if (cutOffMonth && (!oldestKey || cutOffMonth < oldestKey)) oldestKey = cutOffMonth;

  const options: MonthOption[] = [];
  for (let i = 0; i < MONTHS_ON_SHELF; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const year = d.getFullYear();
    const month = d.getMonth();
    const key = `${year}-${String(month + 1).padStart(2, '0')}`;
    if (i > 0 && (!oldestKey || key < oldestKey)) break; // no data that far back
    const inProgress = i === 0;
    const locked = inProgress && today.getDate() < MIN_DAYS_TO_UNBOX;

    options.push({
      year,
      month,
      label: `${NAMES[month]} ${year}`,
      name: NAMES[month],
      short: NAMES[month].slice(0, 3).toUpperCase(),
      count: counts.get(key) ?? 0,
      inProgress,
      locked,
      cutOff: key === cutOffMonth && !counts.get(key),
      daysLeft: locked ? MIN_DAYS_TO_UNBOX - today.getDate() : 0,
    });
  }
  return options;
}

export function canOpen(o: MonthOption) {
  return !o.locked && !o.cutOff && o.count > 0;
}

/** Newest month that can be opened. */
export function pickDefaultMonth(options: MonthOption[]): MonthOption | null {
  return options.find(canOpen) ?? null;
}
