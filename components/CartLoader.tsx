// Animated WrapWise cart (the logo) rolling along while gifts drop into it.
// Shown while the agents work. Animations live in globals.css (ww-*).

const TEAL = "#1D627A";
const TERRACOTTA = "#BF6347";
const CREAM = "#F3EBDD";

// The rim of the basket: gifts land so their tops (and bows) peek out above it
const RIM = 46;

function Gift({
  x,
  w,
  h,
  box,
  ribbon,
  n,
}: {
  x: number;
  w: number;
  h: number;
  box: string;
  ribbon: string;
  n: 1 | 2 | 3;
}) {
  const cx = x + w / 2;
  const top = RIM + 8 - h; // the bottom sits just inside the basket, so most of the gift peeks out
  return (
    <g className={`ww-gift ww-gift-${n}`}>
      <rect
        x={x}
        y={top}
        width={w}
        height={h}
        rx="3"
        fill={box}
        // A faint outline keeps the cream gift visible on the cream page
        {...(box === CREAM ? { stroke: TERRACOTTA, strokeOpacity: 0.35, strokeWidth: 1.2 } : {})}
      />
      {/* Lid line and ribbon */}
      <rect x={x} y={top + 6} width={w} height="1.6" fill="#000" opacity="0.08" />
      <rect x={cx - 1.75} y={top} width="3.5" height={h} fill={ribbon} />
      {/* Bow: two loops and a knot */}
      <ellipse cx={cx - 4.2} cy={top - 2.6} rx="4.4" ry="2.7" transform={`rotate(-28 ${cx - 4.2} ${top - 2.6})`} fill={ribbon} />
      <ellipse cx={cx + 4.2} cy={top - 2.6} rx="4.4" ry="2.7" transform={`rotate(28 ${cx + 4.2} ${top - 2.6})`} fill={ribbon} />
      <circle cx={cx} cy={top - 0.6} r="2" fill={ribbon} />
    </g>
  );
}

function Wheel({ cx }: { cx: number }) {
  return (
    <g className="ww-wheel">
      <circle cx={cx} cy="106" r="8" fill={TEAL} />
      <circle cx={cx} cy="106" r="2.2" fill={CREAM} />
      {/* A small mark so you can see the wheel turning */}
      <circle cx={cx + 4.4} cy="106" r="1.3" fill={CREAM} opacity="0.85" />
    </g>
  );
}

export default function CartLoader({ label, size = 140 }: { label?: string; size?: number }) {
  return (
    <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
      <svg viewBox="0 0 170 124" width={size} height={(size * 124) / 170} aria-hidden="true" className="overflow-visible">
        {/* Ground sliding past, so the cart looks like it's rolling */}
        <line className="ww-ground" x1="8" y1="117" x2="164" y2="117" stroke="#E6E0D6" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="12 9" />

        {/* Speed lines behind the cart */}
        <g stroke={TEAL} strokeWidth="2.5" strokeLinecap="round" opacity="0.35">
          <line className="ww-speed ww-speed-1" x1="2" y1="58" x2="13" y2="58" />
          <line className="ww-speed ww-speed-2" x1="5" y1="68" x2="14" y2="68" />
          <line className="ww-speed ww-speed-3" x1="2" y1="78" x2="13" y2="78" />
        </g>

        <Wheel cx={66} />
        <Wheel cx={120} />

        {/* The cart body dips slightly each time a gift lands */}
        <g className="ww-cart">
          <Gift n={1} x={58} w={25} h={24} box={TERRACOTTA} ribbon={CREAM} />
          <Gift n={2} x={110} w={22} h={21} box={TEAL} ribbon={CREAM} />
          <Gift n={3} x={84} w={23} h={28} box={CREAM} ribbon={TERRACOTTA} />

          {/* Basket, filled so the gifts sit inside it */}
          <path
            d="M40 46 H140 Q144.5 46 143.6 50.4 L135.6 89.6 Q134.8 94 130.3 94 H55 Q50.6 94 49.7 89.6 Z"
            fill="#FFFFFF"
            stroke={TEAL}
            strokeWidth="7"
            strokeLinejoin="round"
          />
          {/* Handle */}
          <path d="M20 30 H29 Q32.5 30 34 33.2 L40.5 47" fill="none" stroke={TEAL} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          {/* Wordmark on the basket, like the logo */}
          <text
            x="93"
            y="67"
            textAnchor="middle"
            fontSize="18"
            fill={TEAL}
            style={{ fontFamily: "var(--font-bricolage), Arial, sans-serif", fontWeight: 700, letterSpacing: "-0.4px" }}
          >
            wrap
          </text>
          <text
            x="93"
            y="85"
            textAnchor="middle"
            fontSize="18"
            fill={TERRACOTTA}
            style={{ fontFamily: "var(--font-bricolage), Arial, sans-serif", fontWeight: 700, letterSpacing: "-0.4px" }}
          >
            wise
          </text>
        </g>
      </svg>
      {label && <p className="text-meta font-medium text-muted">{label}</p>}
    </div>
  );
}
