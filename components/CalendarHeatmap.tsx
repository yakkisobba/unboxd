'use client';

import type { HeatmapDay } from '@/lib/stats';

function getColor(count: number): string {
  if (count === 0) return 'var(--heatmap-empty)';
  if (count === 1) return 'var(--heatmap-1)';
  if (count === 2) return 'var(--heatmap-2)';
  if (count === 3) return 'var(--heatmap-3)';
  return 'var(--heatmap-4)';
}

interface Props {
  data: HeatmapDay[];
  totalFilms: number;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']; // Sunday first, like a wall calendar
const S = 'clamp(8px, 2.6vw, 19px)';                 // cell size — grows with the screen
const G = 'clamp(2px, 0.5vw, 4px)';                  // gap
const LEGEND_S = 10;

/**
 * Calendar layout: 7 columns (Sun → Sat), days run left → right,
 * one week per row. The first day sits under its weekday.
 */
export default function CalendarHeatmap({ data }: Props) {
  // data is one entry per day of the period, oldest first, keyed by local date
  const days = data.map(d => ({
    date: new Date(`${d.date}T00:00:00`),
    count: d.count,
    future: !!d.future,
  }));

  const leadingBlanks = days.length ? days[0].date.getDay() : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%', alignItems: 'center' }}>

      {/* legend */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 10, color: 'var(--text-dim)', fontFamily: 'var(--font-display)' }}>
        <span>less</span>
        {[0, 1, 2, 3, 4].map(i => (
          <div key={i} style={{ width: LEGEND_S, height: LEGEND_S, borderRadius: 2, background: getColor(i) }} />
        ))}
        <span>more</span>
      </div>

      {/* calendar */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: `repeat(7, ${S})`,
        gap: G,
      }}>
        {WEEKDAYS.map((w, i) => (
          <div key={`h${i}`} style={{
            textAlign: 'center',
            fontSize: 'clamp(0.45rem, 1.4vw, 0.6rem)',
            fontFamily: 'var(--font-display)',
            color: 'var(--text-dim)',
            lineHeight: 1.4,
          }}>
            {w}
          </div>
        ))}

        {Array.from({ length: leadingBlanks }, (_, i) => <div key={`b${i}`} />)}

        {days.map((day, i) => (
          <div
            key={i}
            title={`${day.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${
              day.future ? 'not yet' : `${day.count} film${day.count !== 1 ? 's' : ''}`
            }`}
            style={{
              width: S,
              height: S,
              borderRadius: 3,
              background: day.future ? 'transparent' : getColor(day.count),
              border: day.future ? '1px dashed var(--border)' : 'none',
              cursor: day.count > 0 ? 'pointer' : 'default',
              transition: 'opacity 0.15s',
            }}
            onMouseEnter={e => { if (day.count > 0) e.currentTarget.style.opacity = '0.6'; }}
            onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
          />
        ))}
      </div>
    </div>
  );
}
