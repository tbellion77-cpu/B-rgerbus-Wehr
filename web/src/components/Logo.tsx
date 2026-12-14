// Wort-Bild-Marke BürgerBus Wehr (eigener Entwurf, kein Stadtwappen): weiße Bus-Front im roten Quadrat (Wehr-Rot)
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="var(--signal)" />
      <rect x="10" y="8" width="20" height="21" rx="4.5" fill="none" stroke="#fff" strokeWidth="2.4" />
      <path d="M10 18.5h20" stroke="#fff" strokeWidth="2.4" />
      <path d="M15 12h10" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <circle cx="15" cy="23.6" r="1.7" fill="#fff" />
      <circle cx="25" cy="23.6" r="1.7" fill="#fff" />
      <path d="M14 29v3.2M26 29v3.2" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={className}>
      <LogoMark />
      <span>
        <b>BürgerBus</b>
        <small>Wehr · Öflingen</small>
      </span>
    </span>
  );
}
