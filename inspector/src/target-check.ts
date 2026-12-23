import type { Page } from 'playwright';

// Inspect the rendered document, including applications which hydrate after "load".
// Do not mistake an ordinary login link or an article about outages for a blocked page.
function inspectTarget(requestedUrl: string) {
  const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
  const visible = (el: Element) => el.checkVisibility({visibilityProperty:true,opacityProperty:true}) &&
    el.getClientRects().length > 0;
  const body = document.body;
  if (!body) return 'empty';
  const mains = Array.from(document.querySelectorAll<HTMLElement>('main, [role=main]')).filter(visible);
  const content = mains.length === 1 ? mains[0] : body;
  const text = clean(content.innerText);
  const heading = Array.from(content.querySelectorAll<HTMLElement>('h1,h2,[role=heading]')).find(visible);
  const title = clean(document.title);
  const head = clean(heading?.innerText);
  const denial = /^(?:(?:403|404|503)(?:\s*[-:|]\s*|\s+))?(?:access denied|request (?:rejected|blocked)|forbidden|page not found|service unavailable|(?:사이트 |서비스 |시스템 )?(?:접근|접속)(?:이|을)?\s*(?:거부|차단|제한)(?:되었습니다|되었어요|됨|됩니다)?|(?:요청하신 |해당 )?페이지를 찾을 수 없습니다|접근 권한이 없습니다|(?:서비스|시스템) 점검 중(?:입니다)?)[.!。 ]*$/i;
  if (text.length < 850 && (denial.test(head) || denial.test(text) ||
      (denial.test(title) && (!head || denial.test(head))))) return 'blocked';
  if (/^(just a moment\.*|attention required! \| cloudflare|잠시만 기다려 주십시오)$/i.test(title) &&
      (document.querySelector('#challenge-form,#challenge-running') || /verify you are human|사람인지 확인/i.test(text))) {
    return 'blocked';
  }
  const original = new URL(requestedUrl);
  const loginPath = /(?:^|\/)(?:[a-z]*login(?:form|page)?|sign[-_]?in|sso)(?:[./_-]|$)/i;
  const redirected = original.origin !== location.origin || original.pathname !== location.pathname;
  const loginHeading = /^(?:(?:통합|회원|간편|개인|일반)\s*)?로그인(?:\s|$|[|·])|^sign in\b/i;
  const loginForm = Array.from(content.querySelectorAll('input[type=password]')).some(visible);
  if (redirected && !loginPath.test(original.pathname) &&
      ((loginPath.test(location.pathname) && (loginForm || loginHeading.test(head) || loginHeading.test(title))) ||
       (loginForm && loginHeading.test(head)))) return 'login';
  if (content.matches('[aria-busy=true]') || /^(?:loading|로딩 중(?:입니다)?|불러오는 중(?:입니다)?|잠시만 기다려\s*주세요)[. …]*$/i.test(text)) {
    return 'busy';
  }
  const hasControl = Array.from(content.querySelectorAll(
    'button,input:not([type=hidden]),select,textarea,img,video,audio,canvas,svg,[role=button],[role=textbox]'
  )).some(visible);
  if (!text && !hasControl) return 'empty';
  return 'ready';
}

export async function verifyTarget(page: Page, requestedUrl: string) {
  const deadline = Date.now() + 3000;
  for (;;) {
    const state = await page.evaluate(inspectTarget, requestedUrl);
    if (state === 'ready') return;
    if (state === 'blocked') throw new Error('접근 차단·오류·점검 안내 화면이 표시되어 요청한 페이지를 확인할 수 없습니다.');
    if (state === 'login') throw new Error('로그인 화면으로 이동하여 요청한 페이지를 확인할 수 없습니다.');
    if (Date.now() >= deadline) {
      throw new Error(state === 'busy' ? '로딩 상태가 계속되어 본문을 확인할 수 없습니다.'
        : '화면에 검사할 본문이나 조작 요소가 나타나지 않았습니다.');
    }
    await page.waitForTimeout(150);
  }
}
