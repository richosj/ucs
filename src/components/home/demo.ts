import { originals, type Letter } from "./Glyph";
import type { Editor } from "./stage";

type DemoStage = {
  stage: HTMLElement;
  ghost: HTMLElement;
  frames: HTMLElement[];
  editor: Editor;
  showCoord: (x: number, y: number) => void;
  select: (frame: HTMLElement | null) => void;
  updateXY: (frame: HTMLElement) => void;
};

function pick<T>(items: ArrayLike<T>) {
  return items[Math.floor(Math.random() * items.length)];
}

// 동작을 한 번에 하나씩 재생한다. 사용자가 개입하면 대기 중인 동작을 취소하고
// 데모가 바꾸던 점, 팔레트 또는 프레임을 입력 처리 전에 즉시 원위치로 돌린다.
export function startDemo({ stage, ghost, frames, editor, showCoord, select, updateXY }: DemoStage, delay: number) {
  const label = ghost.querySelector("span")!;
  let timer: number;
  let animation: number;
  let restore: (() => void) | undefined;
  let gx = innerWidth / 2, gy = innerHeight / 2;

  function place(x: number, y: number) {
    gx = x;
    gy = y;
    ghost.style.transform = `translate(${x}px, ${y}px)`;
    showCoord(x, y);
  }

  function wait(ms: number) {
    return new Promise<void>((resolve) => { timer = window.setTimeout(resolve, ms); });
  }

  function tween(duration: number, step: (progress: number) => void) {
    return new Promise<void>((resolve) => {
      const start = performance.now();
      function tick(now: number) {
        const progress = Math.max(0, Math.min(1, (now - start) / duration));
        step(progress);
        if (progress < 1) animation = requestAnimationFrame(tick);
        else resolve();
      }
      animation = requestAnimationFrame(tick);
    });
  }

  async function moveTo(target: Element, text: string, duration?: number) {
    label.textContent = text;
    const rect = target.getBoundingClientRect();
    const sx = gx, sy = gy;
    const offset = text === "Pen" ? -2 : 0;
    const dx = rect.left + rect.width / 2 + offset - sx;
    const dy = rect.top + rect.height / 2 + offset - sy;
    await tween(duration ?? Math.min(1100, 380 + Math.hypot(dx, dy) * 0.9), (t) => {
      const ease = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
      place(sx + dx * ease, sy + dy * ease);
    });
    ghost.classList.add("press");
    await wait(140);
    ghost.classList.remove("press");
  }

  async function pen() {
    const svg = pick(stage.querySelectorAll<SVGSVGElement>(".glyph"));
    const letter = svg.dataset.letter as Letter;
    const anchor = pick(svg.querySelectorAll<SVGCircleElement>(".anc"));
    const index = Number(anchor.dataset.idx);
    const [x, y] = originals[letter].points[index];
    await moveTo(anchor, "Pen");
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const dx = (Math.random() - 0.5) * 110, dy = (Math.random() - 0.5) * 90;
    const sx = gx, sy = gy;
    svg.parentElement!.classList.add("ghosting");
    restore = () => {
      editor.reset(letter);
      svg.parentElement?.classList.remove("ghosting");
    };
    await tween(1500, (progress) => {
      const s = Math.sin(progress * Math.PI);
      editor.setPoint(letter, index, [x + dx * s, y + dy * s]);
      place(sx + dx * s * matrix.a, sy + dy * s * matrix.d);
    });
  }

  async function mode() {
    const svg = pick(stage.querySelectorAll<SVGSVGElement>(".glyph"));
    const letter = svg.dataset.letter as Letter;
    const palette = svg.parentElement!.querySelector(".palette")!;
    const next = Math.random() < 0.5 ? "outline" : "skeleton";
    await moveTo(palette.querySelector(`[data-mode="${next}"]`)!, next === "outline" ? "Outline" : "Skeleton");
    editor.setMode(letter, next);
    restore = () => editor.setMode(letter, "fill");
    await wait(1600);
    await moveTo(palette.querySelector('[data-mode="fill"]')!, "Fill", 420);
  }

  async function type() {
    await moveTo(pick(stage.querySelectorAll(".abox")), "Type");
    editor.nextTitle();
    await wait(700);
  }

  async function nudge() {
    const frame = pick(frames);
    await moveTo(frame, "Move");
    const sx = gx, sy = gy;
    const ox = frame.offsetLeft, oy = frame.offsetTop;
    const dx = (Math.random() - 0.5) * 70, dy = (Math.random() - 0.5) * 50;
    select(frame);
    restore = () => {
      frame.style.left = frame.style.top = "";
      select(null);
    };
    await tween(1300, (progress) => {
      const s = Math.sin(progress * Math.PI);
      frame.style.left = ox + dx * s + "px";
      frame.style.top = oy + dy * s + "px";
      updateXY(frame);
      place(sx + dx * s, sy + dy * s);
    });
  }

  async function run() {
    await wait(delay);
    place(gx, gy);
    ghost.classList.add("on");
    const actions = [pen, type, mode, pen, nudge, type];
    let index = Math.floor(Math.random() * actions.length);
    while (ghost.classList.contains("on")) {
      await actions[index++ % actions.length]();
      restore?.();
      restore = undefined;
      await wait(500);
    }
  }
  void run();
  return () => {
    clearTimeout(timer);
    cancelAnimationFrame(animation);
    ghost.classList.remove("on", "press");
    restore?.();
  };
}
