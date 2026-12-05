'use client';

interface Props {
  genre: string | null;
}

export default function TopGenre({ genre }: Props) {
  return (
    <div style={{
      fontFamily: 'var(--font-display)',
      // inherits the stat-number size from the page; long names a bit smaller
      fontSize: genre && genre.length > 10 ? '0.85em' : 'inherit',
      fontWeight: 700,
      color: genre ? 'var(--text)' : 'var(--text-dim)',
      lineHeight: 1,
    }}>
      {genre ?? '—'}
    </div>
  );
}