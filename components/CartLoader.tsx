// Animated WrapWise cart (the logo) rolling along while gifts drop into it.
// Shown while the agents work. Animations live in globals.css (ww-*).
//
// The cart is traced from /public/logo.png (216 x 204 px) and drawn in the same
// coordinates, so its shape, line weight, wheels and wordmark match the logo exactly.

const TEAL = "#1D627A";
const TERRACOTTA = "#BF6347";
const CREAM = "#F3EBDD";

// Logo measurements (in logo pixels)
const LOGO_HEIGHT = 204;
const RIM = 57; // centre of the basket's top edge
const STROKE = 11.5; // basket line thickness in the logo

// Drawing area: the logo, plus a little room on the left for speed lines and below for the ground
const VIEW = { x: -18, y: 0, w: 248, h: 214 };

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
  const top = RIM + 12 - h; // the bottom sits just inside the basket, so most of the gift peeks out
  return (
    <g className={`ww-gift ww-gift-${n}`}>
      <rect
        x={x}
        y={top}
        width={w}
        height={h}
        rx="4.5"
        fill={box}
        // A faint outline keeps the cream gift visible on the cream page
        {...(box === CREAM ? { stroke: TERRACOTTA, strokeOpacity: 0.35, strokeWidth: 1.8 } : {})}
      />
      {/* Lid line and ribbon */}
      <rect x={x} y={top + 9} width={w} height="2.5" fill="#000" opacity="0.08" />
      <rect x={cx - 2.8} y={top} width="5.6" height={h} fill={ribbon} />
      {/* Bow: two loops and a knot */}
      <ellipse cx={cx - 6.6} cy={top - 4} rx="7" ry="4.3" transform={`rotate(-28 ${cx - 6.6} ${top - 4})`} fill={ribbon} />
      <ellipse cx={cx + 6.6} cy={top - 4} rx="7" ry="4.3" transform={`rotate(28 ${cx + 6.6} ${top - 4})`} fill={ribbon} />
      <circle cx={cx} cy={top - 1} r="3.2" fill={ribbon} />
    </g>
  );
}

function Wheel({ cx }: { cx: number }) {
  return (
    <g className="ww-wheel">
      <circle cx={cx} cy="188" r="13.5" fill={TEAL} />
      <circle cx={cx} cy="188" r="3.6" fill={CREAM} />
      {/* A small mark so you can see the wheel turning */}
      <circle cx={cx + 7.6} cy="188" r="2.1" fill={CREAM} opacity="0.85" />
    </g>
  );
}

// size = the height of the cart on screen, in px. The default matches the large logo (h-28 = 112px).
export default function CartLoader({ label, size = 112 }: { label?: string; size?: number }) {
  const scale = size / LOGO_HEIGHT;
  const font = { fontFamily: "var(--font-bricolage), Arial, sans-serif", fontWeight: 800, letterSpacing: "-1.2px" };
  return (
    <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
      <svg
        viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
        width={VIEW.w * scale}
        height={VIEW.h * scale}
        aria-hidden="true"
        className="overflow-visible"
      >
        {/* Ground sliding past, so the cart looks like it's rolling */}
        <line
          className="ww-ground"
          x1="-6"
          y1="208"
          x2="222"
          y2="208"
          stroke="#E6E0D6"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="18 14"
        />

        {/* Speed lines behind the cart */}
        <g stroke={TEAL} strokeWidth="4" strokeLinecap="round" opacity="0.35">
          <line className="ww-speed ww-speed-1" x1="-16" y1="84" x2="0" y2="84" />
          <line className="ww-speed ww-speed-2" x1="-11" y1="104" x2="2" y2="104" />
          <line className="ww-speed ww-speed-3" x1="-16" y1="124" x2="0" y2="124" />
        </g>

        <Wheel cx={86} />
        <Wheel cx={180} />

        {/* The cart body dips slightly each time a gift lands */}
        <g className="ww-cart">
          <Gift n={1} x={62} w={38} h={36} box={TERRACOTTA} ribbon={CREAM} />
          <Gift n={2} x={148} w={34} h={32} box={TEAL} ribbon={CREAM} />
          <Gift n={3} x={104} w={36} h={44} box={CREAM} ribbon={TERRACOTTA} />

          {/* Basket (traced from the logo), filled so the gifts sit inside it */}
          <path
            d={`M33 ${RIM} H202 Q207.5 ${RIM} 207 62.5 L198.4 159.5 Q197.9 165 192.4 165 H55.5 Q50 165 49.2 159.6 Z`}
            fill="#FFFFFF"
            stroke={TEAL}
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
          {/* Handle */}
          <path
            d={`M9 39 H25 Q29.5 39 30.6 43.4 L34 ${RIM + 1}`}
            fill="none"
            stroke={TEAL}
            strokeWidth={STROKE - 1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Wordmark, placed as in the logo */}
          <text x="121" y="102" textAnchor="middle" fontSize="42" fill={TEAL} style={font}>
            wrap
          </text>
          <text x="121" y="142" textAnchor="middle" fontSize="42" fill={TERRACOTTA} style={font}>
            wise
          </text>
        </g>
      </svg>
      {label && <p className="text-meta font-medium text-muted">{label}</p>}
    </div>
  );
}
