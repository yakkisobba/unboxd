'use client';

import { useRef, useState } from 'react';

interface Props {
  onFile: (file: File) => void;
  busy?: boolean;
  error?: string;
  /** landing: a small link under the username box · shelf: a note under the month picker */
  variant: 'landing' | 'shelf';
}

/**
 * Lets people load their full diary from a Letterboxd data export
 * (Settings → Data → Export your data). The file is read in the browser.
 */
export default function ExportUpload({ onFile, busy, error, variant }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const pick = () => inputRef.current?.click();
  const take = (files: FileList | null) => {
    const f = files?.[0];
    if (f) onFile(f);
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept=".zip,.csv"
      style={{ display: 'none' }}
      onChange={e => { take(e.target.files); e.target.value = ''; }}
    />
  );

  const help = (
    <>
      Get it from{' '}
      <a
        href="https://letterboxd.com/settings/data/"
        target="_blank"
        rel="noopener noreferrer"
        style={{ color: 'var(--text-muted)' }}
      >
        Letterboxd → Settings → Data → Export your data
      </a>
      . Drop the .zip here! :D
    </>
  );

  const errorLine = error && (
    <div style={{ color: 'var(--red)', marginTop: '0.35rem' }}>{error}</div>
  );

  if (variant === 'landing') {
    return (
      <div style={{
        marginTop: '1rem',
        maxWidth: 380,
        width: '100%',
        textAlign: 'center',
        fontFamily: 'var(--font-display)',
        fontSize: 'clamp(0.6rem, 2vw, 0.72rem)',
        color: 'var(--text-dim)',
        lineHeight: 1.6,
      }}>
        {input}
        <button
          type="button"
          onClick={pick}
          disabled={busy}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            color: 'var(--text-muted)',
            fontFamily: 'inherit',
            fontSize: 'inherit',
            textDecoration: 'underline',
            textUnderlineOffset: 3,
            cursor: busy ? 'wait' : 'pointer',
          }}
        >
          {busy ? 'reading your export···' : 'or upload your Letterboxd export'}
        </button>
        <span> for your full diary.</span>
        {errorLine}
      </div>
    );
  }

  return (
    <div
      onClick={pick}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => { e.preventDefault(); setDragging(false); take(e.dataTransfer.files); }}
      role="button"
      tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }}
      style={{
        marginTop: 'clamp(0.75rem, 2vw, 1rem)',
        padding: '0.7rem 0.9rem',
        border: `1px dashed ${dragging ? 'var(--accent)' : 'var(--border)'}`,
        borderRadius: 'var(--radius-md)',
        background: dragging ? 'var(--accent-glow)' : 'transparent',
        textAlign: 'center',
        fontFamily: 'var(--font-display)',
        fontSize: 'clamp(0.58rem, 1.6vw, 0.7rem)',
        color: 'var(--text-dim)',
        lineHeight: 1.6,
        cursor: busy ? 'wait' : 'pointer',
        transition: 'border-color 0.15s, background 0.15s',
      }}
    >
      {input}
      <div style={{ color: 'var(--text-muted)', fontWeight: 600 }}>
        {busy ? 'Reading your export···' : 'Missing older months? Upload your Letterboxd export'}
      </div>
      <div onClick={e => e.stopPropagation()} style={{ cursor: 'default' }}>{help}</div>
      {errorLine}
    </div>
  );
}
