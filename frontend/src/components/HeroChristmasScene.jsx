/**
 * Multi-layered, independently animated Christmas Hero Illustration:
 * - Two decorated pine trees with glowing fairy lights and golden toppers
 * - Hanging festive ornaments & twinkling golden stars
 * - Storybook-editorial Santa Claus carrying a large crimson bag overflowing with colorful presents
 * - Floating wrapped gift boxes with satin ribbons
 */
export default function HeroChristmasScene() {
  return (
    <div className="hero-scene-wrap" aria-hidden="true">
      {/* Soft ambient moonlight halo behind the scene */}
      <div className="hero-scene-halo" />

      <svg
        viewBox="0 0 560 500"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="hero-scene-svg"
      >
        <defs>
          <radialGradient id="moonGlow" cx="50%" cy="45%" r="50%">
            <stop offset="0%" stopColor="#E5B85C" stopOpacity="0.28" />
            <stop offset="60%" stopColor="#1B5A4B" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#0B2923" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="coatRed" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E55858" />
            <stop offset="55%" stopColor="#D94A4A" />
            <stop offset="100%" stopColor="#A92E2E" />
          </linearGradient>

          <linearGradient id="bagRed" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#D94A4A" />
            <stop offset="60%" stopColor="#B83232" />
            <stop offset="100%" stopColor="#852020" />
          </linearGradient>

          <linearGradient id="treeDark" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#206353" />
            <stop offset="100%" stopColor="#0C2E27" />
          </linearGradient>

          <linearGradient id="treeMid" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#267360" />
            <stop offset="100%" stopColor="#103A30" />
          </linearGradient>

          <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FBE29D" />
            <stop offset="50%" stopColor="#E5B85C" />
            <stop offset="100%" stopColor="#C18F2D" />
          </linearGradient>

          <linearGradient id="creamFur" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#F5EBD8" />
          </linearGradient>

          <filter id="softGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Backdrop Glow */}
        <circle cx="290" cy="240" r="215" fill="url(#moonGlow)" />

        {/* Subtle Snowy Horizon Base */}
        <ellipse cx="280" cy="452" rx="235" ry="28" fill="#08201B" opacity="0.7" />
        <ellipse cx="280" cy="444" rx="210" ry="18" fill="#184C40" opacity="0.45" />

        {/* Hanging Festive Ornaments */}
        <g className="ornament-sway">
          <line x1="88" y1="0" x2="88" y2="54" stroke="#E5B85C" strokeWidth="1.5" opacity="0.75" />
          <rect x="83" y="50" width="10" height="6" rx="2" fill="#E5B85C" />
          <circle cx="88" cy="70" r="14" fill="url(#coatRed)" />
          <path d="M80 65 Q88 73 96 65" stroke="#E5B85C" strokeWidth="2" fill="none" />
          <circle cx="83" cy="64" r="3" fill="#FFFFFF" opacity="0.45" />
        </g>

        <g className="ornament-sway-alt">
          <line x1="472" y1="0" x2="472" y2="66" stroke="#E5B85C" strokeWidth="1.5" opacity="0.75" />
          <rect x="467" y="62" width="10" height="6" rx="2" fill="#E5B85C" />
          <circle cx="472" cy="81" r="13" fill="url(#goldGrad)" />
          <circle cx="467" cy="76" r="3" fill="#FFFFFF" opacity="0.55" />
        </g>

        {/* Twinkling Golden Stars */}
        <g className="star-twinkle-1" filter="url(#softGlow)">
          <path d="M136 52 L140 62 L150 66 L140 70 L136 80 L132 70 L122 66 L132 62 Z" fill="#FBE29D" />
        </g>
        <g className="star-twinkle-2" filter="url(#softGlow)">
          <path d="M410 44 L413 52 L421 55 L413 58 L410 66 L407 58 L399 55 L407 52 Z" fill="#E5B85C" />
        </g>
        <g className="star-twinkle-3">
          <path d="M274 28 L277 36 L285 39 L277 42 L274 50 L271 42 L263 39 L271 36 Z" fill="#FFF9EF" />
        </g>
        <g className="star-twinkle-1">
          <circle cx="512" cy="175" r="3.5" fill="#FBE29D" />
          <circle cx="52" cy="182" r="3" fill="#E5B85C" />
          <circle cx="330" cy="78" r="2.8" fill="#FFF9EF" />
        </g>

        {/* LEFT LARGE DECORATED CHRISTMAS TREE */}
        <g>
          <rect x="96" y="392" width="24" height="44" rx="4" fill="#5D3A24" />
          <polygon points="108,132 42,248 174,248" fill="url(#treeMid)" />
          <polygon points="108,188 28,318 188,318" fill="url(#treeDark)" />
          <polygon points="108,248 14,398 202,398" fill="url(#treeMid)" />
          {/* Snow tips & Golden Garland */}
          <path d="M62 238 Q108 264 156 236" stroke="#E5B85C" strokeWidth="2.5" strokeDasharray="5 5" fill="none" opacity="0.85" />
          <path d="M46 310 Q108 342 172 308" stroke="#E5B85C" strokeWidth="2.5" strokeDasharray="5 5" fill="none" opacity="0.85" />
          <path d="M32 384 Q108 416 186 382" stroke="#FFF9EF" strokeWidth="2" opacity="0.3" fill="none" />
          {/* Tree Star Topper */}
          <path
            d="M108 112 L113 124 L126 126 L116 135 L119 148 L108 141 L97 148 L100 135 L90 126 L103 124 Z"
            fill="url(#goldGrad)"
            filter="url(#softGlow)"
          />
          {/* Glowing Tree Lights */}
          <circle cx="94" cy="212" r="4.5" fill="#FBE29D" className="tree-light-1" />
          <circle cx="128" cy="226" r="4.5" fill="#D94A4A" className="tree-light-2" />
          <circle cx="76" cy="284" r="5" fill="#D94A4A" className="tree-light-2" />
          <circle cx="118" cy="296" r="5" fill="#FBE29D" className="tree-light-1" />
          <circle cx="148" cy="278" r="4.5" fill="#FFF9EF" className="tree-light-3" />
          <circle cx="62" cy="360" r="5.5" fill="#FBE29D" className="tree-light-1" />
          <circle cx="108" cy="370" r="5.5" fill="#D94A4A" className="tree-light-2" />
          <circle cx="154" cy="356" r="5.5" fill="#FBE29D" className="tree-light-3" />
        </g>

        {/* RIGHT LARGE DECORATED CHRISTMAS TREE */}
        <g>
          <rect x="442" y="388" width="24" height="46" rx="4" fill="#5D3A24" />
          <polygon points="454,148 394,254 514,254" fill="url(#treeMid)" />
          <polygon points="454,202 380,322 528,322" fill="url(#treeDark)" />
          <polygon points="454,258 366,396 542,396" fill="url(#treeMid)" />
          <path d="M408 248 Q454 272 500 246" stroke="#E5B85C" strokeWidth="2.5" strokeDasharray="5 5" fill="none" opacity="0.85" />
          <path d="M394 316 Q454 346 514 314" stroke="#E5B85C" strokeWidth="2.5" strokeDasharray="5 5" fill="none" opacity="0.85" />
          {/* Tree Star Topper */}
          <path
            d="M454 128 L458 139 L470 141 L461 149 L464 161 L454 155 L444 161 L447 149 L438 141 L450 139 Z"
            fill="url(#goldGrad)"
            filter="url(#softGlow)"
          />
          {/* Glowing Tree Lights */}
          <circle cx="442" cy="222" r="4.5" fill="#D94A4A" className="tree-light-2" />
          <circle cx="472" cy="236" r="4.5" fill="#FBE29D" className="tree-light-1" />
          <circle cx="422" cy="296" r="5" fill="#FBE29D" className="tree-light-3" />
          <circle cx="464" cy="306" r="5" fill="#D94A4A" className="tree-light-2" />
          <circle cx="494" cy="292" r="4.5" fill="#FFF9EF" className="tree-light-1" />
          <circle cx="410" cy="364" r="5.5" fill="#D94A4A" className="tree-light-2" />
          <circle cx="456" cy="372" r="5.5" fill="#FBE29D" className="tree-light-1" />
          <circle cx="498" cy="360" r="5.5" fill="#FFF9EF" className="tree-light-3" />
        </g>

        {/* FLOATING GIFT BOXES AROUND SANTA */}
        {/* Floating Gift 1 (Top Left near Santa) */}
        <g className="gift-float-1">
          <rect x="148" y="132" width="48" height="42" rx="8" fill="#FFF9EF" />
          <rect x="144" y="122" width="56" height="14" rx="5" fill="#F5E5C8" />
          <rect x="167" y="122" width="10" height="52" fill="#D94A4A" />
          <path d="M172 122 C163 122 158 112 164 109 C168 107 171 116 172 122 Z" fill="#D94A4A" />
          <path d="M172 122 C181 122 186 112 180 109 C176 107 173 116 172 122 Z" fill="#D94A4A" />
        </g>

        {/* Floating Gift 2 (Top Right near Gift Bag) */}
        <g className="gift-float-2">
          <rect x="360" y="96" width="52" height="46" rx="9" fill="#1F6655" stroke="#E5B85C" strokeWidth="1.5" />
          <rect x="356" y="86" width="60" height="14" rx="5" fill="#267A65" />
          <rect x="381" y="86" width="10" height="56" fill="#E5B85C" />
          <path d="M386 86 C377 86 371 76 377 73 C381 71 384 80 386 86 Z" fill="#E5B85C" />
          <path d="M386 86 C395 86 401 76 395 73 C391 71 388 80 386 86 Z" fill="#E5B85C" />
        </g>

        {/* Floating Gift 3 (Bottom Left foreground) */}
        <g className="gift-float-3">
          <rect x="112" y="394" width="54" height="46" rx="9" fill="#D94A4A" />
          <rect x="108" y="384" width="62" height="14" rx="5" fill="#E75C5C" />
          <rect x="134" y="384" width="10" height="56" fill="#E5B85C" />
          <circle cx="139" cy="382" r="5" fill="#FFF9EF" />
        </g>

        {/* Floating Gift 4 (Bottom Right foreground) */}
        <g className="gift-float-2">
          <rect x="394" y="388" width="58" height="48" rx="9" fill="#E5B85C" />
          <rect x="390" y="378" width="66" height="14" rx="5" fill="#F0C76E" />
          <rect x="418" y="378" width="10" height="58" fill="#D94A4A" />
          <path d="M423 378 C414 378 408 368 414 365 C418 363 421 372 423 378 Z" fill="#D94A4A" />
          <path d="M423 378 C432 378 438 368 432 365 C428 363 425 372 423 378 Z" fill="#D94A4A" />
        </g>

        {/* SANTA CLAUS + OVERFLOWING GIFT BAG */}
        <g className="santa-float">
          {/* Large Red Christmas Gift Bag behind/beside Santa's right shoulder */}
          <g className="bag-sway">
            {/* Colorful Presents Peeking Out of the Gift Bag */}
            {/* Present A - Gold box */}
            <g transform="rotate(-12 332 232)">
              <rect x="306" y="198" width="44" height="48" rx="6" fill="#E5B85C" />
              <rect x="323" y="198" width="9" height="48" fill="#D94A4A" />
              <rect x="306" y="216" width="44" height="8" fill="#D94A4A" />
            </g>
            {/* Present B - Emerald box */}
            <g transform="rotate(14 362 236)">
              <rect x="336" y="188" width="42" height="54" rx="6" fill="#1F6A58" />
              <rect x="352" y="188" width="9" height="54" fill="#FFF9EF" />
              <path d="M356 188 C349 180 342 182 346 188 Z" fill="#E5B85C" />
              <path d="M356 188 C363 180 370 182 366 188 Z" fill="#E5B85C" />
            </g>
            {/* Present C - Cream polka/ribbon box */}
            <g transform="rotate(4 326 244)">
              <rect x="312" y="212" width="38" height="40" rx="6" fill="#FFF9EF" />
              <rect x="327" y="212" width="8" height="40" fill="#D94A4A" />
            </g>

            {/* Main Crimson Velvet Gift Sack */}
            <path
              d="M286 244 C308 236 368 234 388 262 C412 296 408 378 370 398 C332 418 278 408 268 366 C260 330 264 252 286 244 Z"
              fill="url(#bagRed)"
            />
            {/* Sack neck & golden drawstring */}
            <path
              d="M294 242 Q334 254 374 244"
              stroke="#E5B85C"
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M366 248 Q380 262 374 274"
              stroke="#E5B85C"
              strokeWidth="3.5"
              strokeLinecap="round"
              fill="none"
            />
            {/* Subtle highlight fold on sack */}
            <path
              d="M364 282 C382 310 380 358 358 380"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
          </g>

          {/* Santa Boots */}
          <path d="M214 406 L246 406 L246 426 Q246 434 234 434 L204 434 Q198 434 200 424 Z" fill="#182220" />
          <path d="M262 406 L294 406 L304 424 Q306 434 298 434 L262 434 Q256 434 256 426 Z" fill="#182220" />
          <rect x="212" y="400" width="36" height="9" rx="4" fill="url(#creamFur)" />
          <rect x="260" y="400" width="36" height="9" rx="4" fill="url(#creamFur)" />

          {/* Santa Legs */}
          <rect x="216" y="366" width="28" height="38" rx="8" fill="#A92E2E" />
          <rect x="264" y="366" width="28" height="38" rx="8" fill="#A92E2E" />

          {/* Santa Tailored Coat & Silhouette */}
          <path
            d="M196 240 C196 210 222 194 254 194 C286 194 312 210 312 240 L324 364 C324 378 308 384 254 384 C200 384 184 378 184 364 Z"
            fill="url(#coatRed)"
          />

          {/* Cream Coat Center & Bottom Fur Trim */}
          <rect x="244" y="218" width="20" height="156" rx="10" fill="url(#creamFur)" />
          <rect x="182" y="360" width="144" height="22" rx="11" fill="url(#creamFur)" />

          {/* Belt & Gold Buckle */}
          <rect x="190" y="304" width="128" height="18" rx="4" fill="#16221F" />
          <rect x="236" y="299" width="36" height="28" rx="6" fill="none" stroke="url(#goldGrad)" strokeWidth="5" />
          <rect x="246" y="308" width="16" height="10" rx="2" fill="#16221F" />

          {/* Left Arm Holding a Small Gift / Waving Gently */}
          <path
            d="M202 222 C176 234 166 262 174 288 C178 300 194 298 198 286 L210 246"
            fill="url(#coatRed)"
          />
          <circle cx="182" cy="290" r="11" fill="url(#creamFur)" />
          <circle cx="179" cy="298" r="11" fill="#123C32" />

          {/* Right Arm Reaching Back to Hold the Gift Bag Strap */}
          <path
            d="M304 220 C328 228 340 248 332 268 C326 280 310 278 304 266 L296 244"
            fill="url(#coatRed)"
          />
          <circle cx="326" cy="254" r="10" fill="url(#creamFur)" />
          <circle cx="332" cy="248" r="10" fill="#123C32" />

          {/* Santa Head & Warm Editorial Face */}
          <circle cx="254" cy="176" r="34" fill="#F8D2B8" />
          {/* Soft Rosy Cheeks */}
          <ellipse cx="236" cy="182" rx="6" ry="3.5" fill="#E5857B" opacity="0.45" />
          <ellipse cx="272" cy="182" rx="6" ry="3.5" fill="#E5857B" opacity="0.45" />
          {/* Warm Expressive Eyes */}
          <circle cx="242" cy="171" r="3" fill="#1E2C28" />
          <circle cx="266" cy="171" r="3" fill="#1E2C28" />
          <circle cx="243" cy="170" r="1" fill="#FFFFFF" />
          <circle cx="267" cy="170" r="1" fill="#FFFFFF" />
          {/* Soft Cream Eyebrows */}
          <path d="M234 163 Q242 159 249 163" stroke="#FFF9EF" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M259 163 Q266 159 274 163" stroke="#FFF9EF" strokeWidth="3.2" strokeLinecap="round" fill="none" />

          {/* Full Sculpted Beard & Mustache */}
          <path
            d="M220 180 C216 218 232 246 254 248 C276 246 292 218 288 180 C282 194 268 198 254 198 C240 198 226 194 220 180 Z"
            fill="url(#creamFur)"
          />
          {/* Mustache & Nose */}
          <path
            d="M254 182 C244 176 230 184 232 192 C234 198 248 194 254 188 C260 194 274 198 276 192 C278 184 264 176 254 182 Z"
            fill="#FFFFFF"
          />
          <circle cx="254" cy="179" r="5.5" fill="#E89E84" />

          {/* Santa Hat */}
          <path
            d="M218 154 C220 120 252 104 282 118 C302 126 308 148 302 162 C294 156 286 152 280 150 Z"
            fill="url(#coatRed)"
          />
          <rect x="214" y="148" width="80" height="16" rx="8" fill="url(#creamFur)" />
          <circle cx="305" cy="164" r="10" fill="#FFF9EF" />
          {/* Little Holly Pin on Hat */}
          <circle cx="232" cy="154" r="3.5" fill="#D94A4A" />
          <circle cx="238" cy="156" r="3" fill="#D94A4A" />
        </g>
      </svg>

      {/* Subtle Floating Festive Micro-Cards */}
      <div className="hero-badge-float hero-badge-top">
        <span className="hero-badge-dot" />
        <span>Mumbai → Bengaluru • Gift Ready</span>
      </div>
      <div className="hero-badge-float hero-badge-bottom">
        <span style={{ color: '#E5B85C' }}>★</span>
        <span>Zero-Spoiler Private Match</span>
      </div>
    </div>
  );
}
