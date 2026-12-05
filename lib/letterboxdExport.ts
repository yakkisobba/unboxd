import { unzipSync, strFromU8 } from 'fflate';
import type { DiaryEntry } from './scraper';

/**
 * Reads a Letterboxd data export in the browser — nothing is uploaded.
 * Letterboxd → Settings → Data → Export your data gives a .zip with
 * diary.csv (every diary entry) and profile.csv (username).
 *
 * diary.csv columns: Date, Name, Year, Letterboxd URI, Rating, Rewatch, Tags, Watched Date
 */

export interface ExportResult {
  entries: DiaryEntry[];
  username: string | null;
}

/** Minimal CSV parser: handles quoted fields, "" escapes and newlines inside quotes. */
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  text = text.replace(/^﻿/, ''); // strip BOM

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(f => f !== '')) rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  row.push(field);
  if (row.some(f => f !== '')) rows.push(row);
  return rows;
}

function toObjects(text: string): Record<string, string>[] {
  const [header, ...rows] = parseCSV(text);
  if (!header) return [];
  const keys = header.map(h => h.trim());
  return rows.map(r => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

function parseDiaryCSV(text: string): DiaryEntry[] {
  const rows = toObjects(text);
  if (rows.length && !('Name' in rows[0])) {
    throw new Error("That file doesn't look like Letterboxd's diary.csv.");
  }

  const entries: DiaryEntry[] = [];
  for (const r of rows) {
    const date = r['Watched Date'] || r['Date'];
    if (!r['Name'] || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

    const rating = parseFloat(r['Rating']);
    entries.push({
      title: r['Name'],
      year: r['Year'] ?? '',
      rating: isNaN(rating) || rating <= 0 ? null : rating,
      date,
      rewatch: (r['Rewatch'] ?? '').toLowerCase() === 'yes',
      slug: '',                       // looked up later from the boxd.it link
      posterUrl: null,
      uri: r['Letterboxd URI'] || undefined,
    });
  }
  return entries;
}

function parseProfileCSV(text: string): string | null {
  const [row] = toObjects(text);
  return row?.['Username'] || null;
}

export async function readLetterboxdExport(file: File): Promise<ExportResult> {
  const name = file.name.toLowerCase();

  if (name.endsWith('.csv')) {
    return { entries: parseDiaryCSV(await file.text()), username: null };
  }

  if (!name.endsWith('.zip')) {
    throw new Error('Upload the .zip from Letterboxd (or the diary.csv inside it).');
  }

  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      // only unpack the two files we need (the zip also has reviews, lists, etc.)
      filter: f => /(^|\/)(diary|profile)\.csv$/i.test(f.name),
    });
  } catch {
    throw new Error("Couldn't open that zip file.");
  }

  const find = (n: string) => Object.keys(files).find(k => k.toLowerCase().endsWith(n));
  const diaryKey = find('diary.csv');
  if (!diaryKey) throw new Error('No diary.csv found in that zip. Is it a Letterboxd export?');

  const profileKey = find('profile.csv');
  return {
    entries: parseDiaryCSV(strFromU8(files[diaryKey])),
    username: profileKey ? parseProfileCSV(strFromU8(files[profileKey])) : null,
  };
}

/**
 * Combine the export with RSS entries. RSS entries win when both have the same
 * film on the same day, because they already carry the slug and poster.
 * RSS may also have films logged after the export was made.
 */
export function mergeEntries(fromExport: DiaryEntry[], fromRss: DiaryEntry[]): DiaryEntry[] {
  const key = (e: DiaryEntry) => `${e.title.toLowerCase()}|${e.date}`;
  const rssKeys = new Set(fromRss.map(key));
  return [...fromRss, ...fromExport.filter(e => !rssKeys.has(key(e)))]
    .sort((a, b) => b.date.localeCompare(a.date));
}
