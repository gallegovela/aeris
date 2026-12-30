// Ilustración propia y decorativa: lámpara de quirófano, pinzas y bisturí.
export function HeroArt() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 320"
      preserveAspectRatio="xMidYMid slice"
      className="h-56 w-full bg-ink desk:h-full"
    >
      {/* Lámpara y haz de luz */}
      <path d="M200 0v34" className="stroke-line" strokeWidth="8" />
      <path d="M130 84c4-32 34-52 70-52s66 20 70 52z" className="fill-primary" />
      <ellipse cx="200" cy="84" rx="70" ry="10" className="fill-success-soft" />
      <circle cx="175" cy="68" r="8" className="fill-success-soft" />
      <circle cx="200" cy="56" r="8" className="fill-success-soft" />
      <circle cx="225" cy="68" r="8" className="fill-success-soft" />
      <path d="M135 92 60 320h280L265 92z" className="fill-success-soft opacity-10" />

      {/* Pinzas */}
      <g className="fill-none stroke-line" strokeWidth="7" strokeLinecap="round">
        <path d="M96 140 184 262" />
        <path d="M130 126 160 266" />
        <circle cx="88" cy="128" r="16" />
        <circle cx="126" cy="108" r="16" />
      </g>
      <circle cx="150" cy="218" r="6" className="fill-accent" />

      {/* Bisturí */}
      <path d="m296 128 16 8-58 112-12-6z" className="fill-accent" />
      <path d="m242 242 12 6-28 38c-4-14 4-30 16-44z" className="fill-line" />

      {/* Mesa */}
      <path d="M50 294h300" className="stroke-primary" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
