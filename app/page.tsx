'use client';

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import type { DiaryEntry } from '@/lib/scraper';
import {
  getMonthStats,
  getWindowStats,
  getHeatmapData,
  filterEntries,
} from '@/lib/stats';
import { downloadUnboxdImage } from '@/lib/exportImage';
import { getMonthOptions, pickDefaultMonth, MIN_DAYS_TO_UNBOX, type MonthOption } from '@/lib/months';
import MonthShelf from '@/components/MonthShelf';
import ExportUpload from '@/components/ExportUpload';
import UnboxingLoader from '@/components/UnboxingLoader';
import { readLetterboxdExport, mergeEntries } from '@/lib/letterboxdExport';
import CalendarHeatmap from '@/components/CalendarHeatmap';
import FilmCard from '@/components/FilmCard';
import StarRating from '@/components/StarRating';
import TopGenre from '@/components/TopGenre';


// opening = data is in, the unboxing animation is finishing
type AppState = 'idle' | 'loading' | 'opening' | 'done' | 'error';

/** Key used to look a film up: its slug, or "boxd:CODE" for export entries (no slug yet). */
function filmKey(e: DiaryEntry): string {
  if (e.slug) return e.slug;
  const code = e.uri?.match(/boxd\.it\/([A-Za-z0-9]+)/)?.[1];
  return code ? `boxd:${code}` : '';
}

function Panel({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-lg)',
      padding: 'clamp(0.4rem, 2vw, 1rem)',
      ...style,
    }}>
      {children}
    </div>
  );
}

function PanelLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      fontSize: 'clamp(0.48rem, 1.8vw, 0.65rem)',
      fontFamily: 'var(--font-display)',
      color: 'var(--text-dim)',
      textTransform: 'uppercase',
      letterSpacing: '0.08em',
      marginBottom: 'clamp(0.25rem, 1.5vw, 0.6rem)',
    }}>
      {children}
    </div>
  );
}

/* number size shared by the stat cards and Top Genre */
const STAT_FONT_SIZE = 'clamp(1.1rem, 4.4vw, 2.6rem)';

function StatCard({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <Panel style={{
      display: 'flex',
      flexDirection: 'column',
      padding: 'clamp(0.55rem, 2.3vw, 1.2rem) clamp(0.45rem, 1.8vw, 1rem)',
    }}>
      <div style={{
        fontSize: 'clamp(0.5rem, 1.9vw, 0.72rem)',
        fontFamily: 'var(--font-display)',
        color: 'var(--text-dim)',
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        marginBottom: 'clamp(0.25rem, 1.4vw, 0.65rem)',
      }}>
        {label}
      </div>
      {/* number and stars share one row to keep the card short */}
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.1rem 0.4rem' }}>
        <div style={{
          fontFamily: 'var(--font-display)',
          fontSize: STAT_FONT_SIZE,
          fontWeight: 700,
          lineHeight: 1,
          color: 'var(--text)',
        }}>
          {value}
        </div>
        {sub && <div style={{ display: 'flex', alignItems: 'center' }}>{sub}</div>}
      </div>
    </Panel>
  );
}

function BoxFrame({ children }: { children: React.ReactNode }) {
  const STROKE = 3;

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {/* left flap */}
      <div style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: 'clamp(40px, 10vw, 180px)',
        height: STROKE,
        background: 'var(--accent)',
        transformOrigin: 'left center',
        transform: 'rotate(-18deg) translateY(-2px)',
      }} />
      {/* right flap */}
      <div style={{
        position: 'absolute',
        top: 0,
        right: 0,
        width: 'clamp(40px, 10vw, 180px)',
        height: STROKE,
        background: 'var(--accent)',
        transformOrigin: 'right center',
        transform: 'rotate(18deg) translateY(-2px)',
      }} />
      {/* box body */}
      <div style={{
        border: `${STROKE}px solid var(--accent)`,
        borderTop: 'none',
        borderRadius: '0 0 var(--radius-lg) var(--radius-lg)',
        padding: 'clamp(0.5rem, 2.5vw, 1.25rem)',
      }}>
        {children}
      </div>
    </div>
  );
}

export default function Home() {
  const [username, setUsername]     = useState('');
  const [inputValue, setInputValue] = useState('');
  const [state, setState]           = useState<AppState>('idle');
  const [error, setError]           = useState('');
  const [entries, setEntries]       = useState<DiaryEntry[]>([]);
  const [selected, setSelected]     = useState<{ year: number; month: number } | null>(null);
  const [genreCache, setGenreCache] = useState<Record<string, string[]>>({});
  const [posterCache, setPosterCache] = useState<Record<string, string | null>>({});
  const [slugCache, setSlugCache]     = useState<Record<string, string | null>>({});
  const [fromExport, setFromExport]   = useState(false);
  const [exportBusy, setExportBusy]   = useState(false);
  const [exportError, setExportError] = useState('');
  const [loaderSubject, setLoaderSubject] = useState('');
  const [cutOffMonth, setCutOffMonth] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const genreRequested = useRef<Set<string>>(new Set());

  /* ── months ── */
  const monthOptions = useMemo(() => getMonthOptions(entries, new Date(), cutOffMonth), [entries, cutOffMonth]);
  const selectedOption: MonthOption | null =
    monthOptions.find(o => selected && o.year === selected.year && o.month === selected.month) ?? null;
  const selectedRange = selectedOption
    ? { type: 'month' as const, year: selectedOption.year, month: selectedOption.month }
    : { type: 'rolling' as const, days: 30 };
  const periodLabel = selectedOption
    ? `${selectedOption.label}${selectedOption.inProgress ? ' (so far)' : ''}`
    : 'the last 30 days';

  const handleSearch = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const u = inputValue.trim().replace(/^@/, '');
    if (!u) return;
    setState('loading'); setError(''); setEntries([]); setLoaderSubject(`@${u}`);
    try {
      const res  = await fetch(`/api/scrape?username=${encodeURIComponent(u)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch data');
      setEntries(data.entries);
      setUsername(data.username);
      setCutOffMonth(data.cutOffMonth ?? null);
      const def = pickDefaultMonth(getMonthOptions(data.entries, new Date(), data.cutOffMonth ?? null));
      setSelected(def ? { year: def.year, month: def.month } : null);
      setState('opening');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setState('error');
    }
  }, [inputValue]);

  /* ── uploaded Letterboxd export (read in the browser) ── */
  const handleExportFile = useCallback(async (file: File) => {
    setExportBusy(true); setExportError('');
    if (state !== 'done') setLoaderSubject('your export');
    try {
      const exp = await readLetterboxdExport(file);
      if (exp.entries.length === 0) throw new Error('No diary entries found in that export.');

      const current = state === 'done' ? username : '';
      if (current && exp.username && exp.username.toLowerCase() !== current.toLowerCase()) {
        throw new Error(`That export belongs to @${exp.username}, not @${current}.`);
      }
      const user = exp.username ?? (current || inputValue.trim().replace(/^@/, '') || 'you');

      // RSS still helps: it has posters, and films logged after the export was made
      let rss: DiaryEntry[] = state === 'done' ? entries : [];
      if (state !== 'done' && exp.username) {
        try {
          const res = await fetch(`/api/scrape?username=${encodeURIComponent(exp.username)}`);
          if (res.ok) rss = (await res.json()).entries ?? [];
        } catch { /* export alone is enough */ }
      }

      const merged = mergeEntries(exp.entries, rss);
      setEntries(merged);
      setUsername(user);
      setFromExport(true);
      setCutOffMonth(null); // the export has every month in full
      const def = pickDefaultMonth(getMonthOptions(merged));
      setSelected(def ? { year: def.year, month: def.month } : null);
      setError('');
      // from the home page, play the unboxing; on the dashboard, just update
      setState(state === 'done' ? 'done' : 'opening');
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : "Couldn't read that file.");
    } finally {
      setExportBusy(false);
    }
  }, [state, username, entries, inputValue]);

  const windowStats     = getWindowStats(entries, selectedRange);
  const monthStats = getMonthStats(entries, selectedRange);
  const heatmapData = getHeatmapData(entries, selectedRange);

  // everything in the box describes the picked month
  const windowEntries = filterEntries(entries, selectedRange);
  const totalRated    = windowStats.ratedCount;
  const avgRating     = windowStats.avgRating;
  const rewatches     = windowEntries.filter(e => e.rewatch).length;

  /* ── top genre for the picked month (fetched on demand, cached per film) ── */
  const monthSlugs = Array.from(new Set(windowEntries.map(filmKey).filter(Boolean))).slice(0, 40);
  const missingSlugs = monthSlugs.filter(s => !(s in genreCache));
  const genreLoading = state === 'done' && missingSlugs.length > 0;
  const missingKey = missingSlugs.join(',');

  useEffect(() => {
    const toFetch = missingKey.split(',').filter(s => s && !genreRequested.current.has(s));
    if (toFetch.length === 0) return;
    toFetch.forEach(s => genreRequested.current.add(s));

    fetch(`/api/genres?slugs=${encodeURIComponent(toFetch.join(','))}`)
      .then(r => (r.ok ? r.json() : { genres: {}, posters: {} }))
      .catch(() => ({ genres: {}, posters: {} }))
      .then(({ genres, posters, slugs }: {
        genres: Record<string, string[]>;
        posters?: Record<string, string | null>;
        slugs?: Record<string, string | null>;
      }) => {
        // export entries have no poster or slug yet — use what the film page gave
        if (posters) setPosterCache(prev => ({ ...prev, ...posters }));
        if (slugs) setSlugCache(prev => ({ ...prev, ...slugs }));
        // mark every requested film as done, even ones that failed
        setGenreCache(prev => {
          const next = { ...prev };
          for (const s of toFetch) next[s] = genres?.[s] ?? [];
          return next;
        });
      });
  }, [missingKey]);

  const topGenre = useMemo(() => {
    const freq = new Map<string, number>();
    for (const slug of monthSlugs) {
      for (const g of genreCache[slug] ?? []) freq.set(g, (freq.get(g) ?? 0) + 1);
    }
    return Array.from(freq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genreCache, monthSlugs.join(',')]);

  const handleDownload = async () => {
    if (!exportRef.current || downloading) return;
    setDownloading(true);
    try {
      await downloadUnboxdImage(exportRef.current, {
        username,
        periodLabel,
        fileTag: selectedOption
          ? `${selectedOption.year}-${String(selectedOption.month + 1).padStart(2, '0')}`
          : 'last-30-days',
      });
    } catch (err) {
      console.error(err);
      alert('Could not create the image. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const finishOpening = useCallback(() => setState('done'), []);

  const resetToLanding = () => {
    setState('idle'); setEntries([]); setUsername(''); setSelected(null);
    setFromExport(false); setExportError(''); setCutOffMonth(null);
  };

  /* ── LANDING (+ unboxing screen while loading) ── */
  const showLoader = state === 'loading' || state === 'opening' || (exportBusy && state !== 'done');
  if (state !== 'done') return (
    <main style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 'clamp(1rem, 5vw, 2rem)',
      position: 'relative',
      zIndex: 1,
    }}>
      {showLoader && (
        <UnboxingLoader
          subject={loaderSubject}
          done={state === 'opening'}
          onDone={finishOpening}
        />
      )}

      <div className="fade-up" style={{ marginBottom: 'clamp(2rem, 8vw, 3.5rem)', textAlign: 'center' }}>
        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(3.5rem, 18vw, 8rem)',
          fontWeight: 800,
          lineHeight: 0.95,
          letterSpacing: '-1px',
        }}>
          <span style={{ color: 'var(--text-muted)' }}>un</span>
          <span style={{ color: 'var(--accent)' }}>[boxd]</span>
        </h1>
        <p style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(0.6rem, 2.5vw, 0.85rem)',
          color: 'var(--text-dim)',
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          marginTop: '0.8rem',
          textAlign: 'right',
        }}>
          your letterboxd diary, unwrapped
        </p>
      </div>

      <form onSubmit={handleSearch} className="fade-up-1" style={{
        display: 'flex',
        gap: '0.5rem',
        width: '100%',
        maxWidth: 380,
      }}>
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: '0 0.75rem',
            transition: 'border-color 0.15s',
          }}
          onFocusCapture={e => (e.currentTarget.style.borderColor = 'rgba(244,238,20,0.4)')}
          onBlurCapture={e => (e.currentTarget.style.borderColor = 'var(--border)')}
        >
          <span style={{ color: 'var(--text-dim)', fontSize: '1rem', marginRight: '0.4rem', fontFamily: 'var(--font-display)' }}>@</span>
          <input
            type="text"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            placeholder="username"
            disabled={state === 'loading'}
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text)',
              fontSize: '1rem',
              fontFamily: 'var(--font-display)',
              width: '100%',
              padding: '0.75rem 0',
            }}
          />
        </div>
        <button
          type="submit"
          disabled={state === 'loading' || !inputValue.trim()}
          style={{
            background: inputValue.trim() ? 'var(--accent)' : 'var(--bg-elevated)',
            color: inputValue.trim() ? '#0f0f0f' : 'var(--text-dim)',
            border: '1px solid ' + (inputValue.trim() ? 'var(--accent)' : 'var(--border)'),
            borderRadius: 'var(--radius-md)',
            padding: '0 1.1rem',
            fontSize: '0.9rem',
            fontWeight: 700,
            fontFamily: 'var(--font-display)',
            cursor: inputValue.trim() ? 'pointer' : 'default',
            transition: 'all 0.15s',
            whiteSpace: 'nowrap',
          }}
        >
          {state === 'loading' ? '···' : 'Go'}
        </button>
      </form>

      <div className="fade-up-2" style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
        <ExportUpload variant="landing" onFile={handleExportFile} busy={exportBusy} error={exportError} />
      </div>

      {state === 'error' && (
        <p className="fade-up" style={{ marginTop: '1rem', color: 'var(--red)', fontSize: '0.85rem', fontFamily: 'var(--font-display)' }}>
          {error}
        </p>
      )}

      <div style={{
        position: 'absolute',
        bottom: '1.25rem',
        left: '1rem',
        right: '1rem',
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: 'clamp(0.55rem, 1.8vw, 0.7rem)',
        color: 'var(--text-dim)',
        fontFamily: 'var(--font-display)',
        flexWrap: 'wrap',
        gap: '0.25rem',
      }}>
        <span>data sourced from letterboxd.com · not affiliated</span>
        <a
  href="https://letterboxd.com/yakisobaa"
  target="_blank"
  rel="noopener noreferrer"
  style={{
    color: 'var(--text-dim)',
    textDecoration: 'none',
  }}
>
  by yakisobaa
</a>
      </div>
    </main>
  );

  /* ── EMPTY ── */
  if (entries.length === 0) return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem', zIndex: 1, position: 'relative' }}>
      <div style={{ textAlign: 'center' }}>
        <p style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: '1.1rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
          No diary entries found for @{username}.
        </p>
        <p style={{ fontSize: '0.75rem', fontFamily: 'var(--font-display)', color: 'var(--text-dim)', marginBottom: '1.5rem' }}>
          Make sure your diary is public and you've logged some films.
        </p>
        <button onClick={resetToLanding} style={{
          background: 'transparent',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-md)',
          color: 'var(--text-muted)',
          fontSize: '0.8rem',
          fontFamily: 'var(--font-display)',
          padding: '0.5rem 1rem',
          cursor: 'pointer',
        }}>
          ← back
        </button>
      </div>
    </main>
  );

  /* ── SEALED: only films this month, and it's too early to open it ── */
  if (!selectedOption) {
    const current = monthOptions[0];
    return (
      <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem', zIndex: 1, position: 'relative' }}>
        <div className="fade-up" style={{ textAlign: 'center', maxWidth: 360 }}>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 700, color: 'var(--text)', marginBottom: '0.5rem' }}>
            @{username}&apos;s {current.name} box is still sealed.
          </p>
          <p style={{ fontSize: '0.8rem', fontFamily: 'var(--font-display)', color: 'var(--text-muted)', marginBottom: '1.5rem', lineHeight: 1.5 }}>
            Boxes open on day {MIN_DAYS_TO_UNBOX} of the month. Come back in {current.daysLeft} day{current.daysLeft === 1 ? '' : 's'}.
          </p>
          <button onClick={resetToLanding} style={{
            background: 'transparent',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            color: 'var(--text-muted)',
            fontSize: '0.8rem',
            fontFamily: 'var(--font-display)',
            padding: '0.5rem 1rem',
            cursor: 'pointer',
          }}>
            ← back
          </button>
        </div>
      </main>
    );
  }

  /* ── DASHBOARD ── */

  return (
    <main style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 'clamp(0.75rem, 3vw, 2.5rem) clamp(0.5rem, 3vw, 2rem)',
      position: 'relative',
      zIndex: 1,
    }}>
      {/* centred column — narrower on mobile so BoxFrame has breathing room */}
      <div style={{ maxWidth: 760, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>

        {/* everything inside exportRef ends up in the downloaded image */}
        <div ref={exportRef} style={{
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}>

        {/* header */}
        <div className="fade-up" style={{
          marginBottom: 'clamp(0.75rem, 3vw, 1.75rem)',
          textAlign: 'center',
        }}>
          <h1 style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(1.5rem, 7vw, 4rem)',
            fontWeight: 800,
            lineHeight: 0.95,
            color: 'var(--accent)',
            margin: 0,
          }}>
            {username}
          </h1>
          <div style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(1rem, 3vw, 1.75rem)',
            fontWeight: 700,
            marginTop: '0.15rem',
          }}>
            <span style={{ color: 'var(--text-muted)' }}>un</span>
            <span style={{ color: 'var(--accent)' }}>[boxd]</span>
          </div>
          <div style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(0.55rem, 1.8vw, 0.8rem)',
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.18em',
            marginTop: 'clamp(0.3rem, 1vw, 0.5rem)',
          }}>
            {selectedOption.name} {selectedOption.year}
            {selectedOption.inProgress && <span style={{ color: 'var(--text-dim)' }}> · so far</span>}
          </div>
        </div>

        {/* ── BoxFrame — centred, max-width tightened on mobile ── */}
        <div key={`${selectedOption.year}-${selectedOption.month}`} className="fade-up-1" style={{
          maxWidth: 'min(100%, 700px)',
          width: '100%',
        }}>
          <BoxFrame>

            {/* stat row — 4 cols always, font/padding shrink via clamp */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 'clamp(0.2rem, 1.2vw, 0.5rem)',
              marginBottom: 'clamp(0.3rem, 1.5vw, 0.75rem)',
            }}>
              <StatCard label="Logged"    value={windowStats.totalWatched} />
              <StatCard label="Rated"     value={totalRated} />
              <StatCard label="Rewatches" value={rewatches} />
              <StatCard
                label="Avg"
                value={avgRating ? avgRating.toFixed(1) : '—'}
                sub={avgRating
                  ? <StarRating rating={Math.round(avgRating * 2) / 2} size="md" />
                  : undefined}
              />
            </div>

            {/* lower section — flex-wrap approach for responsive 2-col */}
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 'clamp(0.3rem, 1.5vw, 0.75rem)',
              alignItems: 'stretch',
            }}>
              {/* four favourites — full width on mobile, 62% on wider */}
              <Panel style={{
                display: 'flex',
                flexDirection: 'column',
                flex: '1 1 clamp(180px, 55%, 999px)',
              }}>
                <PanelLabel>{selectedOption.name}&apos;s Four Favourites</PanelLabel>
                {monthStats?.top4?.length ? (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gridTemplateRows: '1fr 1fr',
                    gap: 'clamp(0.2rem, 1.5vw, 0.5rem)',
                    flex: 1,
                  }}>
                    {monthStats.top4.map((e, i) => (
                      <FilmCard
                        key={`${e.title}-${i}`}
                        entry={{
                          ...e,
                          slug: e.slug || slugCache[filmKey(e)] || '',
                          posterUrl: e.posterUrl ?? posterCache[filmKey(e)] ?? null,
                        }}
                        rank={i + 1}
                      />
                    ))}
                  </div>
                ) : (
                  <div style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-dim)',
                    fontSize: 'clamp(0.6rem, 2vw, 0.8rem)',
                    fontFamily: 'var(--font-display)',
                    padding: '1.5rem 0',
                  }}>
                    no films this month
                  </div>
                )}
              </Panel>

              {/* right column — full width on mobile, remaining space on wider */}
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'clamp(0.3rem, 1.5vw, 0.75rem)',
                flex: '1 1 clamp(120px, 30%, 999px)',
              }}>
                <Panel style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <PanelLabel>Watch Activity</PanelLabel>
                  <CalendarHeatmap data={heatmapData} totalFilms={windowStats.totalWatched} />
                </Panel>

                <Panel style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  minHeight: 'clamp(50px, 8vw, 100px)',
                }}>
                  <PanelLabel>Top Genre </PanelLabel>
                  <div style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: STAT_FONT_SIZE,
                    fontWeight: 700,
                    color: 'var(--text)',
                    lineHeight: 1,
                  }}>
                    
                    <TopGenre genre={genreLoading ? '···' : topGenre} />
                  </div>
                </Panel>
              </div>
            </div>

          </BoxFrame>
        </div>

        </div>{/* /exportRef */}

        {/* month picker — not part of the image */}
        <div className="fade-up-2" style={{ width: '100%', maxWidth: 'min(100%, 700px)', marginTop: 'clamp(1rem, 3vw, 1.75rem)' }}>
          <MonthShelf
            options={monthOptions}
            selected={selected}
            onSelect={o => setSelected({ year: o.year, month: o.month })}
          />
          {!fromExport && (
            <ExportUpload variant="shelf" onFile={handleExportFile} busy={exportBusy} error={exportError} />
          )}
        </div>

        {/* footer row */}
        <div className="fade-up-2" style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingTop: 'clamp(0.6rem, 2vw, 1.25rem)',
          flexWrap: 'wrap',
          gap: '0.5rem',
          maxWidth: 'min(100%, 700px)',
          width: '100%',
        }}>
          <span style={{
            fontSize: 'clamp(0.55rem, 1.5vw, 0.7rem)',
            color: 'var(--text-dim)',
            fontFamily: 'var(--font-display)',
            lineHeight: 1.6,
          }}>
            un[boxd] shows your Letterboxd diary for {periodLabel}.<br />
            Not affiliated with Letterboxd.
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              onClick={resetToLanding}
              style={{
                background: 'var(--bg-card)',
                color: 'var(--text)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: 'clamp(0.35rem, 1vw, 0.55rem) clamp(0.6rem, 2vw, 1.25rem)',
                fontSize: 'clamp(0.7rem, 1.8vw, 0.85rem)',
                fontWeight: 700,
                fontFamily: 'var(--font-display)',
                cursor: 'pointer',
                transition: 'border-color 0.15s',
              }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = 'rgba(244,238,20,0.35)')}
              onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border)')}
            >
              Back
            </button>
            <button
              onClick={handleDownload}
              disabled={downloading || genreLoading}
              style={{
                background: 'var(--accent)',
                color: '#0f0f0f',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                padding: 'clamp(0.35rem, 1vw, 0.55rem) clamp(0.6rem, 2vw, 1.25rem)',
                fontSize: 'clamp(0.7rem, 1.8vw, 0.85rem)',
                fontWeight: 700,
                fontFamily: 'var(--font-display)',
                cursor: downloading || genreLoading ? 'wait' : 'pointer',
                opacity: downloading || genreLoading ? 0.6 : 1,
                transition: 'opacity 0.15s',
              }}
            >
              {downloading ? 'Saving···' : 'Download'}
            </button>
          </div>
        </div>

      </div>
    </main>
  );
}