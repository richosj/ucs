"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Letters } from "./Letters";

type Slide = {
  index: number;
  previous?: { text: string; size: string };
};

// Keep the full title on one line, clear of the project inspector.
function fitHeadline(heading: HTMLHeadingElement) {
  heading.style.fontSize = "";
  const spans = heading.querySelectorAll(":scope > span:not(.out)");
  if (!spans.length) return;
  const inspector = heading.parentElement?.querySelector(".pinspect");
  const right = inspector?.clientWidth ? inspector.getBoundingClientRect().left : window.innerWidth;
  const available = right - heading.getBoundingClientRect().left - 24;
  const width = spans[spans.length - 1].getBoundingClientRect().right - spans[0].getBoundingClientRect().left;
  if (width > available) {
    heading.style.fontSize = `${parseFloat(getComputedStyle(heading).fontSize) * available / width}px`;
  }
}

export function ProjectHeadline({ titles }: { titles: string[] }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [slide, setSlide] = useState<Slide>({ index: 0 });
  const title = titles[slide.index] ?? titles[0];

  useEffect(() => {
    if (titles.length < 2) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let clearPrevious: number;
    const timer = window.setInterval(() => {
      if (!heading.current || motion.matches || document.hidden || document.body.classList.contains("doc-open")) return;
      const size = getComputedStyle(heading.current).fontSize;
      setSlide(({ index }) => ({
        index: (index + 1) % titles.length,
        previous: { text: titles[index] ?? titles[0], size },
      }));
      clearPrevious = window.setTimeout(() => setSlide(({ index }) => ({ index })), 1000);
    }, 3500);
    return () => {
      clearInterval(timer);
      clearTimeout(clearPrevious);
    };
  }, [titles]);

  useLayoutEffect(() => {
    const resize = () => {
      if (heading.current) fitHeadline(heading.current);
    };
    resize();
    document.fonts.ready.then(resize);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [title]);

  return (
    <h1 className="headline" id="headline" ref={heading} aria-label="Project" style={{ whiteSpace: "nowrap" }}>
      <Letters key={title} text={title} entering={Boolean(slide.previous)} />
      {slide.previous && (
        <span className="out" aria-hidden="true" style={{ fontSize: slide.previous.size }}>
          <Letters text={slide.previous.text} />
        </span>
      )}
    </h1>
  );
}
