// Home illustration: morning light on a wall, a wooden table, a medicine box,
// a small bottle, a tablet strip, reading glasses and a glass of water.
// Layered SVG, no faces, no result colours. Decorative only (aria-hidden).

const LEAF = "M0 0C10-13 30-13 40 0 30 12 10 12 0 0Z";

/** One leaf with its midrib, placed by position, angle and size. */
function Leaf({ x, y, r, s = 1, fill }: { x: number; y: number; r: number; s?: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <path d={LEAF} fill={fill} />
      <path d="M2 0C14-2 24-2 36 0" fill="none" stroke="#2F3D30" strokeOpacity=".35" strokeWidth=".8" />
    </g>
  );
}

export function HomeScene({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 390 400" preserveAspectRatio="xMidYMax slice" aria-hidden focusable="false">
      <defs>
        <linearGradient id="hs-wall" x1="0" y1="0" x2=".6" y2="1">
          <stop offset="0" stopColor="#E9D5B3" />
          <stop offset=".55" stopColor="#E3CBA4" />
          <stop offset="1" stopColor="#D3B58A" />
        </linearGradient>
        <linearGradient id="hs-sun" x1="0" y1="0" x2=".5" y2="1">
          <stop offset="0" stopColor="#FFF8E4" stopOpacity=".95" />
          <stop offset="1" stopColor="#FFEFC9" stopOpacity=".45" />
        </linearGradient>
        <linearGradient id="hs-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#A9754A" />
          <stop offset="1" stopColor="#C5935F" />
        </linearGradient>
        <linearGradient id="hs-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8A5A37" />
          <stop offset="1" stopColor="#6E452B" />
        </linearGradient>
        <linearGradient id="hs-boxface" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFBF2" />
          <stop offset="1" stopColor="#F0E5CF" />
        </linearGradient>
        <linearGradient id="hs-bottle" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4A5A48" />
          <stop offset=".28" stopColor="#8A9C7C" />
          <stop offset=".55" stopColor="#5C6F5D" />
          <stop offset="1" stopColor="#35422F" />
        </linearGradient>
        <linearGradient id="hs-water" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8FAFB4" stopOpacity=".72" />
          <stop offset=".3" stopColor="#E4F0EE" stopOpacity=".5" />
          <stop offset=".75" stopColor="#A9C5C6" stopOpacity=".55" />
          <stop offset="1" stopColor="#6F9298" stopOpacity=".75" />
        </linearGradient>
        <linearGradient id="hs-foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F4F2EC" />
          <stop offset=".45" stopColor="#C9C6BD" />
          <stop offset=".7" stopColor="#E9E6DE" />
          <stop offset="1" stopColor="#AFABA1" />
        </linearGradient>
        <radialGradient id="hs-pill" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".65" stopColor="#E7E3D8" />
          <stop offset="1" stopColor="#A9A499" />
        </radialGradient>
        <linearGradient id="hs-clay" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#B9825E" />
          <stop offset=".35" stopColor="#C9946C" />
          <stop offset="1" stopColor="#7C4F3C" />
        </linearGradient>
        <filter id="hs-soft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5" /></filter>
        <filter id="hs-haze" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="9" /></filter>
      </defs>

      {/* Wall and the morning light through a window */}
      <rect width="390" height="400" fill="url(#hs-wall)" />
      <g filter="url(#hs-soft)">
        <path d="M40 40 152 58 196 286 84 286Z" fill="url(#hs-sun)" />
        <path d="M168 61 264 76 308 286 212 286Z" fill="url(#hs-sun)" />
        <path d="M70 148 290 178" stroke="#D9BF95" strokeWidth="9" opacity=".8" />
      </g>
      {/* Shadow of the plant on the wall */}
      <g fill="#8C6F48" opacity=".2" filter="url(#hs-soft)">
        <path d={LEAF} transform="translate(298 168) rotate(-140) scale(1.5)" />
        <path d={LEAF} transform="translate(312 140) rotate(-105) scale(1.4)" />
        <path d={LEAF} transform="translate(306 205) rotate(-165) scale(1.3)" />
        <path d="M322 270C312 220 310 180 306 130" fill="none" stroke="#8C6F48" strokeWidth="4" />
      </g>

      {/* Table */}
      <path d="M0 278H390V352H0Z" fill="url(#hs-top)" />
      <path d="M0 278H390" stroke="#E8C694" strokeWidth="2" />
      <g fill="none" stroke="#8A5A37" strokeOpacity=".28" strokeWidth="1.2">
        <path d="M0 296c60-5 120 6 200 1s130-4 190 2" />
        <path d="M0 318c80 4 110-7 190-3s140 8 200-1" />
        <path d="M0 340c50-6 140 5 220 0s120-6 170-2" />
        <path d="M58 306c22-8 52-7 70 1" />
      </g>
      {/* Sunlight lying on the table */}
      <path d="M86 280 214 280 272 352 120 352Z" fill="#FFE9B8" opacity=".28" filter="url(#hs-soft)" />
      <path d="M0 352H390V362H0Z" fill="#D9AC75" />
      <path d="M0 362H390V400H0Z" fill="url(#hs-front)" />
      <path d="M0 376c90 5 180-5 270 0s90 2 120 0" fill="none" stroke="#4E2F1C" strokeOpacity=".3" strokeWidth="1.2" />

      {/* Contact shadows, thrown away from the window */}
      <g fill="#3B2314" opacity=".34" filter="url(#hs-soft)">
        <ellipse cx="124" cy="318" rx="76" ry="10" />
        <ellipse cx="212" cy="320" rx="40" ry="8" />
        <ellipse cx="279" cy="315" rx="40" ry="8" />
        <ellipse cx="358" cy="306" rx="34" ry="8" />
      </g>

      {/* Plant in a clay pot */}
      <g>
        <path d="M352 264C348 226 338 196 322 168" fill="none" stroke="#56684F" strokeWidth="3" />
        <path d="M354 264C356 224 366 196 384 174" fill="none" stroke="#56684F" strokeWidth="3" />
        <path d="M350 264C338 240 324 232 306 228" fill="none" stroke="#56684F" strokeWidth="2.5" />
        <Leaf x={322} y={168} r={-128} s={1.05} fill="#849671" />
        <Leaf x={330} y={182} r={-176} s={1.1} fill="#5C6F5D" />
        <Leaf x={340} y={202} r={-48} s={1.15} fill="#6F8361" />
        <Leaf x={340} y={214} r={-156} s={.95} fill="#849671" />
        <Leaf x={384} y={174} r={-70} s={1} fill="#6F8361" />
        <Leaf x={372} y={192} r={-145} s={.9} fill="#5C6F5D" />
        <Leaf x={364} y={214} r={-20} s={1} fill="#849671" />
        <Leaf x={306} y={228} r={-168} s={.85} fill="#6F8361" />
        <Leaf x={322} y={232} r={-102} s={.9} fill="#5C6F5D" />
        <path d="M328 262h54l-8 42c-1 4-5 6-19 6s-18-2-19-6Z" fill="url(#hs-clay)" />
        <rect x="325" y="255" width="60" height="12" rx="4" fill="url(#hs-clay)" />
        <path d="M328 267h54" stroke="#5B3626" strokeOpacity=".35" strokeWidth="2" />
      </g>

      {/* Medicine box, seen a little from the right */}
      <g>
        <path d="M62 214 80 200H176L160 214Z" fill="#FFFDF7" />
        <path d="M160 214 176 200V300L160 316Z" fill="#D8C7A6" />
        <rect x="62" y="214" width="98" height="102" rx="2" fill="url(#hs-boxface)" />
        <path d="M62 276h98v26H62Z" fill="#5C6F5D" />
        <path d="M160 276 176 262v25l-16 15Z" fill="#48584A" />
        <path d="M80 226 68 231v9c0 8 5 13 12 16 7-3 12-8 12-16v-9Z" fill="#39221E" />
        <rect x="73" y="237" width="14" height="7" rx="3.500" fill="#FFFCF6" transform="rotate(-40 80 240.500)" />
        <rect x="100" y="232" width="48" height="6" rx="3" fill="#6B443D" opacity=".75" />
        <rect x="100" y="244" width="36" height="4" rx="2" fill="#6B443D" opacity=".35" />
        <rect x="74" y="262" width="62" height="4" rx="2" fill="#BC924C" />
        <rect x="74" y="284" width="44" height="4" rx="2" fill="#FFFCF6" opacity=".85" />
        <rect x="74" y="292" width="28" height="3" rx="1.500" fill="#FFFCF6" opacity=".55" />
        <path d="M62 214h98" stroke="#fff" strokeWidth="1.200" />
      </g>

      {/* Small bottle */}
      <g>
        <path d="M188 246c0-9 9-9 9-17v-7h28v7c0 8 9 8 9 17v66c0 4-3 6-7 6h-32c-4 0-7-2-7-6Z" fill="url(#hs-bottle)" />
        <rect x="194" y="207" width="34" height="18" rx="3" fill="#F2EADA" />
        <path d="M200 208v16M206 208v16M212 208v16M218 208v16M223 208v16" stroke="#B7A98C" strokeWidth="1.200" />
        <rect x="188" y="258" width="46" height="38" fill="#F6EEDC" />
        <rect x="195" y="266" width="30" height="5" rx="2.500" fill="#6B443D" opacity=".8" />
        <rect x="195" y="277" width="22" height="3" rx="1.500" fill="#6B443D" opacity=".4" />
        <rect x="195" y="284" width="32" height="3" rx="1.500" fill="#BC924C" />
        <path d="M195 250v60" stroke="#fff" strokeOpacity=".35" strokeWidth="3" strokeLinecap="round" />
      </g>

      {/* Glass of water with the light passing through it */}
      <ellipse cx="300" cy="326" rx="22" ry="6" fill="#FFF0C6" opacity=".75" filter="url(#hs-soft)" />
      <g>
        <path d="M250 222 256 310c1 5 10 8 23 8s22-3 23-8l6-88Z" fill="#FFFFFF" fillOpacity=".2" />
        <path d="M253 252 257 308c1 4 9 7 22 7s21-3 22-7l4-56Z" fill="url(#hs-water)" />
        <ellipse cx="279" cy="252" rx="26" ry="6" fill="#CFE1E0" fillOpacity=".85" stroke="#FFFFFF" strokeOpacity=".8" />
        <path d="M250 222 256 310c1 5 10 8 23 8s22-3 23-8l6-88" fill="none" stroke="#FFFFFF" strokeOpacity=".9" strokeWidth="1.600" />
        <ellipse cx="279" cy="222" rx="29" ry="6.500" fill="none" stroke="#FFFFFF" strokeWidth="2" />
        <path d="M258 230 262 302" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" opacity=".75" />
        <path d="M299 232 297 270" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity=".6" />
        <path d="M262 312c10 3 24 3 34 0" fill="none" stroke="#5E848A" strokeOpacity=".55" strokeWidth="2" />
      </g>

      {/* Tablet strip lying in front */}
      <g transform="translate(160 322) rotate(-7)">
        <rect x="4" y="6" width="126" height="40" rx="6" fill="#3B2314" opacity=".3" filter="url(#hs-soft)" />
        <rect width="126" height="40" rx="6" fill="url(#hs-foil)" />
        <path d="M0 20h126" stroke="#8F8B82" strokeOpacity=".5" strokeDasharray="2 3" />
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <ellipse cx={17 + i * 23} cy="10.5" rx="8.5" ry="6.2" fill="url(#hs-pill)" />
            <ellipse cx={17 + i * 23} cy="29.5" rx="8.5" ry="6.2" fill="url(#hs-pill)" />
          </g>
        ))}
        <path d="M3 3h90" stroke="#fff" strokeOpacity=".9" strokeWidth="1.500" strokeLinecap="round" />
      </g>

      {/* Folded reading glasses */}
      <g transform="translate(46 331) rotate(5)">
        <g fill="#3B2314" opacity=".25" filter="url(#hs-soft)"><ellipse cx="40" cy="20" rx="46" ry="6" /></g>
        <g fill="#FFF6E2" fillOpacity=".28" stroke="#39221E" strokeWidth="3.400">
          <path d="M2 4c10-4 24-4 32 0 0 14-7 20-16 20S2 18 2 4Z" />
          <path d="M46 4c8-4 22-4 32 0 0 14-7 20-16 20S46 18 46 4Z" />
        </g>
        <path d="M34 6c4-3 8-3 12 0M2 5-8 1M78 5 92 2 98 12" fill="none" stroke="#39221E" strokeWidth="3" strokeLinecap="round" />
        <path d="M8 8c4-2 9-3 14-2M52 8c4-2 9-3 14-2" fill="none" stroke="#fff" strokeWidth="1.500" strokeLinecap="round" />
      </g>

      {/* A haze of light over everything, from the window side */}
      <ellipse cx="60" cy="120" rx="120" ry="90" fill="#FFF6DE" opacity=".3" filter="url(#hs-haze)" />
    </svg>
  );
}

/** A small still life for empty screens: an open, waiting medicine box. */
export function EmptyShelf({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 260 150" aria-hidden focusable="false">
      <ellipse cx="130" cy="128" rx="118" ry="9" fill="#39221E" opacity=".1" />
      <path d="M12 122h236" stroke="#A9754A" strokeWidth="6" strokeLinecap="round" />
      <path d="M70 62 88 46h92l-18 16Z" fill="#E4D5B6" />
      <path d="M162 62 180 46v60l-18 14Z" fill="#D2BF9B" />
      <rect x="70" y="62" width="92" height="58" rx="2" fill="#FFFAEF" stroke="#D2BF9B" />
      <path d="M70 92h92v16H70Z" fill="#5C6F5D" />
      <path d="M70 62 52 40h88l22 22Z" fill="#F6EEDC" stroke="#D2BF9B" />
      <path d="M102 70 90 75v8c0 8 5 13 12 15 7-2 12-7 12-15v-8Z" fill="#39221E" />
      <path d="M210 118V74c0-8 4-10 4-16h16c0 6 4 8 4 16v44Z" fill="#849671" />
      <rect x="212" y="46" width="20" height="12" rx="2" fill="#F2EADA" />
      <rect x="210" y="84" width="24" height="20" fill="#F6EEDC" />
      <path d={LEAF} transform="translate(36 118) rotate(-112)" fill="#5C6F5D" />
      <path d={LEAF} transform="translate(36 118) rotate(-64) scale(.85)" fill="#849671" />
      <path d={LEAF} transform="translate(36 118) rotate(-150) scale(.75)" fill="#849671" />
    </svg>
  );
}
