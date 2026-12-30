"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Reveal({
  children,
  id,
  className,
  count,
  revision,
}: {
  children: ReactNode;
  id?: string;
  className?: string;
  count?: number;
  revision?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) {
          target.classList.add("in");
          observer.unobserve(target);
        }
      }
    }, { threshold: 0.12 });
    container.current?.querySelectorAll<HTMLElement>(".reveal:not(.in)").forEach((item, i) => {
      item.style.transitionDelay = `${(i % 8) * 50}ms`;
      observer.observe(item);
    });
    return () => observer.disconnect();
  }, [count, revision]);

  return <div ref={container} id={id} className={className}>{children}</div>;
}
