import type { ElementHandle, Page } from 'playwright';
import { PNG } from 'pngjs';
import { locateFindings } from './finding-locations.js';
import type { Finding } from './types.js';

const selector = 'button:not([role]),input:is([type=button],[type=submit],[type=reset],[type=image]):not([role]),[role=button]';
const ruleId = 'KRDS-BUTTON-FOCUS-VISIBLE';
const margin = 8;
const maxButtons = 8;
type Box = {x:number; y:number; width:number; height:number};

function luminance(data: Buffer, offset: number) {
  const channel = (byte: number) => {
    const value = byte / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(data[offset]) + 0.7152 * channel(data[offset + 1]) + 0.0722 * channel(data[offset + 2]);
}

function contrastingEdges(before: Buffer, after: Buffer, inset: number) {
  const a = PNG.sync.read(before);
  const b = PNG.sync.read(after);
  const depth = Math.max(1, Math.min(margin - 1, Math.ceil(inset)));
  if (a.width !== b.width || a.height !== b.height) return 0;
  const edge = (horizontal: boolean, end: boolean) => {
    const span = horizontal ? a.width : a.height;
    const cross = horizontal ? a.height : a.width;
    for (let distance = 1; distance <= margin + depth; distance++) {
      const v = end ? cross - distance - 1 : distance;
      let changed = 0;
      for (let u = margin; u < span - margin; u++) {
        const offset = 4 * (horizontal ? v * a.width + u : u * a.width + v);
        const left = luminance(a.data, offset);
        const right = luminance(b.data, offset);
        if ((Math.max(left,right) + 0.05) / (Math.min(left,right) + 0.05) >= 3) changed++;
      }
      if (changed >= (span - 2 * margin) * 0.55) return true;
    }
    return false;
  };
  return [edge(true,false),edge(true,true),edge(false,false),edge(false,true)].filter(Boolean).length;
}

async function inspectButton(page: Page, button: ElementHandle<Element>, box: Box): Promise<'PASS' | 'FAIL' | 'REVIEW'> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const settings = {clip:box,caret:'hide' as const,scale:'css' as const,timeout:1500};
  const before = await page.screenshot(settings);
  await button.evaluate(el => (el as HTMLElement).focus({preventScroll:true}));
  const state = () => button.evaluate(el => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const transition = style.transitionDuration.split(',').some(duration => parseFloat(duration) > 0);
    const outline = !['none','hidden'].includes(style.outlineStyle) && parseFloat(style.outlineWidth) > 0;
    return {focused:el.matches(':focus-visible'),x:rect.x,y:rect.y,width:rect.width,height:rect.height,
      outline,offset:parseFloat(style.outlineOffset),outlineWidth:parseFloat(style.outlineWidth),transition};
  });
  const focused = await state();
  if (!focused.focused || focused.transition || Math.abs(focused.x - margin - box.x) > 1 ||
      Math.abs(focused.y - margin - box.y) > 1 || Math.abs(focused.width + 2 * margin - box.width) > 2 ||
      Math.abs(focused.height + 2 * margin - box.height) > 2) return 'REVIEW';
  const after = await page.screenshot(settings);
  const radius = Math.abs(focused.offset) + focused.outlineWidth;
  if (focused.outline && radius > margin) return 'REVIEW';
  if (focused.outline && contrastingEdges(before,after,radius) >= 3) return 'PASS';
  if (!focused.outline && before.equals(after)) {
    await new Promise(resolve => setTimeout(resolve,100));
    if ((await state()).focused && before.equals(await page.screenshot(settings))) return 'FAIL';
  }
  return 'REVIEW';
}

export async function checkButtonFocus(page: Page, scroll: {x:number;y:number}, isolated: boolean): Promise<Finding> {
  const buttons = await page.evaluate(({selector,scroll,margin}) => {
    window.scrollTo({left:scroll.x,top:scroll.y,behavior:'instant'});
    return [...document.querySelectorAll(selector)].flatMap((element,index) => {
      if (!(element instanceof HTMLElement) || element.matches(':disabled,[aria-disabled=true]') ||
          element.closest('[inert],[aria-hidden=true]') || !element.checkVisibility({visibilityProperty:true,opacityProperty:true})) return [];
      const rect = element.getBoundingClientRect();
      const box = {x:Math.floor(rect.left)-margin,y:Math.floor(rect.top)-margin,
        width:Math.ceil(rect.right)-Math.floor(rect.left)+2*margin,height:Math.ceil(rect.bottom)-Math.floor(rect.top)+2*margin};
      const measurable = element.tabIndex >= 0 && rect.width >= 8 && rect.height >= 8 && box.x >= 0 && box.y >= 0 &&
        box.width * box.height <= 140_000 && box.x + box.width <= innerWidth && box.y + box.height <= innerHeight &&
        element.contains(document.elementFromPoint(rect.x + rect.width/2,rect.y + rect.height/2));
      return [{index,box,measurable,label:element.id ? element.localName+'#'+element.id : element.localName+' (유형 내 '+(index+1)+'번째)'}];
    });
  }, {selector,scroll,margin});
  const problems: string[] = [];
  let passed = 0;
  if (isolated && buttons.some(button => button.measurable)) {
    await page.keyboard.press('Tab');
    for (const {index,box,label} of buttons.filter(button => button.measurable).slice(0,maxButtons)) {
      const verdict = await (async () => {
        const handle = await page.locator(selector).nth(index).elementHandle({timeout:600});
        try { return await inspectButton(page,handle,box); } finally { await handle.dispose(); }
      })().catch(() => 'REVIEW');
      if (verdict === 'FAIL') problems.push(label);
      if (verdict === 'PASS') passed++;
    }
  }
  const review = buttons.length - passed - problems.length;
  const finding: Finding = {
    ruleId, count:1, status:problems.length ? 'FAIL' : review ? 'REVIEW' : passed ? 'PASS' : 'NA',
    summary:buttons.length ? `버튼 ${buttons.length}개 · 테두리 확인 ${passed}개 · 초점 전후 표시 변화 없음 ${problems.length}개 · 검토 ${review}개. 최대 ${maxButtons}개를 화면 픽셀로 비교합니다.`
      : '현재 화면에서 활성 상태의 버튼을 찾지 못했습니다.',
    evidence:problems.slice(0,5),
    observations:{candidates:buttons.length,passed,failed:problems.length,review}
  };
  const [located] = await locateFindings(page,[finding],{'BUTTON-FOCUS-VISIBLE':selector}).catch(() => []);
  return located ?? finding;
}
