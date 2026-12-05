import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_SLUGS = 40;
const CONCURRENCY = 6; // be gentle with Letterboxd

interface FilmInfo { genres: string[]; poster: string | null }

/** Film pages carry the poster in their JSON-LD block ("image": "https://a.ltrbxd.com/…"). */
function findPoster(html: string): string | null {
  const m = html.match(/"image"\s*:\s*"(https:\/\/a\.ltrbxd\.com\/[^"]+)"/);
  return m ? m[1].replace(/\\\//g, '/') : null;
}

const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' };

/**
 * Films from an uploaded export only have a boxd.it link (to the diary entry).
 * It redirects to letterboxd.com/USER/film/SLUG/…, which gives us the slug.
 */
async function slugFromBoxdCode(code: string): Promise<string | null> {
  try {
    const res = await fetch(`https://boxd.it/${code}`, {
      headers: HEADERS,
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
    });
    const final = new URL(res.url);
    if (final.hostname !== 'letterboxd.com') return null;
    const m = final.pathname.match(/\/film\/([a-z0-9-]+)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

async function fetchFilmInfo(slug: string): Promise<FilmInfo> {
  try {
    const res = await fetch(`https://letterboxd.com/film/${slug}/`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { genres: [], poster: null };
    const html = await res.text();
    const $ = cheerio.load(html);
    const genres: string[] = [];
    $('a[href^="/films/genre/"]').each((_, el) => {
      const text = $(el).text().trim();
      if (text) genres.push(text);
    });
    return { genres: Array.from(new Set(genres)), poster: findPoster(html) };
  } catch {
    return { genres: [], poster: null };
  }
}

/**
 * GET /api/genres?slugs=a,b,boxd:AbC1
 *   Each item is a film slug, or "boxd:CODE" for a boxd.it link (uploaded export).
 *   → { genres: { a: ['Drama', …] }, posters: { a: 'https://…' }, slugs: { 'boxd:AbC1': 'past-lives' } }
 *   Results are keyed by the item exactly as it was sent.
 */
export async function GET(req: NextRequest) {
  const items = Array.from(new Set(
    (req.nextUrl.searchParams.get('slugs') ?? '')
      .split(',')
      .map(s => s.trim())
      .filter(s => /^[a-z0-9-]{1,120}$/.test(s) || /^boxd:[A-Za-z0-9]{1,16}$/.test(s)),
  )).slice(0, MAX_SLUGS);

  const genres: Record<string, string[]> = {};
  const posters: Record<string, string | null> = {};
  const slugs: Record<string, string | null> = {};
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const item = items[next++];
      const slug = item.startsWith('boxd:') ? await slugFromBoxdCode(item.slice(5)) : item;
      if (item.startsWith('boxd:')) slugs[item] = slug;
      const info = slug ? await fetchFilmInfo(slug) : { genres: [], poster: null };
      genres[item] = info.genres;
      posters[item] = info.poster;
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  return NextResponse.json({ genres, posters, slugs }, {
    headers: { 'Cache-Control': 'public, s-maxage=86400' },
  });
}
