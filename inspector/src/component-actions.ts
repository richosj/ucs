import type { Locator, Page } from 'playwright';
import type { Finding, Status } from './types.js';

type Result = { status: Status; summary: string };

const tabSelector = '[role=tablist] [role=tab]';
const carouselSelector = '.krds-carousel,.swiper,.swiper-container,.carousel,.slick-slider,[data-carousel],[aria-roledescription=carousel]';
const controls = 'button,input[type=button],[role=button]:not(a[href])';
const currentSlide = '.swiper-slide-active,.slick-current,.carousel-item.active,[aria-roledescription=slide][aria-current=true],[data-slide][aria-current=true]';
type SwiperElement = Element & {swiper?: {autoplay?: {running?: boolean}}};
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const documentUrl = (page: Page) => page.url().split('#')[0];

export async function safeControl(control: Locator) {
  return control.evaluate(el => !el.matches('[disabled],[aria-disabled=true]') &&
    !el.closest('[aria-hidden=true],[inert],form') && !el.hasAttribute('form') &&
    !el.matches('a[href],input:not([type=button])'), undefined, {timeout: 1000}).catch(() => false);
}

async function tabAction(page: Page, requests: () => number): Promise<Result> {
  const plan = await page.evaluate(({ tabSelector, controls }) => {
    const all = Array.from(document.querySelectorAll(tabSelector));
    const visible = (el: Element) => el.checkVisibility({visibilityProperty: true, opacityProperty: true}) &&
      !el.closest('[aria-hidden=true],[inert]');
    for (const from of all) {
      if (!visible(from) || from.getAttribute('aria-selected') !== 'true') continue;
      const group = from.closest('[role=tablist]');
      const panel = document.getElementById(from.getAttribute('aria-controls') ?? '');
      if (!panel?.matches('[role=tabpanel]') || !visible(panel)) continue;
      for (const to of all) {
        if (to !== from && to.closest('[role=tablist]') === group && visible(to) &&
            to.getAttribute('aria-selected') === 'false' && (to.matches(controls) || to.querySelector(controls))) {
          const nextPanel = document.getElementById(to.getAttribute('aria-controls') ?? '');
          if (nextPanel?.matches('[role=tabpanel]') && !visible(nextPanel) && nextPanel !== panel) {
            return {from: all.indexOf(from), to: all.indexOf(to), fromPanel: panel.id, toPanel: nextPanel.id, direct: to.matches(controls)};
          }
        }
      }
    }
    return null;
  }, {tabSelector, controls});
  if (!plan) return (await page.locator('[role=tablist],.krds-tab-area').count())
    ? {status:'REVIEW', summary:'탭 후보는 있으나 열림·닫힘과 연결을 관찰할 수 있는 탭 쌍을 확정하지 못했습니다.'}
    : {status:'NA', summary:'현재 문서에서 탭 목록을 찾지 못했습니다.'};
  const tab = page.locator(tabSelector).nth(plan.to);
  const control = plan.direct ? tab : tab.locator(controls).first();
  if (!(await safeControl(control))) return {status:'REVIEW', summary:'키보드로 안전하게 실행할 수 있는 탭 조작부를 확인하지 못했습니다.'};
  const snapshot = () => page.evaluate(({ plan, tabSelector }) => {
    const tabs = document.querySelectorAll(tabSelector);
    const from = tabs[plan.from];
    const to = tabs[plan.to];
    const shown = (id: string) => {
      const panel = document.getElementById(id);
      return !!panel?.checkVisibility({visibilityProperty: true, opacityProperty: true}) && !panel.closest('[aria-hidden=true],[inert]');
    };
    return {
      same: from?.getAttribute('aria-controls') === plan.fromPanel && to?.getAttribute('aria-controls') === plan.toPanel,
      focused: to?.contains(document.activeElement) ?? false,
      switched: from?.getAttribute('aria-selected') === 'false' && to?.getAttribute('aria-selected') === 'true' &&
        !shown(plan.fromPanel) && shown(plan.toPanel)
    };
  }, {plan, tabSelector});
  await control.focus({timeout: 1200});
  const before = await snapshot();
  if (!before.same || !before.focused || before.switched) return {status:'REVIEW', summary:'Enter 실행 전 탭의 초기 상태를 고정하지 못했습니다.'};
  const started = requests();
  const initial = documentUrl(page);
  await page.keyboard.press('Enter');
  for (let i=0; i<10; i++) {
    const state = await snapshot();
    if (!state.same) return {status:'REVIEW', summary:'Enter 실행 뒤 탭 목록의 구조가 바뀌어 기존 패널과 비교할 수 없습니다.'};
    if (documentUrl(page) !== initial || page.context().pages().length !== 1) break;
    if (state.switched) return {status:'PASS', summary:'Enter 실행 · 패널 #' + plan.fromPanel + ' → #' + plan.toPanel + ' 전환 확인.'};
    await pause(100);
  }
  return requests() > started || documentUrl(page) !== initial || page.context().pages().length !== 1
    ? {status:'REVIEW', summary:'Enter 실행 후 다른 화면 또는 요청이 감지되어 패널 전환을 확정하지 못했습니다.'}
    : {status:'FAIL', summary:'Enter 실행 후 대상 패널 #' + plan.toPanel + '로 전환되지 않았습니다.'};
}

async function carouselAction(page: Page, requests: () => number): Promise<Result> {
  const plan = await page.evaluate(({carouselSelector, controls, currentSlide}) => {
    const roots = Array.from(document.querySelectorAll(carouselSelector));
    const buttons = Array.from(document.querySelectorAll(controls));
    const visible = (el: Element) => el.checkVisibility({visibilityProperty: true, opacityProperty: true}) &&
      !el.closest('[aria-hidden=true],[inert]');
    const enabled = (el: Element) => visible(el) && !el.matches('[disabled],[aria-disabled=true]') &&
      !el.closest('form') && !el.hasAttribute('form');
    const next = (el: Element) => enabled(el) && (el.matches('.swiper-button-next,.slick-next,.carousel-control-next,[data-carousel-next]') ||
        /^(다음(?: 슬라이드)?|next(?: slide)?)$/i.test((el.getAttribute('aria-label') ?? el.textContent ?? '').trim()));
    const stop = (el: Element) => enabled(el) && (el.matches('.swiper-button-stop,[data-carousel-stop]') ||
      /^(?:슬라이드 (?:멈춤|정지|일시정지)|(?:pause|stop) (?:slideshow|autoplay|slides))$/i.test((el.getAttribute('aria-label') ?? el.textContent ?? '').trim()));
    for (const [index, root] of roots.entries()) {
      if (!visible(root) || !root.querySelector(currentSlide)) continue;
      const scope = root.parentElement && root.parentElement.querySelectorAll(carouselSelector).length === 1 ? root.parentElement : root;
      const related = buttons.filter(el => scope.contains(el) || (root.id && el.getAttribute('aria-controls') === root.id));
      const candidates = related.filter(next);
      if (candidates.length !== 1) continue;
      const running = (root as SwiperElement).swiper?.autoplay?.running === true;
      const pauseButtons = running ? related.filter(stop) : [];
      if (running && pauseButtons.length !== 1) continue;
      return {rootIndex:index, buttonIndex:buttons.indexOf(candidates[0]), pauseIndex:buttons.indexOf(pauseButtons[0])};
    }
    return null;
  }, {carouselSelector, controls, currentSlide});
  if (!plan) return (await page.locator(carouselSelector).count())
    ? {status:'REVIEW', summary:'캐러셀 후보는 있지만 활성 슬라이드와 다음 조작부를 안전하게 연결할 수 없습니다.'}
    : {status:'NA', summary:'현재 문서에서 캐러셀을 찾지 못했습니다.'};
  const root = page.locator(carouselSelector).nth(plan.rootIndex);
  const control = page.locator(controls).nth(plan.buttonIndex);
  const initial = documentUrl(page);
  if (plan.pauseIndex >= 0) {
    const stop = page.locator(controls).nth(plan.pauseIndex);
    if (!(await safeControl(stop))) return {status:'REVIEW', summary:'자동 재생을 멈출 조작부를 안전하게 실행할 수 없습니다.'};
    await stop.click({timeout: 1500});
    if (documentUrl(page) !== initial || page.context().pages().length !== 1 ||
        !(await root.evaluate(el => (el as SwiperElement).swiper?.autoplay?.running === false, undefined, {timeout:1200}))) {
      return {status:'REVIEW', summary:'정지 버튼 클릭 후 자동 재생 정지를 확인하지 못했습니다.'};
    }
  }
  if (!(await safeControl(control))) return {status:'REVIEW', summary:'다음 슬라이드 조작부를 안전하게 실행할 수 없습니다.'};
  const snapshot = () => root.evaluate((el, selector) => {
    const slides = Array.from(el.querySelectorAll(selector));
    if (slides.length !== 1) return null;
    const slide = slides[0];
    const logicalIndex = slide.getAttribute('data-swiper-slide-index') ?? slide.getAttribute('data-slick-index');
    const siblingIndex = slide.parentElement ? Array.from(slide.parentElement.children).indexOf(slide) : -1;
    const slideBox = slide.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    if (!slide.checkVisibility({visibilityProperty:true, opacityProperty:true}) ||
        Math.min(slideBox.right, box.right) - Math.max(slideBox.left, box.left) <= 1 ||
        Math.min(slideBox.bottom, box.bottom) - Math.max(slideBox.top, box.top) <= 1) return null;
    return {key: logicalIndex ?? (slide.id || String(siblingIndex)), label: logicalIndex !== null && /^\d+$/.test(logicalIndex) ? String(Number(logicalIndex) + 1) :
      slide.id ? '#' + slide.id : String(siblingIndex + 1)};
  }, currentSlide, {timeout: 1200});
  await control.scrollIntoViewIfNeeded({timeout: 1200});
  const before = await snapshot();
  await pause(180);
  const stable = await snapshot();
  if (!before || !stable || stable.key !== before.key) return {status:'REVIEW', summary:'조작 전에 슬라이드가 움직여 전환 원인을 구분할 수 없습니다.'};
  const started = requests();
  // Use the browser's real pointer event, as specified for the next arrow in the guide.
  await control.click({timeout: 1500});
  let observed = false;
  for (let i=0; i<12; i++) {
    if (documentUrl(page) !== initial || page.context().pages().length !== 1) break;
    const after = await snapshot();
    if (after && after.key !== before.key) return {status:'PASS', summary:(plan.pauseIndex >= 0 ? '자동 재생 정지 후 ' : '') + '다음 클릭 · 슬라이드 ' + before.label + ' → ' + after.label + ' 전환 확인.'};
    if (after) observed = true;
    await pause(100);
  }
  return !observed || requests() > started || documentUrl(page) !== initial || page.context().pages().length !== 1
    ? {status:'REVIEW', summary:'다음 클릭 후 화면 전환이나 요청이 감지되어 슬라이드 전환을 확정하지 못했습니다.'}
    : {status:'FAIL', summary:'다음 버튼을 클릭했지만 활성 슬라이드 ' + before.label + '에서 전환되지 않았습니다.'};
}

export async function checkComponentActions(page: Page, requests: () => number): Promise<Finding[]> {
  const result: Finding[] = [];
  for (const [id, run] of [['KRDS-CAROUSEL-ACTION', carouselAction], ['KRDS-TAB-ACTION', tabAction]] as const) {
    try {
      if (page.context().pages().length !== 1) {
        result.push({ruleId:id,count:1,status:'REVIEW',summary:'앞선 조작에서 별도 화면이 열려 이 동작은 실행하지 않았습니다.'});
      } else {
        result.push({ruleId:id,count:1,...await run(page, requests)});
      }
    } catch {
      result.push({ruleId:id,count:1,status:'REVIEW',summary:'조작부나 화면 상태가 바뀌어 전환 결과를 확정하지 못했습니다.'});
    }
  }
  return result;
}
