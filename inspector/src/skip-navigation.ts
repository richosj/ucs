import type { Page } from 'playwright';
import type { Finding, Status } from './types.js';

export interface SkipProbe {
  anchorIndex: number;
  href: string;
  targetId: string;
  missingTarget?: boolean;
}

export async function checkSkipNavigation(page: Page, probe: SkipProbe, requests: () => number): Promise<Finding> {
  const evidence: string[] = [];
  const finding = (status: Status, summary: string): Finding =>
    ({ ruleId: 'KRDS-SKIP-DESTINATION', status, summary, count: 1, evidence });
  const initialRequests = requests();
  try {
    const context = page.context();
    const initial = page.url();
    const snapshot = () => page.evaluate(({ anchorIndex, href, targetId }) => {
      const anchor = document.querySelectorAll('a[href]')[anchorIndex];
      const target = document.getElementById(targetId);
      const active = document.activeElement;
      const inView = (element: Element | null) => {
        if (!element?.checkVisibility({visibilityProperty: true, opacityProperty: true})) return false;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight &&
          rect.right > 0 && rect.left < innerWidth;
      };
      const describe = (element: Element | null) => element
        ? element.localName + (element.id ? '#' + CSS.escape(element.id) : '')
        : '';
      const focusLabel = active?.matches('a,button,[role=link],[role=button]') ?
        (active.getAttribute('aria-label') || (active as HTMLElement).innerText || active.getAttribute('title') || '')
          .replace(/\s+/g,' ').trim().slice(0,42) : '';
      return {
        sameLink: anchor?.getAttribute('href') === href,
        onLink: !!anchor && active === anchor,
        inside: !!active && active !== anchor && !!target && target.contains(active),
        documentFocus: active === document.body || active === document.documentElement,
        targetVisible: inView(target),
        focusVisible: inView(active),
        fragmentTarget: !!target?.matches(':target'),
        target: describe(target),
        inNavigation: !!active?.closest('header,nav,[role=navigation],[role=banner],#header,#gnb'),
        link: anchor?.id ? describe(anchor) : 'a[href="' + href.replace(/["\\]/g, '\\$&') + '"]',
        scrollY: Math.round(window.scrollY),
        focus: describe(active) + (focusLabel ? '「' + focusLabel + '」' : '')
      };
    }, probe);

    let before = await snapshot();
    for (let presses = 0; presses < 8 && !before.onLink; presses++) {
      await page.keyboard.press('Tab');
      before = await snapshot();
    }
    if (!before.sameLink || (!before.target && !probe.missingTarget)) {
      return finding('REVIEW', '초기 Tab 탐색 중 본문 바로가기 링크 또는 목적지가 바뀌었습니다.');
    }
    if (!before.onLink) {
      return finding('REVIEW', '초기 Tab 탐색에서 본문 바로가기에 도달하지 못했습니다.');
    }

    evidence.push(before.link, before.target || `#${probe.targetId} 대상 없음`);
    await page.keyboard.press('Enter');
    // Scroll and focus can complete in different frames. A transient focus is not sufficient.
    let after = await snapshot();
    let stable = 0;
    for (let attempt = 0; attempt < 8; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      const previous = after;
      after = await snapshot();
      stable = after.focus === previous.focus && after.scrollY === previous.scrollY ? stable + 1 : 0;
      if (after.inside && after.focusVisible && after.targetVisible && stable >= 2) break;
    }
    evidence.push(`Enter 초점 ${before.focus} → ${after.focus || '확인 불가'} · 세로 스크롤 ${before.scrollY} → ${after.scrollY}px`);
    const sameDocument = () => context.pages().length === 1 && page.url().split('#')[0] === initial.split('#')[0];
    if (!sameDocument()) {
      return finding('REVIEW', '검사 중 별도 화면으로 전환되어 본문 진입을 확정하지 못했습니다.');
    }
    if (after.target !== before.target || !after.sameLink || stable < 2) {
      return finding('REVIEW', 'Enter 실행 후 링크나 목적지가 바뀌었거나 초점과 스크롤이 안정되지 않았습니다.');
    }
    if (probe.missingTarget) {
      if (after.onLink && after.scrollY === before.scrollY && requests() === initialRequests) {
        await page.keyboard.press('Tab');
        const next = await snapshot();
        evidence.push(`다음 Tab 초점 ${next.focus || '확인 불가'}`);
        if (sameDocument() && !next.target && next.inNavigation && next.focusVisible && requests() === initialRequests) {
          return finding('FAIL', '연결 대상이 없고 Enter 후 초점이 링크에 남았습니다. 다음 Tab도 헤더·탐색 영역에 진입했습니다.');
        }
      }
      return finding('REVIEW', '연결 대상 ID가 없습니다. Enter 이후 본문 진입을 확정할 수 없어 스크립트 이동 여부를 확인해야 합니다.');
    }
    if (after.inside && after.targetVisible && after.focusVisible) {
      return finding('PASS', 'Enter 실행 후 본문 영역으로 초점이 이동했습니다.');
    }
    const fragmentEntry = after.documentFocus && after.fragmentTarget && after.targetVisible &&
      (!before.fragmentTarget || before.scrollY !== after.scrollY);
    if ((!fragmentEntry && requests() > initialRequests) || !after.focus) {
      return finding('REVIEW', 'Enter 실행 중 요청이 차단되었거나 현재 초점을 확인할 수 없습니다.');
    }
    if (after.onLink) {
      return finding('FAIL', 'Enter 실행 후 초점이 본문 바로가기 링크에 그대로 남았습니다.');
    }
    if (after.inside) {
      return finding('FAIL', 'Enter 실행 후 본문에 초점이 갔지만 목적지나 초점 요소가 화면에 보이지 않습니다.');
    }
    if (!after.documentFocus) {
      return finding('FAIL', 'Enter 실행 후 초점이 본문 밖의 다른 요소로 이동했습니다.');
    }

    // A native non-focusable fragment can move the Tab start point while activeElement is body.
    if (!fragmentEntry) {
      return finding('REVIEW', 'Enter 실행 후 본문으로 키보드 탐색 시작점이 이동했는지 확인할 수 없습니다.');
    }
    await page.keyboard.press('Tab');
    const next = await snapshot();
    evidence.push(`다음 Tab 초점 ${next.focus || '확인 불가'}`);
    if (requests() > initialRequests) evidence.push('동작 중 네트워크 요청 차단 · 현재 문서에서 초점 확인');
    if (!sameDocument() || next.target !== before.target || !next.fragmentTarget ||
        !next.focus || next.documentFocus || !next.focusVisible) {
      return finding('REVIEW', 'Enter 실행 후 다음 Tab의 본문 진입을 확정할 수 없습니다.');
    }
    return next.inside
      ? finding('PASS', 'Enter로 본문 이동, 다음 Tab에서 본문 진입을 확인했습니다.')
      : finding('REVIEW', 'Enter로 목적지에 이동했으나 다음 Tab이 본문 밖에 있습니다. 내부 조작 요소와 탐색 순서를 확인하세요.');
  } catch {
    return finding('REVIEW', '화면 상태가 바뀌어 키보드 동작을 확정하지 못했습니다.');
  }
}
