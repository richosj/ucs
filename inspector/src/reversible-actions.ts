import type { Page } from 'playwright';
import { safeControl } from './component-actions.js';
import type { Finding } from './types.js';

const accordion = '.krds-accordion .btn-accordion,[data-accordion-header] button,[data-accordion-header][role=button],details[data-accordion] > summary:first-of-type';
const disclosure = '.krds-disclosure .btn-conts-expand,[data-disclosure-trigger],details:not([data-accordion]) > summary:first-of-type';
const modal = 'button[aria-controls],button[data-target],button[data-bs-target],button[aria-haspopup=dialog],[role=button][aria-haspopup=dialog]';
const dialog = 'dialog,[role=dialog],[role=alertdialog],.krds-modal';
const close = '.close-modal,.btn-close,[data-modal-close],[data-bs-dismiss=modal],button[formmethod=dialog],form[method=dialog] button:not([type=button])';

export const reversibleRules = ['KRDS-ACCORDION-ACTION','KRDS-DISCLOSURE-ACTION','KRDS-MODAL-ACTION'] as const;
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
type Outcome = Pick<Finding, 'status' | 'summary' | 'evidence'>;

async function run(page: Page, requests: () => number, selector: string, kind: 'accordion' | 'disclosure' | 'modal'): Promise<Outcome> {
  const plan = await page.evaluate(({selector, kind, dialog, close}) => {
    const controls = Array.from(document.querySelectorAll(selector));
    const usable = (el: Element) => !el.closest('[inert],[aria-hidden=true],form') &&
      !el.matches(':disabled,[aria-disabled=true],a[href],input:not([type=button])') && !el.hasAttribute('form') &&
      el.checkVisibility({visibilityProperty:true, opacityProperty:true});
    const ids = new Map<string, Element | null>();
    for (const el of document.querySelectorAll('[id]')) ids.set(el.id, ids.has(el.id) ? null : el);
    const panels: Element[] = kind === 'modal' ? Array.from(document.querySelectorAll(dialog)) : [];
    if (kind === 'modal' && panels.some(el => el.checkVisibility({visibilityProperty:true, opacityProperty:true}) &&
      !el.closest('[aria-hidden=true],[inert]'))) {
      return {found:true};
    }
    const label = (el: Element) => el.id ? '#' + el.id.slice(0,65) : el.localName;
    const ordered = controls.map((control,index) => ({control,index})).sort((a,b) =>
      Number(!!b.control.closest('main,[role=main],#content,#contents')) -
      Number(!!a.control.closest('main,[role=main],#content,#contents')));
    for (const {index,control} of ordered) {
      if (!usable(control)) continue;
      const details = control.matches('summary') ? control.closest('details') : null;
      const id = (control.getAttribute('aria-controls') ?? control.getAttribute('data-bs-target') ??
        control.getAttribute('data-target') ?? '').trim().replace(/^#/, '');
      const panel = details ?? (id ? ids.get(id) : null) ?? (id || kind !== 'disclosure' ? null :
        control.closest('.krds-disclosure')?.querySelector('.expand-wrap'));
      if (!panel || (kind === 'modal' && (!panel.matches(dialog) || !panel.querySelector(close)))) continue;
      const panelSelector = details ? 'details' : kind === 'modal' ? dialog : id ? '[id]' : '.expand-wrap';
      const panelIndex = Array.from(document.querySelectorAll(panelSelector)).indexOf(panel);
      if (panelIndex < 0) continue;
      return {found:true,index,panelIndex,panelSelector,details:!!details,
        controlLabel:label(control),panelLabel:label(panel)};
    }
    return {found: kind === 'modal' ? !!panels.length : !!controls.length ||
      !!document.querySelector(kind === 'accordion' ? '.krds-accordion' : '.krds-disclosure')};
  }, {selector,kind,dialog,close});
  if (plan.index === undefined || plan.panelIndex === undefined || !plan.panelSelector) return plan.found
    ? {status:'REVIEW',summary:'조작부와 패널의 연결 또는 실행 조건을 확정하지 못했습니다.'}
    : {status:'NA',summary:'현재 화면에서 이 유형의 조작부를 찾지 못했습니다.'};
  const control = page.locator(selector).nth(plan.index);
  const trigger = await control.elementHandle({timeout:1200});
  const panel = await page.locator(plan.panelSelector).nth(plan.panelIndex).elementHandle({timeout:1200});
  if (!trigger || !panel || !(await safeControl(control))) return {status:'REVIEW',summary:'조작부를 안전하게 실행할 수 없습니다.'};
  const beforeUrl = page.url();
  const requestCount = requests();
  const evidence = [plan.controlLabel, plan.panelLabel];
  const read = () => page.evaluate(({trigger, panel, details}) => {
    const bounds = panel.getBoundingClientRect();
    const expanded = trigger.getAttribute('aria-expanded');
    return {
      connected:trigger.isConnected && panel.isConnected,
      open:details && panel instanceof HTMLDetailsElement ? panel.open :
        panel.checkVisibility({visibilityProperty:true, opacityProperty:true}) &&
          !panel.closest('[aria-hidden=true],[inert]') && bounds.width > 1 && bounds.height > 1,
      expanded:expanded === 'true' ? true : expanded === 'false' ? false : null,
      atTrigger:document.activeElement === trigger,
      inPanel:panel.contains(document.activeElement)
    };
  }, {trigger,panel,details:plan.details});
  const safe = () => requests() === requestCount && page.url() === beforeUrl && page.context().pages().length === 1;
  const observe = async (open: boolean, focus?: 'inPanel' | 'atTrigger') => {
    let after = await read();
    const settled = (state: typeof after) => state.open === open &&
      (state.expanded === null || state.expanded === open) && (!focus || state[focus]);
    for (let i=0; i<12 && safe() && after.connected && !settled(after); i++) {
      await wait(110);
      after = await read();
    }
    return after;
  };
  const outcome = (status: Outcome['status'], summary: string): Outcome => ({status,summary,evidence});
  await trigger.focus();
  const before = await read();
  if (!safe() || !before.connected || !before.atTrigger || (kind === 'modal' && before.open)) {
    return outcome('REVIEW','입력하기 전 화면과 초점을 고정하지 못했습니다.');
  }
  await page.keyboard.press('Enter');
  const changed = await observe(!before.open, kind === 'modal' ? 'inPanel' : 'atTrigger');
  if (!safe() || !changed.connected) return outcome('REVIEW','Enter 후 화면 또는 요청이 바뀌어 전환을 확정하지 못했습니다.');
  if (changed.open === before.open) return outcome('FAIL','Enter를 눌렀으나 연결된 패널의 표시 상태가 바뀌지 않았습니다.');
  if (changed.expanded !== null && changed.expanded !== changed.open) {
    return outcome('FAIL','Enter로 표시 상태는 바뀌었으나 aria-expanded 값이 실제 상태와 다릅니다.');
  }
  if (kind === 'modal' && !changed.inPanel) return outcome('FAIL','Enter로 모달은 열렸으나 초점이 모달 안으로 이동하지 않았습니다.');
  if (kind !== 'modal' && !changed.atTrigger) {
    return outcome(kind === 'accordion' ? 'FAIL' : 'REVIEW','패널 상태는 바뀌었으나 조작부에서 초점이 이동했습니다.');
  }
  const restoreKey = kind === 'modal' ? 'Escape' : 'Space';
  await page.keyboard.press(restoreKey);
  const restored = await observe(before.open, kind === 'modal' || kind === 'accordion' ? 'atTrigger' : undefined);
  if (!safe() || !restored.connected) return outcome('REVIEW',restoreKey + ' 입력 후 화면 또는 요청이 달라졌습니다.');
  if (restored.open !== before.open) return outcome('FAIL',restoreKey + ' 입력 후 패널이 초기 상태로 복원되지 않았습니다.');
  if (restored.expanded !== null && restored.expanded !== restored.open) {
    return outcome('FAIL',restoreKey + ' 입력 후 aria-expanded 값이 실제 상태와 다릅니다.');
  }
  if ((kind === 'modal' || kind === 'accordion') && !restored.atTrigger) {
    return outcome('FAIL',restoreKey + ' 입력 후 원래 조작부의 초점을 확인하지 못했습니다.');
  }
  if (kind === 'modal') return outcome('PASS','Enter로 열고 내부 초점 확인 · Esc로 닫고 열기 버튼으로 초점 복귀.');
  return outcome('PASS',before.open ? 'Enter로 접힘 → Space로 다시 펼침.' : 'Enter로 펼침 → Space로 다시 접힘.');
}

export async function checkReversibleActions(page: Page, requests: () => number): Promise<Finding[]> {
  const findings: Finding[] = [];
  const plans = [[accordion,'accordion'],[disclosure,'disclosure'],[modal,'modal']] as const;
  const initialUrl = page.url().split('#')[0];
  for (const [index, [selector, kind]] of plans.entries()) {
    let result: Outcome;
    try {
      result = page.url().split('#')[0] === initialUrl && page.context().pages().length === 1
        ? await run(page,requests,selector,kind)
        : {status:'REVIEW',summary:'앞선 조작에서 화면이 바뀌어 이 조작을 실행하지 않았습니다.'};
    } catch {
      result = {status:'REVIEW',summary:'조작 중 요소가 바뀌어 전환 결과를 확정하지 못했습니다.'};
    }
    findings.push({ruleId:reversibleRules[index],count:1,...result});
  }
  return findings;
}
