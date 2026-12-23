"use client";

import Link from "next/link";
import { memo, useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Glyph, Inspector, letters, originals, type Letter, type Mode, type Point } from "./Glyph";
import { attachStage, type Tool } from "./stage";

type HomeProps = {
  count: number;
  clients: number;
  firstYear: string;
  latestYear: string;
  children: ReactNode;
};

export default function HomeStage({ count, clients, firstYear, latestYear, children }: HomeProps) {
  const stage = useRef<HTMLElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>("move");
  const [glyphs, setGlyphs] = useState(originals);
  const [inspected, inspect] = useState<Letter>("U");
  const [showInspector, setShowInspector] = useState(false);
  const [headline, setHeadline] = useState(0);
  const inspectLetter = useCallback((letter: Letter) => {
    inspect(letter);
    setShowInspector(true);
  }, []);
  const titles = ["UI/UX Creative Service", "Archive & Lab", "Make it Clear", "Since 2017", `${count} Projects`];
  const nextTitle = useCallback(() => setHeadline((index) => index + 1), []);

  const setMode = useCallback((letter: Letter, mode: Mode) => {
    inspectLetter(letter);
    setGlyphs((all) => ({ ...all, [letter]: { ...all[letter], mode } }));
  }, [inspectLetter]);

  const setPoint = useCallback((letter: Letter, index: number, point: Point) => {
    setGlyphs((all) => {
      const points = [...all[letter].points];
      points[index] = point;
      return { ...all, [letter]: { ...all[letter], points } };
    });
  }, []);

  const reset = useCallback((letter?: Letter) => {
    if (!letter) return setGlyphs(originals);
    setGlyphs((all) => ({ ...all, [letter]: { ...all[letter], points: originals[letter].points } }));
  }, []);

  useLayoutEffect(() => {
    document.body.classList.add(`tool-${tool}`);
    return () => document.body.classList.remove(`tool-${tool}`);
  }, [tool]);

  useLayoutEffect(() => attachStage(stage.current!, ghost.current!, {
    setTool, setPoint, setMode, nextTitle, reset,
  }), [setPoint, setMode, nextTitle, reset]);

  return (
    <>
      <main ref={stage} className="stage" id="stage" style={{ minHeight: "100dvh" }}
        data-active-tool={tool} aria-label="UCS Creative Archive & Lab">
        <div key={headline} className={headline ? "headline swap" : "headline"} id="headline" aria-hidden="true">
          {titles[headline % titles.length]}
        </div>
        {[1, 2, 3, 4].map((i) => <div key={i} className={`dotfield dot-${i}`} />)}
        <img className="dot-logo dot-logo-1" src="/ucs/dot-logo-1.svg" alt="" width={269} height={206} />
        <img className="dot-logo dot-logo-2" src="/ucs/dot-logo-2.svg" alt="" width={325} height={248} />
        {letters.map((letter) => (
          <Glyph key={letter} letter={letter} glyph={glyphs[letter]} inspect={inspectLetter} onMode={setMode} onReset={reset} />
        ))}
        <Artboards />

        <div className="anatomy" aria-hidden="true">
          <i className="diamond back" />
          <i className="diamond front" />
          <span className="planning">planning</span>
          <span className="design">design</span>
          <span className="publishing">publishing</span>
        </div>
        <p className="coord">
          X {firstYear}<br />Y {latestYear}<br /><br />
          W {count}<br />H {clients}
        </p>
        {showInspector && <Inspector letter={inspected} />}
        {[1, 2, 3].map((i) => (
          <button key={i} className={`abox abox-${i}`} aria-label="배경 문구 바꾸기" onClick={nextTitle}>
            <span className="bar"><span>×</span><span>»</span></span><b>A</b>
          </button>
        ))}
        <p className="coordtag" id="ctL">Y 0<br />X 0</p>
        <p className="coordtag" id="ctR">Y 0<br />X 0</p>
        {children}
        <Decorations />

        <div className="toolbar" role="toolbar" aria-label="도구">
          <div className="bar">×</div>
          {tools.map(({ id, label, icon, tip }) => (
            <div className="tool" key={id}>
              <button data-tool={id} className={tool === id ? "on" : ""} onClick={() => setTool(id)}
                aria-pressed={tool === id} aria-label={label}>
                <svg viewBox="0 0 26 26" aria-hidden="true">{icon}</svg>
              </button>
              <span className="tip">{tip}</span>
            </div>
          ))}
        </div>
        <div id="marquee" />
      </main>
      <div ref={ghost} id="ghost" aria-hidden="true">
        <svg viewBox="0 0 28 28">
          <path d="M2 2 L24 10 L14 14 L10 25 Z" fill="#fff" stroke="#141414" strokeWidth="2.6" strokeLinejoin="round" />
        </svg>
        <span>Pen</span>
      </div>
    </>
  );
}

const tools = [
  {
    id: "move", label: "이동 도구 (V)", tip: "이동 (V) — 프레임을 끌어보세요",
    icon: <path d="M13 2 V24 M2 13 H24 M13 2 L9 6 M13 2 L17 6 M13 24 L9 20 M13 24 L17 20 M2 13 L6 9 M2 13 L6 17 M24 13 L20 9 M24 13 L20 17" />,
  },
  {
    id: "marquee", label: "선택 영역 도구 (M)", tip: "선택 영역 (M) — 빈 곳을 드래그",
    icon: <rect x="3" y="3" width="20" height="20" strokeDasharray="4 3" />,
  },
  {
    id: "pen", label: "펜 도구 (P)", tip: "펜 (P) — 글자의 점을 끌어보세요 · 더블클릭 초기화",
    icon: <><path d="M13 2 L22 15 L17 21 H9 L4 15 Z M13 2 V12" /><circle cx="13" cy="13" r="1.6" /><path d="M9 24 H17" /></>,
  },
] as const;

const Artboards = memo(function Artboards() {
  return (
    <>
      <div className="frame dots f-krds" data-frame="">
        <Link className="shape-btn rect" href="/krds" draggable={false}>
          <i className="h" /><i className="h" /><i className="h" /><i className="h" />KRDS Guide →
        </Link>
        <span className="xy" />
      </div>
      <div className="frame f-project" data-frame="">
        <Link className="shape-btn" href="/projects" draggable={false}>
          <i className="h" /><i className="h" /><i className="h" /><i className="h" />View Project →
        </Link>
        <span className="xy" />
      </div>
      <div className="frame grid f-yellow" data-frame="">
        <div className="shape" />
        <span className="xy" />
      </div>
      <div className="frame dots f-pill" data-frame="">
        <svg className="art" viewBox="0 0 200 130" aria-hidden="true">
          <rect className="pill" x="36" y="34" width="128" height="62" rx="31" stroke="#141414" strokeWidth="3.5" />
          <g fill="#fff" stroke="#141414" strokeWidth="2.4">
            <circle cx="36" cy="34" r="5" /><circle cx="164" cy="34" r="5" />
            <circle cx="36" cy="96" r="5" /><circle cx="164" cy="96" r="5" />
          </g>
          <path d="M36 20 H164 M36 15 V25 M164 15 V25" stroke="#141414" strokeWidth="1.6" />
          <text x="100" y="14" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="Inter">128 × 62</text>
          <text x="196" y="124" textAnchor="end" fontSize="10" fontWeight="700" fontFamily="Inter">R 31</text>
        </svg>
        <span className="xy" />
      </div>
      <div className="frame grid f-measure" data-frame="">
        <svg className="art" viewBox="0 0 160 190" aria-hidden="true">
          <circle className="disc" cx="84" cy="98" r="56" stroke="#141414" strokeWidth="3.5" />
          <circle className="spin" cx="84" cy="98" r="30" fill="none" stroke="#141414" strokeWidth="2" strokeDasharray="6 5" />
          <path d="M84 36 V160 M22 98 H146" stroke="#141414" strokeWidth="1.6" />
          <circle cx="84" cy="98" r="5" fill="#141414" />
          <path d="M44 58 L18 32" stroke="#141414" strokeWidth="1.6" />
          <text x="16" y="26" fontSize="12" fontWeight="700" fontFamily="Inter">67em</text>
          <text x="152" y="182" textAnchor="end" fontSize="11" fontWeight="700" fontFamily="Inter">247em</text>
        </svg>
        <span className="xy" />
      </div>
    </>
  );
});

const Decorations = memo(function Decorations() {
  return (
    <>
      {["l", "r"].map((side) => (
        <div key={side} className={`edge-arrow ${side}`} aria-hidden="true">
          <svg viewBox="0 0 46 30">
            <path d="M0 15 H30 M22 3 L42 15 L22 27 Z" fill="#141414" stroke="#141414" strokeWidth="7" strokeLinejoin="round" />
          </svg>
        </div>
      ))}
      <div className="deco deco-1" aria-hidden="true">
        <svg viewBox="0 0 40 40"><path d="M2 2 L36 14 L20 20 L14 36 Z" fill="#141414" /></svg>
      </div>
      {[2, 3].map((i) => (
        <div key={i} className={`deco deco-${i}`} aria-hidden="true">
          <svg viewBox="0 0 44 54">
            <path d="M22 2 L40 28 L30 40 H14 L4 28 Z" fill="#141414" />
            <circle cx="22" cy="24" r="4" fill="#fff" />
            <path d="M22 2 V20" stroke="#fff" strokeWidth="2" />
            <rect x="12" y="42" width="20" height="8" fill="#141414" rx="1" />
          </svg>
        </div>
      ))}
    </>
  );
});
