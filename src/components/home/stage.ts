import type { Letter, Mode, Point } from "./Glyph";
import { startDemo } from "./demo";

export type Tool = "move" | "marquee" | "pen";
export type Editor = {
  setTool: (tool: Tool) => void;
  setPoint: (letter: Letter, index: number, point: Point) => void;
  setMode: (letter: Letter, mode: Mode) => void;
  nextTitle: () => void;
  reset: (letter?: Letter) => void;
};

type Drag = { pointer: number } & (
  | { kind: "point"; svg: SVGSVGElement; index: number }
  | { kind: "move"; frame: HTMLElement; sx: number; sy: number; ox: number; oy: number }
  | { kind: "marquee"; sx: number; sy: number }
);

function updateXY(frame: HTMLElement) {
  frame.querySelector(".xy")!.textContent =
    `X ${frame.offsetLeft}  Y ${frame.offsetTop}  ·  W ${frame.offsetWidth}  H ${frame.offsetHeight}`;
}

export function attachStage(stage: HTMLElement, ghost: HTMLElement, editor: Editor) {
  const controller = new AbortController();
  const { signal } = controller;
  const frames = Array.from(stage.querySelectorAll<HTMLElement>("[data-frame]"));
  const coords = stage.querySelectorAll<HTMLElement>(".coordtag");
  const marquee = stage.querySelector<HTMLElement>("#marquee")!;
  const info = stage.querySelector<HTMLElement>(".info")!;
  const sizeObserver = new ResizeObserver(() => {
    stage.style.setProperty("--info-end", `${info.offsetTop + info.offsetHeight + 8}px`);
  });
  sizeObserver.observe(info);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const body = document.body.classList;
  body.add("ucs-home");

  function showCoord(x: number, y: number) {
    for (const coord of coords) {
      coord.firstChild!.textContent = "Y" + Math.round(innerHeight / 2 - y);
      coord.lastChild!.textContent = "X" + Math.round(x - innerWidth / 2);
    }
  }

  function select(frame: HTMLElement | null) {
    for (const item of frames) item.classList.toggle("sel", item === frame);
    if (frame) updateXY(frame);
  }

  let drag: Drag | null = null;
  let moved = false;
  let topZ = 20;

  stage.addEventListener("pointerdown", (event) => {
    const target = event.target;
    if (!(target instanceof Element) || event.button !== 0 || drag) return;
    moved = false;
    if (target.closest(".toolbar,.palette,.abox,.inspector")) return;
    if (event.pointerType === "touch" && innerWidth <= 860) return;
    const tool = stage.dataset.activeTool;
    const frame = target.closest<HTMLElement>("[data-frame]");
    const point = target.closest<SVGCircleElement>(".pts circle");
    const link = target.closest("a");
    const { clientX: sx, clientY: sy, pointerId: pointer } = event;

    if (tool === "pen" && point?.ownerSVGElement) {
      drag = { kind: "point", pointer, svg: point.ownerSVGElement, index: Number(point.dataset.idx) };
    } else if (tool === "move" && frame) {
      select(frame);
      frame.style.zIndex = String(++topZ);
      frame.classList.add("dragging");
      drag = { kind: "move", pointer, sx, sy, frame, ox: frame.offsetLeft, oy: frame.offsetTop };
    } else if (tool === "marquee" && !link) {
      drag = { kind: "marquee", pointer, sx, sy };
      Object.assign(marquee.style, { display: "block", left: sx + "px", top: sy + "px", width: 0, height: 0 });
    } else {
      select(frame);
      return;
    }
    // 링크를 클릭하면 원래 목적지로 이동하도록 캡처 대상을 유지한다.
    (link ?? frame ?? stage).setPointerCapture(pointer);
    event.preventDefault();
  }, { signal });

  stage.addEventListener("pointermove", ({ pointerId, clientX, clientY }) => {
    if (!drag || pointerId !== drag.pointer) return;
    if (drag.kind === "point") {
      const matrix = drag.svg.getScreenCTM();
      if (!matrix) return;
      const p = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
      editor.setPoint(drag.svg.dataset.letter as Letter, drag.index, [Math.round(p.x), Math.round(p.y)]);
      return;
    }
    const dx = clientX - drag.sx;
    const dy = clientY - drag.sy;
    if (drag.kind === "move") {
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      drag.frame.style.left = drag.ox + dx + "px";
      drag.frame.style.top = drag.oy + dy + "px";
      updateXY(drag.frame);
      return;
    }
    const x = Math.min(clientX, drag.sx), y = Math.min(clientY, drag.sy);
    const w = Math.abs(dx), h = Math.abs(dy);
    Object.assign(marquee.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
    for (const frame of frames) {
      const b = frame.getBoundingClientRect();
      const intersects = b.right >= x && b.left <= x + w && b.bottom >= y && b.top <= y + h;
      frame.classList.toggle("sel", intersects);
      if (intersects) updateXY(frame);
    }
  }, { signal });

  function endDrag() {
    if (drag?.kind === "move") drag.frame.classList.remove("dragging");
    marquee.style.display = "none";
    drag = null;
  }
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    stage.addEventListener(name, (event) => {
      if (event.pointerId === drag?.pointer) endDrag();
    }, { signal });
  }
  stage.addEventListener("click", (event) => {
    if (moved && event.detail && event.target instanceof Element && event.target.closest("a")) {
      event.preventDefault();
      moved = false;
    }
  }, { capture: true, signal });

  let homingTimer: number;
  function home() {
    endDrag();
    select(null);
    const edited = stage.querySelector('.glyph[data-edited], .glyph:not([data-mode="fill"])');
    if (!edited && topZ === 20) return false;
    for (const frame of frames) {
      if (frame.style.left || frame.style.top) frame.classList.add("homing");
      frame.style.left = frame.style.top = frame.style.zIndex = "";
    }
    clearTimeout(homingTimer);
    homingTimer = window.setTimeout(() => {
      for (const frame of frames) frame.classList.remove("homing");
    }, 850);
    topZ = 20;
    editor.reset();
    return true;
  }

  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key.toLowerCase()) {
      case "v": editor.setTool("move"); break;
      case "m": editor.setTool("marquee"); break;
      case "p": editor.setTool("pen"); break;
      case "escape": select(null); break;
      case "r": home(); break;
    }
  }, { signal });
  window.addEventListener("mousemove", (e) => showCoord(e.clientX, e.clientY), { signal });

  let stopDemo: (() => void) | undefined;
  let lastInput = performance.now();
  function interrupt() {
    lastInput = performance.now();
    stopDemo?.();
    stopDemo = undefined;
  }
  for (const event of ["mousemove", "pointerdown", "keydown", "wheel", "touchstart", "resize"]) {
    window.addEventListener(event, interrupt, { passive: true, capture: true, signal });
  }
  reduced.addEventListener("change", interrupt, { signal });
  document.addEventListener("visibilitychange", interrupt, { signal });
  const idleTimer = window.setInterval(() => {
    if (stopDemo || reduced.matches || innerWidth <= 860 || drag || document.hidden) return;
    if (body.contains("settled") && performance.now() - lastInput > 4500) {
      const delay = home() ? 900 : 0;
      stopDemo = startDemo({ stage, ghost, frames, editor, showCoord, select, updateXY }, delay);
    }
  }, 500);

  let frameId: number;
  let settledTimer: number;
  void document.fonts.ready.then(() => {
    if (signal.aborted) return;
    frameId = requestAnimationFrame(() => body.add("ready"));
    settledTimer = window.setTimeout(() => body.add("settled"), 2600);
  });

  return () => {
    controller.abort();
    sizeObserver.disconnect();
    clearInterval(idleTimer);
    clearTimeout(settledTimer);
    clearTimeout(homingTimer);
    cancelAnimationFrame(frameId);
    stopDemo?.();
    body.remove("ucs-home", "ready", "settled");
  };
}
