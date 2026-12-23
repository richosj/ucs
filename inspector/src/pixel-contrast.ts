import type { Page } from 'playwright';
import { PNG } from 'pngjs';
import type { Finding } from './types.js';

type RGB = [number, number, number];
type Box = { left: number; top: number; right: number; bottom: number };
export type PixelTarget = {
  selector: string;
  label: string;
  text: string;
  fill: string;
  foreground: { rgb: RGB; alpha: number };
  threshold: number;
  boxes: Box[];
};
export type ContrastCoverage = {
  ruleId: string;
  targets: PixelTarget[];
  measured: number;
  failed: number;
  lowest: number | null;
  unmeasured: number;
  offscreen: number;
  limited: boolean;
};
export type PixelPlan = {
  viewport: { x: number; y: number; width: number; height: number };
  coverage: ContrastCoverage[];
};

type Sample = { ratio: number; background: RGB };
type PixelResult = { status: 'PASS' | 'FAIL'; sample: Sample };
const luminance = Array.from({ length: 256 }, (_, value) => {
  const linear = value / 255;
  return linear <= 0.04045 ? linear / 12.92 : ((linear + 0.055) / 1.055) ** 2.4;
});
const light = (color: RGB) => 0.2126 * luminance[Math.round(color[0])] +
  0.7152 * luminance[Math.round(color[1])] + 0.0722 * luminance[Math.round(color[2])];
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const rgb = (source: PNG, offset: number): RGB => [source.data[offset], source.data[offset + 1], source.data[offset + 2]];
const hex = (color: RGB) => '#' + color.map(value => Math.round(value).toString(16).padStart(2, '0')).join('').toUpperCase();

function evaluateTarget(target: PixelTarget, viewport: PixelPlan['viewport'], frames: PNG[]): PixelResult | undefined {
  const [original, background, black, white, end] = frames;
  const sx = background.width / viewport.width;
  const sy = background.height / viewport.height;
  const foreground = target.foreground.rgb;
  const opacity = target.foreground.alpha;
  const byBackground = new Map<number, number>();
  let lowest: Sample | undefined;
  let lowestFailure: Sample | undefined;
  let failurePixels = 0;
  for (const box of target.boxes) {
    const left = Math.max(0, Math.ceil((box.left - viewport.x) * sx));
    const right = Math.min(background.width, Math.floor((box.right - viewport.x) * sx));
    const top = Math.max(0, Math.ceil((box.top - viewport.y) * sy));
    const bottom = Math.min(background.height, Math.floor((box.bottom - viewport.y) * sy));
    let glyphPixels = 0;
    for (let y=top; y<bottom; y++) {
      for (let x=left; x<right; x++) {
        const index = (y * background.width + x) * 4;
        const bg = rgb(background, index);
        const maskCoverage = [0, 1, 2].map(c => (white.data[index+c] - black.data[index+c]) / 255);
        if (bg.some((value, c) => Math.abs(value - end.data[index+c]) > 2)) return;
        const key = (bg[0] << 16) | (bg[1] << 8) | bg[2];
        let measured = byBackground.get(key);
        if (measured === undefined) {
          const ink = bg.map((value, c) => value + (foreground[c] - value) * opacity) as RGB;
          measured = ratio(light(ink), light(bg));
          byBackground.set(key, measured);
        }
        if (!lowest || measured < lowest.ratio) lowest = {ratio:measured,background:bg};
        if (Math.min(...maskCoverage) < -0.02) return;
        // Antialiasing can vary with glyph color. Only use nearly solid glyph interiors to confirm a failure.
        if (Math.min(...maskCoverage) < 0.9) {
          if (Math.max(...maskCoverage) < 0.015 && bg.some((value,c) =>
            Math.abs(value - black.data[index+c]) > 6 || Math.abs(value - original.data[index+c]) > 6)) return;
          continue;
        }
        const valid = bg.every((value,c) => Math.abs(black.data[index+c] - value * (1 - maskCoverage[c])) <= 10 &&
          Math.abs(original.data[index+c] - (value + (foreground[c] - value) * opacity * maskCoverage[c])) <= 12);
        if (!valid) continue;
        glyphPixels++;
        // The buffer stores 8-bit pixels. Readings near the boundary need a visual check.
        if (measured < target.threshold - 0.08) {
          failurePixels++;
          if (!lowestFailure || measured < lowestFailure.ratio) lowestFailure = {ratio:measured,background:bg};
        }
      }
    }
    if (glyphPixels < 8) return;
  }
  if (lowestFailure && failurePixels >= 6) return {status:'FAIL',sample:lowestFailure};
  // A pass requires the entire text box to clear the threshold, including unsampled glyph edges.
  if (lowest && lowest.ratio >= target.threshold + 0.08) return {status:'PASS',sample:lowest};
}

export async function measurePixelContrast(page: Page, plan: PixelPlan) {
  const measurements = new Map<PixelTarget, PixelResult>();
  const unique = new Map<string, PixelTarget>();
  for (const coverage of plan.coverage) for (const target of coverage.targets) unique.set(target.selector,target);
  if (!unique.size) return measurements;

  const targets = Array.from(unique.values());
  // Overlap can cause the mask for one label to be mistaken for a second label's text.
  const isolated = targets.filter(target => !targets.some(other => other !== target && target.boxes.some(a =>
    other.boxes.some(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))));
  if (!isolated.length) return measurements;
  const stable = () => page.evaluate(({viewport, targets}) => {
    const screen = visualViewport;
    const same = (a: number, b: number) => Math.abs(a-b) < 0.5;
    if (!same(screen?.offsetLeft ?? 0, viewport.x) || !same(screen?.offsetTop ?? 0, viewport.y) ||
        !same(screen?.width ?? innerWidth, viewport.width) || !same(screen?.height ?? innerHeight, viewport.height)) return false;
    return targets.every(target => {
      const el = document.querySelector(target.selector);
      const node = el?.firstChild;
      if (!el || !node || node.nodeType !== Node.TEXT_NODE || node.textContent !== target.text ||
          getComputedStyle(el).getPropertyValue('-webkit-text-fill-color') !== target.fill) return false;
      const range = document.createRange();
      range.selectNodeContents(node);
      const boxes = Array.from(range.getClientRects()).filter(box => box.width > 0 && box.height > 0);
      return boxes.length === target.boxes.length && boxes.every((box, i) =>
        same(box.left,target.boxes[i].left) && same(box.right,target.boxes[i].right) &&
        same(box.top,target.boxes[i].top) && same(box.bottom,target.boxes[i].bottom));
    });
  }, {viewport:plan.viewport,targets:isolated});
  if (!(await stable())) return measurements;
  const selector = isolated.map(target => target.selector).join(',');
  const capture = async (fill?: string) => PNG.sync.read(await page.screenshot({
    type:'png', scale:'device', timeout:3500,
    ...(fill ? {style:`${selector} { -webkit-text-fill-color: ${fill} !important; }`} : {})
  }));
  const frames = [await capture(), await capture('transparent'), await capture('#000'), await capture('#fff'), await capture('transparent')];
  if (!(await stable()) || frames.some(frame => frame.width !== frames[0].width || frame.height !== frames[0].height)) {
    return measurements;
  }
  for (const coverage of plan.coverage) for (const target of coverage.targets) {
    if (!isolated.some(item => item.selector === target.selector)) continue;
    const result = evaluateTarget(target, plan.viewport, frames);
    if (result) measurements.set(target,result);
  }
  return measurements;
}

export function applyPixelContrast(finding: Finding, coverage: ContrastCoverage, readings: Map<PixelTarget, PixelResult>): Finding {
  if (!coverage.targets.length) return finding;
  let passed = 0;
  let failed = 0;
  const evidence: string[] = [];
  let lowest = Infinity;
  for (const target of coverage.targets) {
    const result = readings.get(target);
    if (!result) continue;
    lowest = Math.min(lowest,result.sample.ratio);
    if (result.status === 'PASS') passed++;
    else {
      failed++;
      const opacity = target.foreground.alpha;
      const ink = result.sample.background.map((value,c) => value + (target.foreground.rgb[c] - value) * opacity) as RGB;
      evidence.push(`${target.label} ${result.sample.ratio.toFixed(2)}:1 / 기준 ${target.threshold}:1 · 글자 ${hex(ink)}, 배경 ${hex(result.sample.background)}`);
    }
  }
  const remaining = coverage.unmeasured - passed - failed;
  const status = failed || finding.status === 'FAIL' ? 'FAIL'
    : !remaining && !coverage.limited && !coverage.offscreen && passed ? 'PASS' : finding.status;
  const pixelResult = `스크린샷 ${passed+failed}곳(충족 ${passed}, 미달 ${failed})` +
    (Number.isFinite(lowest) ? ` · 최저 ${lowest.toFixed(2)}:1` : '');
  const details = [
    coverage.measured ? `단색 측정 ${coverage.measured}곳(미달 ${coverage.failed}, 최저 ${coverage.lowest?.toFixed(2)}:1)` : '',
    remaining ? `미측정 ${remaining}곳` : '',
    coverage.offscreen ? `화면 밖 포함 ${coverage.offscreen}곳` : '',
    coverage.limited ? '측정 한도 초과' : ''
  ].filter(Boolean).join(' · ');
  const proof = evidence[0] ?? (finding.status === 'FAIL' ? finding.evidence?.[0] : undefined);
  return {
    ...finding,status,
    summary:`${proof ? proof + ' 미달. ' : ''}${pixelResult}${details ? ' · '+details : ''}.`,
    evidence:[...evidence,...(finding.evidence ?? [])].slice(0,5)
  };
}
