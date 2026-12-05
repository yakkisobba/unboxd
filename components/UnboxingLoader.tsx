'use client';

import { useEffect, useRef, useState } from 'react';

interface Props {
  /** "@yakisobaa" or "your export" */
  subject: string;
  /** data has arrived — play the opening animation, then call onDone */
  done: boolean;
  onDone: () => void;
}

const LINES = [
    'fetching your diary',
];

const MIN_SHOW_MS = 2600; // at least two wobbles, even on a fast load
const OPEN_MS = 1150;     // length of the final "open" animation

/**
 * Full-screen unboxing animation shown while a diary loads.
 * Loop: the box wobbles, flaps peek open, posters pop up and drop back.
 * Done: flaps swing wide, posters fly out, everything fades away.
 */
export default function UnboxingLoader({ subject, done, onDone }: Props) {
  const mountedAt = useRef(Date.now());
  const [opening, setOpening] = useState(false);
  const [line, setLine] = useState(0);

  // cycle the little status lines
  useEffect(() => {
    if (opening) return;
    const t = setInterval(() => setLine(l => (l + 1) % LINES.length), 1300);
    return () => clearInterval(t);
  }, [opening]);

  // when the data is in: wait out the minimum time, open, then hand over
  useEffect(() => {
    if (!done) return;
    const wait = Math.max(0, MIN_SHOW_MS - (Date.now() - mountedAt.current));
    const t1 = setTimeout(() => setOpening(true), wait);
    const t2 = setTimeout(onDone, wait + OPEN_MS);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [done, onDone]);

  return (
    <div className={`ul-screen${opening ? ' is-opening' : ''}`} role="status" aria-live="polite">
      <style>{CSS}</style>

      <div className="ul-stage">
        <div className="ul-box">
          {/* posters that pop out of the box */}
          <span className="ul-poster ul-p1" />
          <span className="ul-poster ul-p2" />
          <span className="ul-poster ul-p3" />

          <span className="ul-flap ul-flap-l" />
          <span className="ul-flap ul-flap-r" />
          <span className="ul-body" />
        </div>
        <span className="ul-shadow" />
      </div>

      <div className="ul-title">
        {opening ? 'unboxed!' : <>unboxing <span className="ul-subject">{subject}</span></>}
      </div>
      <div className="ul-line" key={opening ? 'done' : line}>
        {opening ? '' : `${LINES[line]}···`}
      </div>
    </div>
  );
}

const CSS = `
.ul-screen {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.1rem;
  background: var(--bg);
  animation: ulFadeIn 0.25s ease both;
}
/* background stays solid so the home page never shows through; the dashboard fades in after */
.is-opening .ul-title { animation: ulFadeOut 0.35s ease 0.75s both; }

.ul-stage { position: relative; display: flex; flex-direction: column; align-items: center; }

/* ── the box ── */
.ul-box {
  position: relative;
  width: clamp(96px, 26vw, 132px);
  height: clamp(72px, 19vw, 98px);
  animation: ulWobble 1.3s ease-in-out infinite;
  transform-origin: 50% 100%;
}
.ul-body {
  position: absolute;
  inset: 0;
  border: 3px solid var(--accent);
  border-top: none;
  border-radius: 0 0 10px 10px;
  background: var(--bg);           /* hides the posters while they're inside */
}
.ul-flap {
  position: absolute;
  top: 0;
  width: 50%;
  height: 3px;
  background: var(--accent);
  z-index: 2;
}
.ul-flap-l { left: 0;  transform-origin: left center;  animation: ulPeekL 1.3s ease-in-out infinite; }
.ul-flap-r { right: 0; transform-origin: right center; animation: ulPeekR 1.3s ease-in-out infinite; }

/* posters sit inside the box and pop up when the flaps peek */
.ul-poster {
  position: absolute;
  bottom: 12%;
  width: 22%;
  aspect-ratio: 2 / 3;
  border-radius: 3px;
  z-index: 0;
  opacity: 0;
}
.ul-p1 { left: 16%; background: var(--heatmap-2); animation: ulPop 1.3s ease-in-out infinite; }
.ul-p2 { left: 39%; background: var(--heatmap-4); animation: ulPop 1.3s ease-in-out 0.12s infinite; }
.ul-p3 { left: 62%; background: var(--heatmap-3); animation: ulPop 1.3s ease-in-out 0.24s infinite; }

.ul-shadow {
  width: 70%;
  height: 6px;
  margin-top: 8px;
  border-radius: 50%;
  background: rgba(244, 238, 20, 0.08);
  animation: ulShadow 1.3s ease-in-out infinite;
}

/* ── opening: flaps fly wide, posters shoot out, box sinks away ── */
.is-opening .ul-box    { animation: ulBoxOut 1.1s ease both; }
.is-opening .ul-flap-l { animation: none; transform: rotate(-62deg); transition: transform 0.5s cubic-bezier(.34,1.56,.64,1); }
.is-opening .ul-flap-r { animation: none; transform: rotate(62deg);  transition: transform 0.5s cubic-bezier(.34,1.56,.64,1); }
.is-opening .ul-p1 { animation: ulFlyL 1s ease-out both; }
.is-opening .ul-p2 { animation: ulFlyC 1s ease-out 0.08s both; }
.is-opening .ul-p3 { animation: ulFlyR 1s ease-out 0.16s both; }
.is-opening .ul-shadow { animation: none; opacity: 0; transition: opacity 0.3s; }

/* ── text ── */
.ul-title {
  font-family: var(--font-display);
  font-size: clamp(0.95rem, 3.6vw, 1.3rem);
  font-weight: 700;
  color: var(--text-muted);
}
.ul-subject { color: var(--accent); }
.ul-line {
  min-height: 1.2em;
  font-family: var(--font-display);
  font-size: clamp(0.6rem, 2vw, 0.75rem);
  color: var(--text-dim);
  text-transform: uppercase;
  letter-spacing: 0.12em;
  animation: ulLineIn 0.35s ease both;
}

@keyframes ulFadeIn  { from { opacity: 0 } to { opacity: 1 } }
@keyframes ulFadeOut { from { opacity: 1 } to { opacity: 0 } }
@keyframes ulLineIn  { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }

@keyframes ulWobble {
  0%, 100% { transform: translateY(0) rotate(0) }
  20%      { transform: translateY(-6px) rotate(-3deg) }
  40%      { transform: translateY(0) rotate(2deg) }
  55%      { transform: translateY(-3px) rotate(-1deg) }
  70%      { transform: translateY(0) rotate(0) }
}
@keyframes ulShadow {
  0%, 70%, 100% { transform: scaleX(1);   opacity: 1 }
  20%           { transform: scaleX(0.8); opacity: 0.6 }
}
@keyframes ulPeekL {
  0%, 15%, 85%, 100% { transform: rotate(0) }
  40%, 60%           { transform: rotate(-34deg) }
}
@keyframes ulPeekR {
  0%, 15%, 85%, 100% { transform: rotate(0) }
  40%, 60%           { transform: rotate(34deg) }
}
@keyframes ulPop {
  0%, 20%, 85%, 100% { transform: translateY(0);     opacity: 0 }
  45%, 60%           { transform: translateY(-150%); opacity: 1 }
}
@keyframes ulFlyL { 0% { transform: translateY(0); opacity: 1 } 35% { transform: translate(-40%, -170%) rotate(-12deg); opacity: 1 } 100% { transform: translate(-140%, -300%) rotate(-28deg); opacity: 0 } }
@keyframes ulFlyC { 0% { transform: translateY(0); opacity: 1 } 35% { transform: translateY(-200%) rotate(4deg);         opacity: 1 } 100% { transform: translateY(-360%) rotate(8deg);           opacity: 0 } }
@keyframes ulFlyR { 0% { transform: translateY(0); opacity: 1 } 35% { transform: translate(40%, -170%) rotate(12deg);    opacity: 1 } 100% { transform: translate(140%, -300%) rotate(28deg);    opacity: 0 } }
@keyframes ulBoxOut {
  0%   { transform: translateY(0) scale(1) }
  30%  { transform: translateY(4px) scale(1.04, 0.94) }
  60%  { transform: translateY(-4px) scale(1) }
  100% { transform: translateY(0) scale(1.08); opacity: 0.0 }
}

@media (prefers-reduced-motion: reduce) {
  .ul-box, .ul-flap-l, .ul-flap-r, .ul-poster, .ul-shadow, .ul-line { animation: none !important; }
  .ul-poster { opacity: 0; }
}
`;
