import { NextRequest, NextResponse } from 'next/server';
import { scrapeDiaryRSS } from '@/lib/scraper';

export const runtime = 'nodejs';
export const maxDuration = 30;

// Genres are fetched separately (/api/genres) for whichever month is picked.
export async function GET(req: NextRequest) {
  const username = req.nextUrl.searchParams.get('username')?.trim().toLowerCase();

  if (!username) {
    return NextResponse.json({ error: 'Username is required' }, { status: 400 });
  }

  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(username)) {
    return NextResponse.json({ error: 'Invalid username format' }, { status: 400 });
  }

  try {
    const { entries, cutOffMonth } = await scrapeDiaryRSS(username);
    return NextResponse.json({ entries, username, cutOffMonth });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch data';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
