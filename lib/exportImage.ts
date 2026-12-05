import { toCanvas } from 'html-to-image';

/* Square output: 1080×1080 at 2x, so it stays sharp on phones / IG stories. */
const SIZE   = 2160;
const PAD    = 120;   // outer padding around the box
const NOTE_H = 260;   // space reserved at the bottom for the note

const C = {
  bg:     '#0f0f0f',
  accent: '#F4EE14',
  muted:  '#888888',
  dim:    '#5c5c5c',
};

const FONT = '"Funnel Display", system-ui, sans-serif';

function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

function isExternal(src: string) {
  if (!src || src.startsWith('data:') || src.startsWith('blob:')) return false;
  try {
    return new URL(src, location.href).origin !== location.origin;
  } catch {
    return false;
  }
}

async function proxiedDataURL(src: string): Promise<string | null> {
  try {
    const abs = new URL(src, location.href).href;
    const res = await fetch(`/api/poster?url=${encodeURIComponent(abs)}`);
    if (!res.ok) return null;
    return await blobToDataURL(await res.blob());
  } catch {
    return null;
  }
}

/**
 * Letterboxd posters live on another domain, and the browser won't let us
 * paint cross-origin images into a canvas. Swap them for same-origin data
 * URLs (fetched via /api/poster) while we capture, then put everything back.
 */
async function inlineExternalImages(root: HTMLElement): Promise<() => void> {
  const restores: (() => void)[] = [];

  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(imgs.map(async img => {
    const src = img.currentSrc || img.src;
    if (!isExternal(src)) return;
    const dataUrl = await proxiedDataURL(src);
    if (!dataUrl) return;

    const oldSrc    = img.getAttribute('src');
    const oldSrcset = img.getAttribute('srcset');
    img.removeAttribute('srcset');
    img.src = dataUrl;
    await img.decode().catch(() => {});

    restores.push(() => {
      if (oldSrcset !== null) img.setAttribute('srcset', oldSrcset);
      if (oldSrc !== null) img.setAttribute('src', oldSrc);
    });
  }));

  // posters set as inline CSS backgrounds
  const bgEls = Array.from(root.querySelectorAll<HTMLElement>('[style*="background-image"]'));
  await Promise.all(bgEls.map(async el => {
    const match = el.style.backgroundImage.match(/url\(["']?(.*?)["']?\)/);
    if (!match || !isExternal(match[1])) return;
    const dataUrl = await proxiedDataURL(match[1]);
    if (!dataUrl) return;

    const old = el.style.backgroundImage;
    el.style.backgroundImage = `url("${dataUrl}")`;
    restores.push(() => { el.style.backgroundImage = old; });
  }));

  return () => restores.forEach(r => r());
}

type Seg = { text: string; color: string };

/** Draw a centred line made of differently coloured pieces, shrinking to fit. */
function drawLine(ctx: CanvasRenderingContext2D, segs: Seg[], y: number, weight: number, size: number) {
  const maxW = SIZE - PAD * 2;
  let px = size;
  const measure = () => segs.reduce((w, s) => w + ctx.measureText(s.text).width, 0);

  ctx.font = `${weight} ${px}px ${FONT}`;
  while (measure() > maxW && px > 12) {
    px -= 2;
    ctx.font = `${weight} ${px}px ${FONT}`;
  }

  let x = (SIZE - measure()) / 2;
  for (const s of segs) {
    ctx.fillStyle = s.color;
    ctx.fillText(s.text, x, y);
    x += ctx.measureText(s.text).width;
  }
}

export async function downloadUnboxdImage(
  node: HTMLElement,
  opts: {
    username: string;
    periodLabel: string;   // e.g. "November 2026" or "December 2026 (so far)"
    fileTag: string;       // e.g. "2026-11"
  },
) {
  await document.fonts.ready;
  await Promise.all([
    document.fonts.load(`800 40px ${FONT}`),
    document.fonts.load(`600 40px ${FONT}`),
    document.fonts.load(`400 40px ${FONT}`),
  ]).catch(() => {});

  const restore = await inlineExternalImages(node);

  let shot: HTMLCanvasElement;
  try {
    const rect = node.getBoundingClientRect();
    const maxW = SIZE - PAD * 2;
    const maxH = SIZE - PAD - NOTE_H;
    const scale = Math.min(maxW / rect.width, maxH / rect.height);

    const captureOpts = {
      pixelRatio: scale,
      backgroundColor: C.bg,
      width: Math.ceil(rect.width),
      height: Math.ceil(rect.height),
    };

    // Safari sometimes drops images on the first pass — warm it up once.
    const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
    if (isSafari) await toCanvas(node, captureOpts);

    shot = await toCanvas(node, captureOpts);
  } finally {
    restore();
  }

  /* ── compose the square ── */
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, SIZE, SIZE);

  const areaH = SIZE - PAD - NOTE_H;
  const x = (SIZE - shot.width) / 2;
  const y = PAD + (areaH - shot.height) / 2;
  ctx.drawImage(shot, x, y);

  // note at the bottom
  ctx.textBaseline = 'alphabetic';
  const noteTop = SIZE - NOTE_H;

  drawLine(ctx, [
    { text: 'un',     color: C.muted },
    { text: '[boxd]', color: C.accent },
    { text: ` shows @${opts.username}'s Letterboxd diary for ${opts.periodLabel}`, color: C.muted },
  ], noteTop + 120, 600, 44);

  drawLine(ctx, [
    { text: 'gounboxd.vercel.app  ·  not affiliated with Letterboxd', color: C.dim },
  ], noteTop + 180, 400, 32);

  /* ── save ── */
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('Could not create image');

  const fileName = `unboxd-${opts.username}-${opts.fileTag}.png`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
