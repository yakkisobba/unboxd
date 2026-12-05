'use client';

import { useEffect, useRef } from 'react';
import { canOpen, MIN_DAYS_TO_UNBOX, type MonthOption } from '@/lib/months';

interface Props {
  options: MonthOption[];                       // newest first (from getMonthOptions)
  selected: { year: number; month: number } | null;
  onSelect: (o: MonthOption) => void;
}

/**
 * A shelf of little cardboard boxes, one per month. The picked month's box is
 * open (yellow flaps, like the big box). The current month stays taped shut
 * until MIN_DAYS_TO_UNBOX days have passed.
 */
export default function MonthShelf({ options, selected, onSelect }: Props) {
  const rowRef = useRef<HTMLDivElement>(null);
  const items = [...options].reverse(); // oldest → newest, left → right

  const isSelected = (o: MonthOption) =>
    !!selected && o.year === selected.year && o.month === selected.month;

  // keep the open box centred in the shelf (without scrolling the page)
  useEffect(() => {
    const row = rowRef.current;
    const el = row?.querySelector<HTMLElement>('[data-open="true"]');
    if (!row || !el) return;
    row.scrollTo({ left: el.offsetLeft - row.clientWidth / 2 + el.offsetWidth / 2, behavior: 'smooth' });
  }, [selected?.year, selected?.month]);

  // ← / → move between boxes that can be opened
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const idx = items.findIndex(isSelected);
    const step = e.key === 'ArrowRight' ? 1 : -1;
    for (let i = idx + step; i >= 0 && i < items.length; i += step) {
      if (canOpen(items[i])) {
        onSelect(items[i]);
        rowRef.current?.querySelectorAll<HTMLElement>('.ms-box')[i]?.focus();
        break;
      }
    }
  };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <style>{CSS}</style>

      <div className="ms-title">pick a box to unbox</div>

      <div ref={rowRef} className="ms-row" role="group" aria-label="Choose a month" onKeyDown={onKeyDown}>
        {items.map((o, i) => {
          const open = isSelected(o);
          const empty = !o.locked && !o.cutOff && o.count === 0;
          const showYear = i === 0 || o.month === 0;

          const caption = o.locked
            ? `opens in ${o.daysLeft}d`
            : o.cutOff
              ? 'needs export'
              : empty
              ? 'empty'
              : `${o.count} film${o.count === 1 ? '' : 's'}`;

          const title = o.locked
            ? `${o.name} is still sealed — it unboxes on ${o.name.slice(0, 3)} ${MIN_DAYS_TO_UNBOX}`
            : o.cutOff
              ? `Letterboxd only shares your latest 50 films, so ${o.name} isn't complete. Upload your Letterboxd export to see it.`
              : empty
              ? `No films logged in ${o.label}`
              : `${o.label}${o.inProgress ? ' (so far)' : ''} · ${caption}`;

          return (
            <button
              key={`${o.year}-${o.month}`}
              type="button"
              className={`ms-box${open ? ' is-open' : ''}${o.locked ? ' is-locked' : ''}${empty ? ' is-empty' : ''}${o.cutOff ? ' is-cutoff' : ''}`}
              data-open={open}
              aria-pressed={open}
              aria-label={title}
              title={title}
              disabled={!canOpen(o)}
              onClick={() => onSelect(o)}
            >
              {showYear && <span className="ms-year">{o.year}</span>}

              <span className="ms-lid">
                <span className="ms-flap ms-flap-l" />
                <span className="ms-flap ms-flap-r" />
              </span>

              <span className="ms-body">
                {o.locked && <span className="ms-tape" />}
                <span className="ms-month">{o.short}</span>
              </span>

              <span className="ms-cap">{caption}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const CSS = `
.ms-title {
  font-family: var(--font-display);
  font-size: clamp(0.5rem, 1.6vw, 0.65rem);
  color: var(--text-dim);
  text-transform: uppercase;
  letter-spacing: 0.12em;
}
.ms-row {
  position: relative;
  display: flex;
  gap: clamp(8px, 2vw, 14px);
  max-width: 100%;
  overflow-x: auto;
  padding: 22px 12px 4px;
  scroll-snap-type: x proximity;
  scrollbar-width: none;
  /* soft fade where boxes run off the shelf */
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 24px, #000 calc(100% - 24px), transparent);
          mask-image: linear-gradient(90deg, transparent, #000 24px, #000 calc(100% - 24px), transparent);
}
.ms-row::-webkit-scrollbar { display: none; }

.ms-box {
  position: relative;
  flex: 0 0 auto;
  width: clamp(44px, 11vw, 58px);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 0;
  background: none;
  border: none;
  cursor: pointer;
  scroll-snap-align: center;
  font-family: var(--font-display);
  color: var(--text-muted);
  -webkit-tap-highlight-color: transparent;
}
.ms-box:disabled { cursor: not-allowed; }

.ms-year {
  position: absolute;
  top: -20px;
  left: 0;
  font-size: 0.6rem;
  color: var(--text-dim);
  letter-spacing: 0.06em;
}

/* lid: two flaps that lie flat when closed and swing up when open */
.ms-lid { position: relative; width: 100%; height: 2px; }
.ms-flap {
  position: absolute;
  top: 0;
  width: 50%;
  height: 2px;
  background: var(--border);
  transition-property: transform, background, width;
  transition: transform 0.4s cubic-bezier(.34, 1.56, .64, 1), background 0.2s;
}
.ms-flap-l { left: 0;  transform-origin: left center; }
.ms-flap-r { right: 0; transform-origin: right center; }

.ms-body {
  position: relative;
  width: 100%;
  height: clamp(32px, 8vw, 40px);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-card);
  border: 2px solid var(--border);
  border-top: none;
  border-radius: 0 0 6px 6px;
  transition: border-color 0.2s, transform 0.25s;
}
.ms-month {
  font-size: clamp(0.62rem, 2vw, 0.8rem);
  font-weight: 700;
  letter-spacing: 0.05em;
  transition: color 0.2s;
}
.ms-cap {
  font-size: clamp(0.5rem, 1.5vw, 0.6rem);
  color: var(--text-dim);
  white-space: nowrap;
}

/* hover: flaps lift a little, box hops */
.ms-box:not(:disabled):not(.is-open):hover .ms-flap-l { transform: rotate(-14deg); }
.ms-box:not(:disabled):not(.is-open):hover .ms-flap-r { transform: rotate(14deg); }
.ms-box:not(:disabled):not(.is-open):hover .ms-body  { transform: translateY(-2px); border-color: #3a3a3a; }

/* open: the picked month */
.ms-box.is-open .ms-flap   { background: var(--accent); width: 36%; } /* short flaps, like the big box */
.ms-box.is-open .ms-flap-l { transform: rotate(-32deg); }
.ms-box.is-open .ms-flap-r { transform: rotate(32deg); }
.ms-box.is-open .ms-body   { border-color: var(--accent); }
.ms-box.is-open .ms-month  { color: var(--accent); }
.ms-box.is-open .ms-cap    { color: var(--text-muted); }

/* sealed: current month, too early */
.ms-box.is-locked .ms-month { color: var(--text-dim); }
.ms-box.is-locked .ms-body  { border-style: dashed; }
.ms-tape {
  position: absolute;
  top: -2px;
  left: 50%;
  transform: translateX(-50%);
  width: 9px;
  height: 7px;
  background: var(--accent-dim);
  opacity: 0.55;
  border-radius: 0 0 1px 1px;
}

/* cut off: the RSS feed ran out partway through this month */
.ms-box.is-cutoff { opacity: 0.45; }
.ms-box.is-cutoff .ms-body  { border-style: dotted; }
.ms-box.is-cutoff .ms-month { color: var(--text-dim); }

/* empty: no films that month */
.ms-box.is-empty { opacity: 0.3; }

.ms-box:focus-visible { outline: none; }
.ms-box:focus-visible .ms-body { outline: 2px solid var(--accent); outline-offset: 3px; }

@media (prefers-reduced-motion: reduce) {
  .ms-flap, .ms-body { transition: none; }
}
`;
