import type { CSSProperties } from "react";

const colors: Record<string, string> = {
  "WEB SERVICE": "#8E6CF2",
  "RESPONSIVE WEB": "#5DC48C",
  "WEB SITE": "#F6E08C",
  SYSTEM: "#F3B5D5",
  APP: "#EE6A33",
};

export function typeStyle(type: string) {
  return { "--c": colors[type] ?? "#fff" } as CSSProperties;
}

export function projectCode(total: number, index: number) {
  return `P-${String(total - index).padStart(3, "0")}`;
}

export function TargetIcon({ type }: { type: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" stroke="#141414" strokeWidth="2">
      <circle cx="12" cy="12" r="10" fill="none" />
      <circle className="sw" cx="12" cy="12" r="5" fill={colors[type] ?? "#fff"} />
      <path d="M12 0 V5 M12 19 V24 M0 12 H5 M19 12 H24" />
    </svg>
  );
}
