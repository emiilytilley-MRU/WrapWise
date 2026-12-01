"use client";

import Link from "next/link";

// One friendly message for an empty page or section: a small icon, one line, one clear button.
// "compact" is a slimmer version for narrow side boxes.

type IconName = "people" | "gift" | "heart" | "search" | "calendar" | "link" | "history";

function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true,
  };
  switch (name) {
    case "people":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M16.5 14.6c2.3.2 4 1.7 4.5 4.4" />
        </svg>
      );
    case "gift":
      return (
        <svg {...common}>
          <rect x="3" y="8" width="18" height="4" rx="1" />
          <path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13" />
          <path d="M12 8c-1.5-3-5-3.5-5-1.25C7 8 9 8 12 8Zm0 0c1.5-3 5-3.5 5-1.25C17 8 15 8 12 8Z" />
        </svg>
      );
    case "heart":
      return (
        <svg {...common}>
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m20 20-4.2-4.2" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...common}>
          <rect x="3.5" y="5" width="17" height="15" rx="2" />
          <path d="M3.5 9.5h17M8 3v4M16 3v4" />
        </svg>
      );
    case "link":
      return (
        <svg {...common}>
          <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
          <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </svg>
      );
    case "history":
      return (
        <svg {...common}>
          <path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5" />
          <path d="M4 4v4.5h4.5M12 8v4l3 2" />
        </svg>
      );
  }
}

type Action = { label: string; href?: string; onClick?: () => void; disabled?: boolean };

export default function EmptyState({
  icon,
  text,
  action,
  compact = false,
}: {
  icon: IconName;
  text: React.ReactNode;
  action?: Action;
  compact?: boolean;
}) {
  const button = action ? (
    action.href ? (
      <Link
        href={action.href}
        className={
          compact
            ? "shrink-0 font-medium text-brand hover:underline"
            : "inline-block rounded-full bg-brand px-5 py-2 font-medium text-white hover:bg-brand-dark"
        }
      >
        {action.label}
      </Link>
    ) : (
      <button
        onClick={action.onClick}
        disabled={action.disabled}
        className={
          compact
            ? "shrink-0 font-medium text-brand hover:underline disabled:opacity-50"
            : "rounded-full bg-brand px-5 py-2 font-medium text-white hover:bg-brand-dark disabled:opacity-50"
        }
      >
        {action.label}
      </button>
    )
  ) : null;

  if (compact) {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-paper px-3 py-3 text-meta">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-accent">
          <Icon name={icon} className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-muted">{text}</p>
          {button && <div className="mt-1">{button}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-6 py-8 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-cream text-accent">
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <p className="mt-3 max-w-md text-body text-ink">{text}</p>
      {button && <div className="mt-4 text-meta">{button}</div>}
    </div>
  );
}
