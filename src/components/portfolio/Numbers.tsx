"use client";

import { useEffect, useRef, useState } from "react";
import type { statistics } from "./statistics";

export function Numbers({ stats }: { stats: ReturnType<typeof statistics> }) {
  const container = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const numbers = [
    { value: stats.count, suffix: stats.count ? "+" : "", title: "projects delivered", text: "수행 프로젝트", color: "c-blue" },
    { value: stats.years, suffix: "", title: "years of UI/UX", text: stats.range, color: "c-green" },
    { value: stats.clients, suffix: "", title: "client organizations", text: "함께한 기관", color: "c-orange" },
    { value: stats.returningPercent, suffix: "%", title: "from returning clients", text: "다시 찾은 기관의 프로젝트 비율", color: "c-pink" },
  ];

  useEffect(() => {
    let frame: number;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setProgress(1);
        return;
      }
      const start = performance.now();
      function tick(now: number) {
        const ratio = Math.min(1, Math.max(0, (now - start) / 1300));
        setProgress(1 - (1 - ratio) ** 3);
        if (ratio < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    if (container.current) observer.observe(container.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="stats" id="stats" ref={container}>
      {numbers.map(({ value, suffix, title, text, color }) => (
        <div className={`card stat reveal ${color}`} key={title}>
          <div className="num">
            <b data-to={value}>{Math.round(value * progress)}</b><small>{suffix}</small>
          </div>
          <p>{title}<em>{text}</em></p>
        </div>
      ))}
    </div>
  );
}
