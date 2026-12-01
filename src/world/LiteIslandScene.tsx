import type { WorldSummary, WorldZone } from './types';

/**
 * Lightweight 2.5D handcrafted miniature island illustration.
 * Serves both as the instant zero-blank startup surface (protecting Android 15s startup handshake)
 * and as the graceful fallback for Lite mode / reduced-motion / WebGL unavailable devices.
 */
export function LiteIslandScene({
  summary,
  timeTheme,
  interactive,
  onSelectZone,
}: {
  summary: WorldSummary;
  timeTheme: 'morning' | 'afternoon' | 'evening';
  interactive: boolean;
  onSelectZone: (zone: WorldZone) => void;
}) {
  const [c0, c1, c2] = summary.period.flipCards;
  const evening = timeTheme === 'evening';

  return (
    <div className={`world-lite-scene world-lite-scene--${timeTheme}`} aria-hidden={!interactive}>
      <svg viewBox="0 0 390 520" className="world-lite-svg" role="img" aria-label="浮空微缩生态岛">
        <defs>
          <radialGradient id="liteGlow" cx="50%" cy="42%" r="48%">
            <stop offset="0%" stopColor={evening ? '#ffcf86' : '#fff4d6'} stopOpacity={evening ? '0.26' : '0.85'} />
            <stop offset="100%" stopColor={evening ? '#2e2b45' : '#faf4e8'} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="islandEarth" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#b58663" />
            <stop offset="100%" stopColor="#8a5e44" />
          </linearGradient>
        </defs>

        <circle cx="195" cy="220" r="180" fill="url(#liteGlow)" />

        {/* Soft drifting clouds */}
        <g fill={evening ? '#b7adc9' : '#fffaf2'} opacity="0.82">
          <ellipse cx="76" cy="118" rx="34" ry="14" />
          <ellipse cx="96" cy="112" rx="22" ry="12" />
          <ellipse cx="318" cy="144" rx="32" ry="12" />
          <ellipse cx="300" cy="138" rx="18" ry="10" />
        </g>

        {/* Floating Island Base */}
        <path d="M58 318 C72 396 140 442 195 448 C250 442 318 396 332 318 Z" fill="url(#islandEarth)" />
        <ellipse cx="195" cy="316" rx="142" ry="44" fill="#9c6c46" />
        <ellipse cx="195" cy="306" rx="139" ry="42" fill="#8cb179" />
        <ellipse cx="198" cy="296" rx="108" ry="26" fill="#7da36b" opacity="0.65" />

        {/* Stepping stones */}
        <g fill="#e3d7c2" opacity="0.9">
          <ellipse cx="164" cy="316" rx="12" ry="5" />
          <ellipse cx="195" cy="305" rx="11" ry="4.5" />
          <ellipse cx="226" cy="312" rx="12" ry="5" />
        </g>

        {/* Back-Center: Memory Archway & Hanging Polaroids */}
        <g
          className={interactive ? 'world-lite-hotspot' : undefined}
          onClick={interactive ? () => onSelectZone('anniversary') : undefined}
        >
          <path d="M132 284 L132 186 A63 63 0 0 1 258 186 L258 284" fill="none" stroke="#8f5d3c" strokeWidth="9" strokeLinecap="round" />
          <line x1="138" y1="184" x2="252" y2="184" stroke="#d4b991" strokeWidth="2.2" />
          {/* Left mini polaroid */}
          <rect x="144" y="188" width="26" height="32" rx="2" fill="#fffdf8" stroke="#d8cbb5" transform="rotate(-6 157 204)" />
          <rect x="148" y="192" width="18" height="17" fill="#e8c4cf" transform="rotate(-6 157 204)" />
          {/* Center featured polaroid */}
          <rect x="174" y="186" width="42" height="50" rx="2.5" fill="#fffdf8" stroke="#d8cbb5" />
          <rect x="179" y="191" width="32" height="28" fill="#f3c5b2" />
          <text x="195" y="230" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#8b4d5a">
            {summary.anniversary.featured
              ? summary.anniversary.featured.days === 0
                ? '今天'
                : `${summary.anniversary.featured.days}天`
              : '纪念日'}
          </text>
          {/* Right mini polaroid */}
          <rect x="220" y="188" width="26" height="32" rx="2" fill="#fffdf8" stroke="#d8cbb5" transform="rotate(6 233 204)" />
          <rect x="224" y="192" width="18" height="17" fill="#bfd8c2" transform="rotate(6 233 204)" />
        </g>

        {/* Front-Left: Oak Desk & Todo Book */}
        <g
          className={interactive ? 'world-lite-hotspot' : undefined}
          onClick={interactive ? () => onSelectZone('todo') : undefined}
        >
          <rect x="78" y="286" width="84" height="12" rx="4" fill="#b48053" />
          <rect x="88" y="298" width="6" height="24" fill="#875534" />
          <rect x="148" y="298" width="6" height="24" fill="#875534" />
          {/* Linen Todo Book */}
          <rect x="92" y="256" width="46" height="34" rx="3" fill="#f6eedc" stroke="#8b5737" strokeWidth="2.5" />
          <rect x="92" y="256" width="8" height="34" rx="1.5" fill="#8b5737" />
          <text x="118" y="277" textAnchor="middle" fontSize="11" fontWeight="700" fill="#3c2e26">
            {summary.todo.total > 0 ? `${summary.todo.done}/${summary.todo.total}` : '0'}
          </text>
          {/* Cozy mug */}
          <rect x="144" y="275" width="10" height="11" rx="2" fill="#fff8ee" stroke="#d4c4ae" />
        </g>

        {/* Front-Right: Botanical Flip Calendar */}
        <g
          className={interactive ? 'world-lite-hotspot' : undefined}
          onClick={interactive ? () => onSelectZone('period') : undefined}
        >
          {/* Ceramic Pot */}
          <path d="M250 296 L306 296 L298 322 L258 322 Z" fill="#f5f3ee" stroke="#dcd6cb" strokeWidth="1.5" />
          {/* Bark & Branch */}
          <ellipse cx="264" cy="294" rx="16" ry="6" fill="#684833" />
          <path d="M294 295 L294 236 M296 250 L246 254" stroke="#583c2a" strokeWidth="4.5" strokeLinecap="round" />
          {/* 3 Hanging Flip Cards */}
          {[
            { x: 251, text: c0 },
            { x: 267, text: c1 },
            { x: 283, text: c2 },
          ].map((c, idx) => (
            <g key={idx}>
              <circle cx={c.x + 6} cy="253" r="3" fill="none" stroke="#c8ced4" strokeWidth="1.4" />
              <rect x={c.x} y="256" width="13" height="18" rx="1.5" fill="#faf8f3" stroke="#d8d0c3" />
              <text x={c.x + 6.5} y="268" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#3c342e">
                {c.text.slice(0, 3)}
              </text>
            </g>
          ))}
          {/* Pink Lily & Yellow Blossom */}
          <circle cx="298" cy="250" r="8" fill="#f27aa8" />
          <circle cx="298" cy="250" r="2.8" fill="#f5cf5b" />
          <circle cx="296" cy="267" r="5" fill="#f2cf5c" />
          <circle cx="288" cy="283" r="6" fill="#679b52" />
        </g>
      </svg>
    </div>
  );
}
