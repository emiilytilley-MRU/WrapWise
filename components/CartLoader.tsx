// Animated WrapWise cart while the agents work: gifts drop into the logo cart as it rolls along.
//
// The cart IS the logo (/public/logo.png, 216 x 204 px), so its shape, rounded corners,
// lettering and colours are exactly the same. Only two parts of the logo are swapped out:
// the bow (the dropping gifts take its place) and the wheels (redrawn in the same spot and
// size so they can spin). Animations live in globals.css (ww-*).

const TEAL = "#1D627A";
const TERRACOTTA = "#BF6347";
const CREAM = "#F3EBDD";
const PAPER = "#FAF7F1";

// Logo measurements, in logo pixels
const LOGO_W = 216;
const LOGO_H = 204;
const RIM = 51; // top of the basket
const WHEELS = [
  { cx: 83.5, cy: 187.5 },
  { cx: 160.5, cy: 187.5 },
];
const WHEEL_R = 12;

// Drawing area: the logo, plus room on the left for speed lines and below for the ground
const VIEW = { x: -20, y: 0, w: 246, h: 212 };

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
  const top = RIM + 14 - h; // the bottom sits just inside the basket, so most of the gift peeks out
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
      <rect x={x} y={top + 9} width={w} height="2.5" fill="#000" opacity="0.08" />
      <rect x={cx - 2.8} y={top} width="5.6" height={h} fill={ribbon} />
      {/* Bow: two loops and a knot */}
      <ellipse cx={cx - 6.6} cy={top - 4} rx="7" ry="4.3" transform={`rotate(-28 ${cx - 6.6} ${top - 4})`} fill={ribbon} />
      <ellipse cx={cx + 6.6} cy={top - 4} rx="7" ry="4.3" transform={`rotate(28 ${cx + 6.6} ${top - 4})`} fill={ribbon} />
      <circle cx={cx} cy={top - 1} r="3.2" fill={ribbon} />
    </g>
  );
}

// size = the height of the cart on screen in px. The default matches the large logo (h-28 = 112px).
export default function CartLoader({ label, size = 112 }: { label?: string; size?: number }) {
  const scale = size / LOGO_H;
  return (
    <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
      <svg
        viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
        width={VIEW.w * scale}
        height={VIEW.h * scale}
        aria-hidden="true"
        className="overflow-visible"
      >
        <defs>
          {/* Everything in the logo except the bow (top middle) and the wheels (bottom strip) */}
          <clipPath id="ww-logo-no-bow">
            <path d={`M0 0 H70 V${RIM} H178 V0 H${LOGO_W} V173 H0 Z`} />
          </clipPath>
        </defs>

        {/* Ground sliding past, so the cart looks like it's rolling */}
        <line
          className="ww-ground"
          x1="-8"
          y1="207"
          x2="222"
          y2="207"
          stroke="#E6E0D6"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="18 14"
        />

        {/* Speed lines behind the cart */}
        <g stroke={TEAL} strokeWidth="4" strokeLinecap="round" opacity="0.35">
          <line className="ww-speed ww-speed-1" x1="-18" y1="84" x2="-2" y2="84" />
          <line className="ww-speed ww-speed-2" x1="-13" y1="104" x2="0" y2="104" />
          <line className="ww-speed ww-speed-3" x1="-18" y1="124" x2="-2" y2="124" />
        </g>

        {/* Wheels: same place and size as the logo's, with a small mark so you can see them turn */}
        {WHEELS.map((w) => (
          <g key={w.cx} className="ww-wheel">
            <circle cx={w.cx} cy={w.cy} r={WHEEL_R} fill={TEAL} />
            <circle cx={w.cx} cy={w.cy} r="3.2" fill={CREAM} />
            <circle cx={w.cx + 6.8} cy={w.cy} r="1.9" fill={CREAM} opacity="0.85" />
          </g>
        ))}

        {/* The cart body dips slightly each time a gift lands */}
        <g className="ww-cart">
          <Gift n={1} x={58} w={38} h={36} box={TERRACOTTA} ribbon={CREAM} />
          <Gift n={2} x={146} w={34} h={32} box={TEAL} ribbon={CREAM} />
          <Gift n={3} x={101} w={36} h={44} box={CREAM} ribbon={TERRACOTTA} />

          {/* The inside of the basket, so gifts disappear into it (the logo itself is see-through there) */}
          <path d="M36 58 H203 L193 162 H52 Z" fill={PAPER} />

          {/* The logo itself */}
          <image href="/logo.png" x="0" y="0" width={LOGO_W} height={LOGO_H} clipPath="url(#ww-logo-no-bow)" />
        </g>
      </svg>
      {label && <p className="text-meta font-medium text-muted">{label}</p>}
    </div>
  );
}
