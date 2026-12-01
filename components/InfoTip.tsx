"use client";

import { useEffect, useId, useRef, useState } from "react";

const WIDTH = 260; // tooltip width in px
const GAP = 8; // space between the ? and the tooltip, and from the screen edge

// A small "?" that shows a short explanation on hover, keyboard focus or tap.
// It's a span (not a <button>) so it can sit inside <label>s and forms without
// stealing the label's click or submitting the form.
export default function InfoTip({ children, label = "More info" }: { children: React.ReactNode; label?: string }) {
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; above: boolean } | null>(null);

  function show() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    // Fixed position so it isn't clipped by scrolling boxes, and kept on screen
    const left = Math.min(Math.max(r.left + r.width / 2 - WIDTH / 2, GAP), window.innerWidth - WIDTH - GAP);
    const above = r.bottom + 160 > window.innerHeight && r.top > 160;
    setPos({ left, top: above ? r.top - GAP : r.bottom + GAP, above });
  }

  function hideSoon() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setPos(null), 120);
  }

  // Close on Escape, scrolling, or tapping somewhere else
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  return (
    <span
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-describedby={pos ? id : undefined}
      aria-expanded={Boolean(pos)}
      onMouseEnter={show}
      onMouseLeave={hideSoon}
      onFocus={show}
      onBlur={hideSoon}
      onClick={(e) => {
        // Don't focus the input in a surrounding <label>, or open a surrounding link
        e.preventDefault();
        e.stopPropagation();
        show(); // a tap opens it; tapping anywhere else closes it
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (pos) setPos(null);
          else show();
        }
      }}
      className="ml-1.5 inline-flex h-4 w-4 shrink-0 cursor-help select-none items-center justify-center rounded-full border border-muted/50 align-middle font-sans text-[11px] font-semibold leading-none text-muted outline-none hover:border-brand hover:text-brand focus-visible:ring-2 focus-visible:ring-brand/40"
    >
      ?
      {pos && (
        <span
          id={id}
          role="tooltip"
          style={{ left: pos.left, top: pos.top, width: WIDTH, transform: pos.above ? "translateY(-100%)" : undefined }}
          className="pointer-events-none fixed z-[60] rounded-xl bg-ink px-3 py-2.5 text-left font-sans text-meta font-normal normal-case tracking-normal no-underline leading-snug text-white shadow-lg"
        >
          {children}
        </span>
      )}
    </span>
  );
}
