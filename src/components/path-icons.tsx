/**
 * "Oyuna giden yol" için özel SVG ikonlar.
 * Hiçbiri stok ikon ya da emoji değil; hepsi bu dosyada elle çizildi.
 */

export function IconLearn() {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
      <path
        d="M32 10 8 22l24 12 24-12-24-12Z"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M16 27v13c0 4 7.2 8 16 8s16-4 16-8V27"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path d="M56 22v14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="22" r="2.5" fill="currentColor" />
    </svg>
  );
}

export function IconTeam() {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
      <circle cx="22" cy="20" r="7" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="42" cy="20" r="7" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M10 46c0-7 5.4-12 12-12s12 5 12 12"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M34 42c1.6-4.6 5.6-8 11-8 5.6 0 10 4.4 10 10"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="32" cy="32" r="3" fill="currentColor" />
      <path
        d="M32 38v10M27 48h10"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconPublish() {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
      <rect x="9" y="16" width="34" height="26" rx="6" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M35 25l18-8v22l-18-8"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M19 30v8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M25 26v16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M31 33v9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M15 50h34"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="3 4"
      />
    </svg>
  );
}
