"use client";

import { useEffect, useState, type CSSProperties } from "react";

export function Letters({ text, entering = false }: { text: string; entering?: boolean }) {
  const [hidden, setHidden] = useState(entering);
  useEffect(() => {
    if (!entering) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setHidden(false));
    });
    return () => cancelAnimationFrame(frame);
  }, [entering]);
  const initial = entering && hidden ? { opacity: 0, translate: "0 40px" } : undefined;
  return Array.from(text, (letter, i) => (
    <span key={i} aria-hidden="true" style={{ "--i": i, ...initial } as CSSProperties}>
      {letter === " " ? "\u00a0" : letter}
    </span>
  ));
}
