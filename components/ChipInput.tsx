"use client";

import { useState } from "react";

type Props = {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  tone?: "cream" | "muted";
};

// Type something and press Enter (or a comma) to add it as a tag. Click × to remove.
export default function ChipInput({ values, onChange, placeholder, tone = "cream" }: Props) {
  const [text, setText] = useState("");

  function addFromText() {
    const parts = text
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const next = [...values];
    for (const part of parts) {
      if (!next.some((v) => v.toLowerCase() === part.toLowerCase())) next.push(part);
    }
    onChange(next);
    setText("");
  }

  const chipClass = tone === "cream" ? "bg-cream text-ink" : "bg-paper text-muted border border-line";

  return (
    <div className="mt-1 flex min-h-[42px] w-full flex-wrap items-center gap-2 rounded-lg border border-line bg-white px-2 py-1.5 focus-within:border-brand">
      {values.map((v) => (
        <span key={v} className={`flex items-center gap-1 rounded-full px-3 py-1 text-meta ${chipClass}`}>
          {v}
          <button
            type="button"
            onClick={() => onChange(values.filter((x) => x !== v))}
            aria-label={`Remove ${v}`}
            className="ml-1 text-muted hover:text-red-600"
          >
            ×
          </button>
        </span>
      ))}
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            addFromText();
          } else if (e.key === "Backspace" && !text && values.length > 0) {
            onChange(values.slice(0, -1));
          }
        }}
        onBlur={addFromText}
        placeholder={values.length === 0 ? placeholder : "Add another..."}
        className="min-w-[140px] flex-1 bg-transparent px-1 py-1 text-meta outline-none"
      />
    </div>
  );
}
