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
  const countdownTag = summary.anniversary.featured
    ? summary.anniversary.featured.days === 0
      ? '今天'
      : `${summary.anniversary.featured.days}天`
    : '纪念';

  return (
    <div className={`world-lite-scene world-lite-scene--${timeTheme}`} aria-hidden={!interactive}>
      <svg viewBox="0 0 390 560" className="world-lite-svg" role="img" aria-label="浮空微缩生态岛">
        <defs>
          <radialGradient id="liteGlow" cx="50%" cy="42%" r="48%">
            <stop offset="0%" stopColor={evening ? '#ffcf86' : '#fff4d6'} stopOpacity={evening ? '0.26' : '0.85'} />
            <stop offset="100%" stopColor={evening ? '#2e2b45' : '#faf4e8'} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="islandEarth" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#b87f54" />
            <stop offset="50%" stopColor="#cb9363" />
            <stop offset="100%" stopColor="#855336" />
          </linearGradient>
        </defs>

        <circle cx="195" cy="245" r="185" fill="url(#liteGlow)" />

        {/* Soft drifting clouds */}
        <g fill={evening ? '#b7adc9' : '#fffaf2'} opacity="0.86">
          <ellipse cx="76" cy="118" rx="34" ry="14" />
          <ellipse cx="96" cy="112" rx="22" ry="12" />
          <ellipse cx="318" cy="144" rx="32" ry="12" />
          <ellipse cx="300" cy="138" rx="18" ry="10" />
          <ellipse cx="86" cy="462" rx="28" ry="11" />
          <ellipse cx="304" cy="448" rx="30" ry="12" />
        </g>

        {/* Floating Island Bowl Base */}
        <path d="M56 332 C74 414 140 456 195 462 C250 456 316 414 334 332 Z" fill="url(#islandEarth)" />
        <ellipse cx="195" cy="330" rx="142" ry="44" fill="#966a49" />
        <ellipse cx="195" cy="320" rx="139" ry="42" fill="#9bc07a" />
        <ellipse cx="198" cy="310" rx="108" ry="26" fill="#84aa65" opacity="0.65" />

        {/* Stepping stones */}
        <g fill="#e6dbc7" opacity="0.92">
          <ellipse cx="164" cy="330" rx="12" ry="5" />
          <ellipse cx="195" cy="318" rx="11" ry="4.5" />
          <ellipse cx="226" cy="326" rx="12" ry="5" />
        </g>

        {/* Back-Center: Memory Archway + Left Wood Countdown Tag + Oversized Polaroid */}
        <g
          className={interactive ? 'world-lite-hotspot' : undefined}
          onClick={interactive ? () => onSelectZone('anniversary') : undefined}
        >
          <path d="M128 296 L128 196 A67 67 0 0 1 262 196 L262 296" fill="none" stroke="#a8744c" strokeWidth="10" strokeLinecap="round" />
          <line x1="134" y1="194" x2="256" y2="194" stroke="#d8bd94" strokeWidth="2.4" />
          {/* Left wooden countdown tag */}
          <rect x="116" y="200" width="28" height="24" rx="4" fill="#edd8b7" stroke="#b4875a" strokeWidth="1.4" transform="rotate(4 130 212)" />
          <text x="130" y="215" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#3b291f">
            {countdownTag}
          </text>
          {/* Peeking side polaroid edges */}
          <rect x="150" y="198" width="28" height="36" rx="2.5" fill="#fffcf5" stroke="#d8cbb5" transform="rotate(-9 164 216)" />
          <rect x="212" y="198" width="28" height="36" rx="2.5" fill="#fffcf5" stroke="#d8cbb5" transform="rotate(9 226 216)" />
          {/* Oversized center polaroid */}
          <rect x="167" y="194" width="56" height="66" rx="3" fill="#fffdf8" stroke="#e2d4bd" strokeWidth="1.5" />
          <rect x="172" y="199" width="46" height="42" fill="#f3c5b2" />
          <text x="195" y="253" textAnchor="middle" fontSize="8" fontWeight="700" fill="#3c2e26">
            {summary.anniversary.featured ? summary.anniversary.featured.name.slice(0, 6) : '挂一张照'}
          </text>
        </g>

        {/* Front-Left: Oak Desk & Minimalist `done/total` Todo Book */}
        <g
          className={interactive ? 'world-lite-hotspot' : undefined}
          onClick={interactive ? () => onSelectZone('todo') : undefined}
        >
          <ellipse cx="118" cy="322" rx="46" ry="15" fill="#b98657" />
          <rect x="76" y="298" width="84" height="12" rx="4" fill="#c89260" />
          <rect x="86" y="310" width="6" height="22" fill="#8f5c39" />
          <rect x="146" y="310" width="6" height="22" fill="#8f5c39" />
          <rect x="92" y="268" width="48" height="35" rx="3" fill="#f5ecd9" stroke="#8c5838" strokeWidth="2.4" />
          <rect x="92" y="268" width="8" height="35" rx="1.5" fill="#8c5838" />
          <text x="119" y="290" textAnchor="middle" fontSize="13" fontWeight="700" fill="#3b2b22">
            {`${summary.todo.done}/${summary.todo.total}`}
          </text>
          <rect x="145" y="287" width="10" height="11" rx="2" fill="#fff8ee" stroke="#d4c4ae" />
        </g>

        {/* Front-Right: Botanical Flip Calendar */}
        <g
          className={interactive ? 'world-lite-hotspot' : undefined}
          onClick={interactive ? () => onSelectZone('period') : undefined}
        >
          <path d="M250 310 L306 310 L298 336 L258 336 Z" fill="#f6f4ef" stroke="#dcd6cb" strokeWidth="1.5" />
          <ellipse cx="264" cy="308" rx="16" ry="6" fill="#72503a" />
          <path d="M294 308 L294 248 M296 264 L246 268" stroke="#60422e" strokeWidth="4.5" strokeLinecap="round" />
          {[
            { x: 251, text: c0 },
            { x: 267, text: c1 },
            { x: 283, text: c2 },
          ].map((c, idx) => (
            <g key={idx}>
              <circle cx={c.x + 6} cy="267" r="3" fill="none" stroke="#c8ced4" strokeWidth="1.4" />
              <rect x={c.x} y="270" width="13" height="18" rx="1.5" fill="#faf8f3" stroke="#d8d0c3" />
              <text x={c.x + 6.5} y="282" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#3c342e">
                {c.text.slice(0, 3)}
              </text>
            </g>
          ))}
          <circle cx="298" cy="264" r="8" fill="#f27aa8" />
          <circle cx="298" cy="264" r="2.8" fill="#f5cf5b" />
          <circle cx="296" cy="281" r="5" fill="#f3d05c" />
          <circle cx="288" cy="297" r="6" fill="#679b52" />
        </g>
      </svg>
    </div>
  );
}
