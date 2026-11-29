// Animated WrapWise cart that fills with gifts while the agents work

function Gift({ x, w, h, box, ribbon, className }: { x: number; w: number; h: number; box: string; ribbon: string; className: string }) {
  const cx = x + w / 2;
  const top = 30 - h; // gifts start above the cart and drop in
  return (
    <g className={`ww-drop ${className}`}>
      <rect x={x} y={top} width={w} height={h} rx="2.5" fill={box} />
      <rect x={cx - 1.5} y={top} width="3" height={h} fill={ribbon} />
      <rect x={x} y={top + h * 0.35} width={w} height="3" fill={ribbon} />
      <ellipse cx={cx - 3.5} cy={top - 2} rx="3.5" ry="2.5" fill="none" stroke={ribbon} strokeWidth="2" />
      <ellipse cx={cx + 3.5} cy={top - 2} rx="3.5" ry="2.5" fill="none" stroke={ribbon} strokeWidth="2" />
    </g>
  );
}

export default function CartLoader({ label, size = 120 }: { label?: string; size?: number }) {
  return (
    <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
      <svg viewBox="0 0 120 112" width={size} height={(size * 112) / 120} aria-hidden="true">
        <Gift x={30} w={22} h={20} box="#BF6347" ribbon="#F3EBDD" className="ww-drop-1" />
        <Gift x={68} w={20} h={18} box="#1D627A" ribbon="#F3EBDD" className="ww-drop-2" />
        <Gift x={50} w={20} h={22} box="#F3EBDD" ribbon="#BF6347" className="ww-drop-3" />

        {/* Cart */}
        <g className="ww-cart" fill="none" stroke="#1D627A" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 30 H16 L23 46 H106 L97 88 H33 L23 46" />
        </g>
        <circle className="ww-wheel" cx="45" cy="101" r="7" fill="#1D627A" />
        <circle className="ww-wheel" cx="86" cy="101" r="7" fill="#1D627A" />
      </svg>
      {label && <p className="text-meta font-medium text-muted">{label}</p>}
    </div>
  );
}
