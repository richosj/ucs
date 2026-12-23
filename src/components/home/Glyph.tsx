import { memo, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";

export const letters = ["U", "C", "S"] as const;
export type Letter = (typeof letters)[number];
export type Point = [number, number];
export type Mode = "fill" | "outline" | "skeleton";
export type GlyphState = { points: Point[]; mode: Mode };

// 320×340 좌표계의 시작점에 이어 2차 베지어의 제어점과 끝점이 반복된다.
export const originals: Record<Letter, GlyphState> = {
  U: { mode: "fill", points: [[72,36],[72,120],[72,200],[72,302],[160,302],[248,302],[248,200],[248,120],[248,36]] },
  C: { mode: "fill", points: [[264,96],[234,34],[160,34],[54,34],[54,170],[54,306],[160,306],[234,306],[264,244]] },
  S: { mode: "fill", points: [[256,86],[232,34],[162,34],[78,34],[78,102],[78,164],[162,174],[248,186],[248,248],[248,306],[160,306],[82,306],[56,258]] },
};

const modes: { id: Mode; label: string; weight: string; icon: ReactNode }[] = [
  { id: "fill", label: "채움", weight: "060", icon: <circle cx="8" cy="8" r="6" fill="#141414" /> },
  { id: "outline", label: "외곽선", weight: "068", icon: <circle cx="8" cy="8" r="5.5" fill="none" stroke="#141414" strokeWidth="2" /> },
  {
    id: "skeleton", label: "뼈대", weight: "005",
    icon: (
      <>
        <path d="M2 14 L14 2" stroke="#141414" strokeWidth="2" />
        <circle cx="2.5" cy="13.5" r="2" fill="#fff" stroke="#141414" strokeWidth="1.4" />
        <circle cx="13.5" cy="2.5" r="2" fill="#fff" stroke="#141414" strokeWidth="1.4" />
      </>
    ),
  },
];

type GlyphProps = {
  letter: Letter;
  glyph: GlyphState;
  inspect: (letter: Letter) => void;
  onMode: (letter: Letter, mode: Mode) => void;
  onReset: (letter: Letter) => void;
};

export const Glyph = memo(function Glyph({ letter, glyph, inspect, onMode, onReset }: GlyphProps) {
  const { points, mode } = glyph;
  const pathRef = useRef<SVGPathElement>(null);
  const lengthRef = useRef<HTMLSpanElement>(null);
  const d = "M" + points[0] + " Q" + points.slice(1).join(" ");

  useLayoutEffect(() => {
    const length = Math.round(pathRef.current!.getTotalLength());
    lengthRef.current!.textContent = String(length).padStart(4, "0");
  }, [d]);

  return (
    <div
      className={`frame f-${letter.toLowerCase()}`}
      data-frame=""
      onMouseEnter={() => inspect(letter)}
      onFocus={() => inspect(letter)}
      onDoubleClick={() => onReset(letter)}
    >
      <svg className="glyph" viewBox="0 0 320 340" data-letter={letter} data-mode={mode}
        data-edited={points !== originals[letter].points || undefined} aria-label={letter}>
        <path className="ol" pathLength="1" d={d} />
        <path className="fl" pathLength="1" d={d} ref={pathRef} />
        <g className="hls">
          {points.map((pt, i) => i % 2 === 1 && (
            <path key={i} className="hl" d={`M${points[i - 1]} L${pt} L${points[i + 1]}`} />
          ))}
        </g>
        <g className="pts">
          {points.map(([cx, cy], i) => (
            <circle key={i} className={i % 2 ? "ctl" : "anc"} data-idx={i}
              style={{ "--k": i } as CSSProperties} cx={cx} cy={cy} />
          ))}
        </g>
      </svg>
      <span className="chrome" aria-hidden="true">×<span>»</span></span>
      <div className="palette" role="group" aria-label={`${letter} 글자 모드`}>
        <span className="bar"><span>×</span><span>»</span></span>
        {modes.map(({ id, label, icon }) => (
          <button key={id} data-mode={id} className={mode === id ? "on" : ""}
            aria-pressed={mode === id} aria-label={label} onClick={() => onMode(letter, id)}>
            <svg viewBox="0 0 16 16" aria-hidden="true">{icon}</svg>
          </button>
        ))}
      </div>
      <div className={letter === "C" ? "props top" : "props"}>
        WEIGHT: {modes.find((entry) => entry.id === mode)?.weight}<br />
        ANCHORS: {String((points.length + 1) / 2).padStart(2, "0")}<br />
        LENGTH: <span ref={lengthRef} />
      </div>
      <span className="xy" />
    </div>
  );
});

const details = {
  U: {
    word: "UI/UX", desc: "사용자의 경험을 설계합니다", name: "ALL4LAND BLUE", color: "var(--blue)",
    icon: <><circle cx="40" cy="30" r="18" /><path d="M8 94 Q8 56 40 56 Q72 56 72 94 Z" /></>,
  },
  C: {
    word: "Creative", desc: "보기 좋고 쓰기 쉽게 만듭니다", name: "ALL4LAND GREEN", color: "var(--green)",
    icon: <path d="M40 6 L50 40 L76 50 L50 60 L40 94 L30 60 L4 50 L30 40 Z" />,
  },
  S: {
    word: "Service", desc: "쓰이는 서비스로 완성합니다", name: "ORANGE", color: "var(--orange)",
    icon: (
      <>
        <rect x="4" y="14" width="72" height="72" rx="10" />
        <g fill="#fff">
          <circle cx="16" cy="26" r="4" /><circle cx="28" cy="26" r="4" />
          <rect x="14" y="40" width="52" height="8" rx="3" />
          <rect x="14" y="54" width="34" height="8" rx="3" />
          <rect x="14" y="68" width="44" height="8" rx="3" />
        </g>
      </>
    ),
  },
};

export const Inspector = memo(function Inspector({ letter }: { letter: Letter }) {
  const { word, desc, name, color, icon } = details[letter];
  return (
    <section className="inspector" aria-live="polite">
      <div className="main">
        <div className="top">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="none" stroke="#141414" strokeWidth="2" />
            <circle className="sw" id="insSw" cx="12" cy="12" r="5" style={{ fill: color }} stroke="#141414" strokeWidth="2" />
            <path d="M12 0 V5 M12 19 V24 M0 12 H5 M19 12 H24" stroke="#141414" strokeWidth="2" />
          </svg>
          <svg viewBox="0 0 44 24" aria-hidden="true">
            <path d="M2 8 L42 2 V22 L2 16 Z" fill="none" stroke="#141414" strokeWidth="2" strokeDasharray="4 3" />
          </svg>
          <b id="insChar">{letter}</b>
        </div>
        <div className="word" id="insWord">{word}</div>
        <div className="desc" id="insDesc">{desc}</div>
        <div className="meta" id="insMeta">{name} · U+{letter.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}</div>
      </div>
      <div className="side">
        <small>UCS</small>
        <svg viewBox="0 0 80 100" aria-hidden="true" id="insIcon">{icon}</svg>
      </div>
    </section>
  );
});
