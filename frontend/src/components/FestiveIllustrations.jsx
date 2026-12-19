/**
 * Reusable festive SVG illustrations for Create Exchange, Join Exchange,
 * How It Works timeline cards, editorial Snowglobe, Snow-Capped card ornaments,
 * and the Secret Santa Reveal magic gift box.
 */

export function DiamondDivider({ light = false }) {
  return (
    <div className={`diamond-divider ${light ? 'diamond-divider-light' : ''}`} aria-hidden="true">
      <span className="diamond-line" />
      <span className="diamond-pip">◇</span>
      <span className="diamond-pip diamond-pip-solid">◆</span>
      <span className="diamond-pip">◇</span>
      <span className="diamond-line" />
    </div>
  );
}

export function SnowCapDecor() {
  return (
    <div className="snow-cap-decor" aria-hidden="true">
      <svg viewBox="0 0 600 28" preserveAspectRatio="none" className="snow-cap-svg">
        <path
          d="M0,0 L600,0 L600,10 C560,22 520,6 470,15 C420,24 385,8 330,17 C275,26 235,7 180,16 C125,25 75,8 30,16 C14,19 5,15 0,12 Z"
          fill="#FFF9EF"
          opacity="0.92"
        />
      </svg>
      <div className="corner-bauble corner-bauble-left">
        <span className="bauble-string" />
        <span className="bauble-orb bauble-red" />
      </div>
      <div className="corner-bauble corner-bauble-right">
        <span className="bauble-string" />
        <span className="bauble-orb bauble-gold" />
      </div>
    </div>
  );
}

export function WinterSnowglobe() {
  return (
    <div className="snowglobe-wrap" aria-hidden="true">
      <div className="snowglobe-halo" />
      <svg viewBox="0 0 220 230" fill="none" className="snowglobe-svg">
        <defs>
          <radialGradient id="globeGlass" cx="38%" cy="32%" r="62%">
            <stop offset="0%" stopColor="#2B7C67" stopOpacity="0.9" />
            <stop offset="60%" stopColor="#123C32" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#071B16" />
          </radialGradient>
          <linearGradient id="woodBase" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#5C3220" />
            <stop offset="50%" stopColor="#7C472E" />
            <stop offset="100%" stopColor="#4A2718" />
          </linearGradient>
        </defs>

        {/* Glass Dome */}
        <circle cx="110" cy="96" r="76" fill="url(#globeGlass)" stroke="rgba(229, 184, 92, 0.55)" strokeWidth="2.5" />

        {/* Inside Scene: Pines & Cozy Cabin */}
        <polygon points="72,96 52,134 92,134" fill="#1D5C4C" />
        <polygon points="72,82 56,112 88,112" fill="#277360" />
        <polygon points="150,94 130,134 170,134" fill="#184F41" />
        <polygon points="150,80 135,110 165,110" fill="#246B59" />

        {/* Cabin */}
        <rect x="92" y="108" width="38" height="28" rx="3" fill="#FFF9EF" />
        <polygon points="87,110 111,88 135,110" fill="#D94A4A" />
        <rect x="106" y="119" width="10" height="17" rx="1.5" fill="#7C472E" />
        <rect x="96" y="115" width="7" height="7" rx="1" fill="#E5B85C" />
        <rect x="120" y="115" width="7" height="7" rx="1" fill="#E5B85C" />

        {/* Snow Floor inside Globe */}
        <path d="M44 132 Q110 122 176 132 A76 76 0 0 1 44 132 Z" fill="#FFF9EF" />

        {/* Swirling Snowflakes Inside Globe */}
        <circle cx="76" cy="64" r="2.2" fill="#FFFFFF" className="star-twinkle-1" />
        <circle cx="132" cy="56" r="2.6" fill="#FBE29D" className="star-twinkle-2" />
        <circle cx="106" cy="46" r="2" fill="#FFFFFF" className="star-twinkle-3" />
        <circle cx="148" cy="76" r="2" fill="#FFFFFF" className="star-twinkle-1" />
        <circle cx="64" cy="86" r="1.8" fill="#FBE29D" className="star-twinkle-2" />

        {/* Glass Specular Reflection */}
        <path d="M56 64 A62 62 0 0 1 100 34" stroke="rgba(255,255,255,0.35)" strokeWidth="4" strokeLinecap="round" fill="none" />

        {/* Wooden Base + Brass Plaque */}
        <path d="M58 164 L162 164 L172 194 Q173 202 162 202 L58 202 Q47 202 48 194 Z" fill="url(#woodBase)" />
        <rect x="54" y="160" width="112" height="9" rx="4.5" fill="#E5B85C" />
        <rect x="82" y="176" width="56" height="14" rx="4" fill="#E5B85C" />
        <circle cx="110" cy="183" r="3" fill="#D94A4A" />

        {/* Red Velvet Ribbon Bow on Base */}
        <path d="M110 165 C98 156 89 162 93 169 C96 174 105 170 110 165 Z" fill="#D94A4A" />
        <path d="M110 165 C122 156 131 162 127 169 C124 174 115 170 110 165 Z" fill="#D94A4A" />
        <circle cx="110" cy="165" r="4" fill="#FBE29D" />
      </svg>
    </div>
  );
}

export function RoleMedallionIllustration({ role }) {
  if (role === 'organizer') {
    return (
      <svg viewBox="0 0 88 88" fill="none" style={{ width: 72, height: 72 }} aria-hidden="true">
        <circle cx="44" cy="44" r="39" fill="#174D40" stroke="#E5B85C" strokeWidth="2.5" />
        {/* Pine & Scroll Emblem */}
        <rect x="26" y="24" width="36" height="42" rx="7" fill="#FFF9EF" />
        <path d="M34 36 H54 M34 45 H50 M34 54 H44" stroke="#123C32" strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="58" cy="24" r="10" fill="#E5B85C" />
        <path d="M58 18 L60 22 L64 22.5 L61 25.5 L61.5 29.5 L58 27.5 L54.5 29.5 L55 25.5 L52 22.5 L56 22 Z" fill="#123C32" />
      </svg>
    );
  }
  if (role === 'wishmaker') {
    return (
      <svg viewBox="0 0 88 88" fill="none" style={{ width: 72, height: 72 }} aria-hidden="true">
        <circle cx="44" cy="44" r="39" fill="#8C262E" stroke="#E5B85C" strokeWidth="2.5" />
        {/* Heart-Ribbon Gift */}
        <rect x="24" y="36" width="40" height="30" rx="6" fill="#FFF9EF" />
        <rect x="21" y="29" width="46" height="10" rx="4" fill="#F3E5CC" />
        <rect x="40" y="29" width="8" height="37" fill="#D94A4A" />
        <path d="M44 29 C37 29 33 21 37 18 C40 16 43 23 44 29 Z" fill="#E5B85C" />
        <path d="M44 29 C51 29 55 21 51 18 C48 16 45 23 44 29 Z" fill="#E5B85C" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 88 88" fill="none" style={{ width: 72, height: 72 }} aria-hidden="true">
      <circle cx="44" cy="44" r="39" fill="#3B2A54" stroke="#E5B85C" strokeWidth="2.5" />
      {/* Golden Envelope & Spark */}
      <rect x="21" y="30" width="46" height="32" rx="7" fill="#FFF9EF" />
      <path d="M23 33 L44 48 L65 33" stroke="#D94A4A" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="44" cy="47" r="6" fill="#E5B85C" />
      <path d="M44 17 L46.5 22 L52 23 L46.5 24.5 L44 30 L41.5 24.5 L36 23 L41.5 22 Z" fill="#FBE29D" />
    </svg>
  );
}

export function FestiveGiftCluster({ compact = false }) {
  return (
    <svg
      viewBox="0 0 280 210"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width: '100%', maxWidth: compact ? 210 : 270, height: 'auto', display: 'block', margin: '0 auto' }}
      aria-hidden="true"
    >
      <ellipse cx="140" cy="186" rx="98" ry="12" fill="rgba(0,0,0,0.22)" />

      {/* Back Mini Tree Silhouette */}
      <polygon points="74,56 42,134 106,134" fill="#1E5F4F" />
      <polygon points="74,92 32,168 116,168" fill="#174C3F" />
      <circle cx="74" cy="52" r="5" fill="#E5B85C" />

      {/* Right Gold Gift Box */}
      <g className="gift-float-2">
        <rect x="164" y="102" width="76" height="74" rx="11" fill="#E5B85C" />
        <rect x="158" y="90" width="88" height="18" rx="6" fill="#F2CB74" />
        <rect x="196" y="90" width="12" height="86" fill="#D94A4A" />
        <path d="M202 90 C190 90 183 76 192 72 C197 70 200 81 202 90 Z" fill="#D94A4A" />
        <path d="M202 90 C214 90 221 76 212 72 C207 70 204 81 202 90 Z" fill="#D94A4A" />
      </g>

      {/* Center Crimson Hero Gift Box */}
      <g className="gift-float-1">
        <rect x="76" y="88" width="106" height="92" rx="14" fill="#D94A4A" />
        <rect x="76" y="88" width="106" height="14" fill="rgba(0,0,0,0.12)" />
        <rect x="120" y="88" width="18" height="92" fill="#FFF9EF" />
        <rect x="68" y="64" width="122" height="26" rx="9" fill="#E75C5C" />
        <rect x="118" y="64" width="22" height="26" fill="#FFF9EF" />
        <path d="M129 64 C113 64 100 47 107 37 C113 28 124 41 129 61 Z" fill="#E5B85C" />
        <path d="M129 64 C145 64 158 47 151 37 C145 28 134 41 129 61 Z" fill="#E5B85C" />
        <circle cx="129" cy="61" r="6.5" fill="#FFF9EF" />
      </g>

      {/* Twinkling Stars */}
      <path d="M36 62 L39 69 L46 72 L39 75 L36 82 L33 75 L26 72 L33 69 Z" fill="#E5B85C" className="star-twinkle-1" />
      <path d="M242 42 L244 48 L250 50 L244 52 L242 58 L240 52 L234 50 L240 48 Z" fill="#FFF9EF" className="star-twinkle-2" />
    </svg>
  );
}

export function StepMiniIllustration({ step }) {
  if (step === 1) {
    return (
      <svg viewBox="0 0 64 64" fill="none" style={{ width: 48, height: 48 }} aria-hidden="true">
        <rect x="12" y="14" width="40" height="38" rx="10" fill="#FFF9EF" stroke="#E5B85C" strokeWidth="2" />
        <path d="M22 28 H42 M22 36 H36" stroke="#123C32" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="46" cy="18" r="8" fill="#D94A4A" />
        <path d="M46 14 V22 M42 18 H50" stroke="#FFF9EF" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (step === 2) {
    return (
      <svg viewBox="0 0 64 64" fill="none" style={{ width: 48, height: 48 }} aria-hidden="true">
        <rect x="10" y="18" width="44" height="30" rx="8" fill="#123C32" />
        <path d="M12 21 L32 36 L52 21" stroke="#E5B85C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="48" cy="18" r="7" fill="#D94A4A" />
        <path d="M48 14 L49.5 17 L52.5 17.5 L50 19.5 L50.5 22.5 L48 21 L45.5 22.5 L46 19.5 L43.5 17.5 L46.5 17 Z" fill="#FFF9EF" />
      </svg>
    );
  }
  if (step === 3) {
    return (
      <svg viewBox="0 0 64 64" fill="none" style={{ width: 48, height: 48 }} aria-hidden="true">
        <rect x="14" y="12" width="36" height="42" rx="9" fill="#E5B85C" />
        <rect x="20" y="20" width="24" height="26" rx="5" fill="#123C32" />
        <path d="M32 27 L34 31 L38 32 L34 33.5 L32 38 L30 33.5 L26 32 L30 31 Z" fill="#FFF9EF" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" fill="none" style={{ width: 48, height: 48 }} aria-hidden="true">
      <rect x="14" y="26" width="36" height="26" rx="7" fill="#D94A4A" />
      <rect x="12" y="20" width="40" height="9" rx="4" fill="#E75C5C" />
      <rect x="29" y="20" width="6" height="32" fill="#E5B85C" />
      <path d="M32 20 C26 20 22 14 25 11 C28 9 31 15 32 20 Z" fill="#E5B85C" />
      <path d="M32 20 C38 20 42 14 39 11 C36 9 33 15 32 20 Z" fill="#E5B85C" />
    </svg>
  );
}

export function MagicRevealGiftBox({ opening = false }) {
  return (
    <div className={`magic-gift-wrap ${opening ? 'is-opening' : ''}`}>
      <div className="magic-gift-aura" />
      <svg
        viewBox="0 0 240 220"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="magic-gift-svg"
        aria-hidden="true"
      >
        <ellipse cx="120" cy="196" rx="74" ry="11" fill="rgba(0,0,0,0.3)" />

        {/* Golden Light Rays Rising When Opening */}
        <g className="magic-light-rays">
          <polygon points="120,96 70,12 104,12" fill="#FBE29D" opacity="0.45" />
          <polygon points="120,96 112,6 130,6" fill="#FFF9EF" opacity="0.6" />
          <polygon points="120,96 138,12 172,12" fill="#E5B85C" opacity="0.45" />
        </g>

        {/* Box Base */}
        <rect x="52" y="92" width="136" height="96" rx="15" fill="#D94A4A" />
        <rect x="52" y="92" width="136" height="16" fill="rgba(0,0,0,0.14)" />
        <rect x="107" y="92" width="26" height="96" fill="#E5B85C" />
        <rect x="52" y="134" width="136" height="14" fill="#E5B85C" opacity="0.9" />

        {/* Lid & Bow Group */}
        <g className="magic-gift-lid">
          <rect x="42" y="62" width="156" height="32" rx="10" fill="#E85C5C" />
          <rect x="105" y="62" width="30" height="32" fill="#F2CB74" />
          <path
            d="M120 62 C100 62 80 44 86 30 C92 17 112 30 120 56 Z"
            fill="#E5B85C"
            stroke="#FFF9EF"
            strokeWidth="2"
          />
          <path
            d="M120 62 C140 62 160 44 154 30 C148 17 128 30 120 56 Z"
            fill="#E5B85C"
            stroke="#FFF9EF"
            strokeWidth="2"
          />
          <circle cx="120" cy="58" r="8" fill="#FFF9EF" />
        </g>

        {/* Twinkling Stars Around Gift */}
        <path d="M26 52 L29 60 L37 63 L29 66 L26 74 L23 66 L15 63 L23 60 Z" fill="#FBE29D" className="star-twinkle-1" />
        <path d="M214 44 L217 51 L224 54 L217 57 L214 64 L211 57 L204 54 L211 51 Z" fill="#FFF9EF" className="star-twinkle-2" />
        <circle cx="204" cy="126" r="4" fill="#E5B85C" className="star-twinkle-3" />
        <circle cx="34" cy="134" r="3.5" fill="#FBE29D" className="star-twinkle-2" />
      </svg>
    </div>
  );
}
