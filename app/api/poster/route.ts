import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

/* Only proxy Letterboxd's own image hosts — never an open proxy. */
function isAllowedHost(host: string) {
  return (
    host === 'ltrbxd.com' ||
    host.endsWith('.ltrbxd.com') ||
    host === 'letterboxd.com' ||
    host.endsWith('.letterboxd.com')
  );
}

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('url');
  if (!raw) return NextResponse.json({ error: 'url is required' }, { status: 400 });

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid url' }, { status: 400 });
  }

  if (target.protocol !== 'https:' || !isAllowedHost(target.hostname)) {
    return NextResponse.json({ error: 'Host not allowed' }, { status: 400 });
  }

  try {
    const res = await fetch(target.href, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(8000),
    });

    // redirects are followed — make sure we still ended up somewhere allowed
    if (!isAllowedHost(new URL(res.url).hostname)) {
      return NextResponse.json({ error: 'Host not allowed' }, { status: 400 });
    }

    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/')) {
      return NextResponse.json({ error: 'Image not found' }, { status: 404 });
    }

    return new NextResponse(res.body, {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=86400, s-maxage=604800',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch image' }, { status: 502 });
  }
}
