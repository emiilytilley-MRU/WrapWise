"use client";

import { useState } from "react";
import { GiftIcon } from "@/components/GiftCard";

// Shows /public/logo.png if it exists, otherwise a WrapWise wordmark
export default function Logo({ light = false, size = "md" }: { light?: boolean; size?: "md" | "lg" }) {
  const [hasImage, setHasImage] = useState(true);
  const height = size === "lg" ? "h-28" : "h-20";

  if (hasImage) {
    return (
      <img
        src={light ? "/logo-light.png" : "/logo.png"}
        alt="WrapWise"
        className={`${height} w-auto`}
        onError={() => setHasImage(false)}
      />
    );
  }

  return (
    <span className={`flex items-center gap-2 font-display ${size === "lg" ? "text-title" : "text-heading"}`}>
      <span
        className={`flex items-center justify-center rounded-xl ${size === "lg" ? "h-12 w-12" : "h-9 w-9"} ${
          light ? "bg-white text-brand" : "bg-brand text-white"
        }`}
      >
        <GiftIcon className={size === "lg" ? "h-7 w-7" : "h-5 w-5"} />
      </span>
      <span className={light ? "text-white" : "text-brand"}>
        Wrap<span className={light ? "text-cream" : "text-accent"}>Wise</span>
      </span>
    </span>
  );
}
