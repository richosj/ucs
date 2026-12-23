import type { Page } from 'playwright';
import type { Finding, Status } from './types.js';
import type { SkipProbe } from './skip-navigation.js';
import type { PixelPlan, PixelTarget } from './pixel-contrast.js';
import type { LocationHint } from './finding-locations.js';

export const nameTargets = {
  'BUTTON-NAME': ':is(button,input[type=button],input[type=submit],input[type=reset],input[type=image]):not([role=switch]), [role=button]',
  'INPUT-NAME': 'input:is(:not([type]),[type=text],[type=search],[type=email],[type=tel],[type=url],[type=password],[type=number]), [role=textbox]:not([aria-multiline=true]), [role=searchbox]',
  'TEXTAREA-NAME': 'textarea, [role=textbox][aria-multiline=true]',
  'SELECT-NAME': 'select, [role=combobox]:not(input)',
  'CHECKBOX-NAME': 'input[type=checkbox]:not([role=switch]), [role=checkbox]',
  'RADIO-NAME': 'input[type=radio], [role=radio]',
  'LINK-NAME': 'a[href], area[href], [role=link]',
  'SWITCH-NAME': '[role=switch]',
  'DATE-NAME': 'input[type=date], .krds-calendar-area input:not([type=hidden]), [data-date-input] input:not([type=hidden])',
  'FILE-NAME': 'input[type=file]'
};

export async function checkNames(page: Page): Promise<Finding[]> {
  const session = await page.context().newCDPSession(page);
  try {
    const { root } = await session.send('DOM.getDocument');
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const accessible = new Map(nodes.map(node => [node.backendDOMNodeId, node]));
    return await Promise.all(Object.entries(nameTargets).map(async ([key, selector]) => {
      const { nodeIds } = await session.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
      const rendered = await page.evaluate(sel => Array.from(document.querySelectorAll(sel), el =>
        !el.closest('[hidden]') && (el.checkVisibility({ visibilityProperty: true }) && !!el.getClientRects().length ||
        el.localName === 'area' && !!el.closest('map'))), selector);
      if (rendered.length !== nodeIds.length) return {ruleId:`KRDS-${key}`,count:1,status:'REVIEW',
        summary:'문서가 갱신되어 처음 식별한 요소와 현재 요소가 달라졌습니다.'} satisfies Finding;
      const candidates = nodeIds.flatMap((nodeId, index) => rendered[index] ? [{nodeId,index}] : []);
      const bad: string[] = [];
      let measured = 0;
      let unverified = 0;
      const nativeName = ['BUTTON-NAME', 'LINK-NAME'].includes(key);
      const switchName = key === 'SWITCH-NAME';
      const allowedAttributes = switchName ? ['aria-label', 'aria-labelledby'] : ['aria-label', 'aria-labelledby', 'title'];
      const limit = 400;
      for (let offset = 0; offset < Math.min(candidates.length, limit); offset += 25) {
        const batch = await Promise.all(candidates.slice(offset, Math.min(offset + 25, limit)).map(async ({nodeId,index}) =>
          ({...(await session.send('DOM.describeNode', { nodeId })),index})
        ));
        for (const {node,index} of batch) {
          const ax = accessible.get(node.backendNodeId);
          if (!ax || ax.ignored || ['none', 'presentation'].includes(String(ax.role?.value))) {
            unverified++;
            continue;
          }
          measured++;
          const hasName = String(ax.name?.value ?? '').trim() && (nativeName || ax.name?.sources?.some(source =>
            !source.superseded && !source.invalid && String(source.value?.value ?? '').trim() &&
            (allowedAttributes.includes(source.attribute ?? '') ||
             ['label', 'labelfor', 'labelwrapped'].includes(source.nativeSource ?? ''))
          ));
          if (!hasName) {
            const attr = node.attributes ?? [];
            const idAt = attr.findIndex((name, i) => i % 2 === 0 && name === 'id');
            bad.push(node.localName + (idAt >= 0 ? '#' + attr[idAt + 1] : ` (유형 내 ${index + 1}번째)`));
          }
        }
      }
      const notMeasured = unverified + Math.max(0, candidates.length - limit);
      const status: Status = bad.length ? 'FAIL' : notMeasured ? 'REVIEW' : measured ? 'PASS' : 'NA';
      const summary = {
        FAIL: switchName
          ? `스위치 ${bad.length}개에 유효한 label, aria-label 또는 aria-labelledby 연결이 없습니다. title만으로는 기준을 충족하지 않습니다.`
          : `접근 가능한 이름을 확인하지 못한 요소 ${bad.length}개.` +
            (nativeName ? '' : ' 입력 예시나 브라우저 기본 문구만으로는 연결된 레이블을 확인할 수 없습니다.'),
        REVIEW: unverified ? `이름 확인 ${measured}개. 화면에 보이지만 접근성 정보에서 확인되지 않은 요소 ${unverified}개.` : '검사 한도를 넘은 요소가 있습니다.',
        PASS: `검사한 요소 ${measured}개에서 접근 가능한 이름을 확인했습니다.`,
        NA: nodeIds.length ? `초기 화면에 검사 가능한 요소가 없습니다. 숨겨졌거나 비노출인 후보 ${nodeIds.length}개.` : '현재 검사한 문서에서 이 유형의 요소가 발견되지 않았습니다.'
      }[status];
      return {
        ruleId: `KRDS-${key}`, status, count: 1, summary, evidence: bad.slice(0, 5),
        observations:{candidates:candidates.length,passed:measured - bad.length,failed:bad.length,review:notMeasured}
      };
    }));
  } finally {
    await session.detach();
  }
}

export async function checkStatic(page: Page): Promise<Finding[]> {
  return (await inspectStatic(page)).findings;
}

export function inspectStatic(page: Page): Promise<{findings: Finding[]; skipProbe?: SkipProbe; pixelPlan: PixelPlan; locationHints: LocationHint[]}> {
  return page.evaluate(() => {
    const findings: Finding[] = [];
    const locationHints: LocationHint[] = [];
    const addresses = new Map<string,Element[]>();
    const add = (key: string, status: Status, summary: string, evidence?: string[]) => {
      const ruleId = 'KRDS-' + key;
      const proof = evidence?.slice(0,5);
      findings.push({ruleId,status,count:1,summary,evidence:proof});
      if (status === 'FAIL' || status === 'REVIEW') {
        for (const entry of new Set(proof ?? [])) {
          const label = entry.split(/\s+\d+(?:\.\d+)?:1(?=\s|$)/)[0];
          const nodes = addresses.get(label);
          if (nodes?.length) locationHints.push({ruleId,evidence:entry,selectors:nodes.slice(0,5).map(address)});
        }
      }
      addresses.clear();
    };
    const elements = (selector: string, root: ParentNode = document) => Array.from(root.querySelectorAll(selector));
    const address = (el: Element) => {
      const path: string[] = [];
      for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
        if (node.id && document.querySelectorAll('#' + CSS.escape(node.id)).length === 1) {
          path.unshift('#' + CSS.escape(node.id));
          return path.join(' > ');
        }
        const index = Array.prototype.indexOf.call(node.parentElement?.children ?? [],node);
        path.unshift(node.localName + ':nth-child(' + (index+1) + ')');
      }
      return ['body',...path].join(' > ');
    };
    const where = (el: Element) => {
      const label = el.localName + (el.id ? '#' + el.id.slice(0,80) : '');
      const nodes = addresses.get(label) ?? [];
      if (nodes.length < 5 && !nodes.includes(el)) {
        nodes.push(el);
        addresses.set(label,nodes);
      }
      return label;
    };
    const visible = (el: Element) =>
      !!el.getClientRects().length && getComputedStyle(el).visibility === 'visible' && !el.closest('[hidden],[inert]');
    const markedHidden = (el: Element) => !!el.closest('[aria-hidden=true]');

    const images = elements('img').filter(visible);
    const missing: Element[] = [];
    const blank: Element[] = [];
    const hiddenAlt: Element[] = [];
    let decorative = 0;
    let provided = 0;
    for (const img of images) {
      const alt = img.getAttribute('alt');
      const decorationMarked = ['none', 'presentation'].includes(img.getAttribute('role') ?? '') || markedHidden(img);
      if (alt === '' && decorationMarked && !img.closest('a[href],button,[role=button]')) decorative++;
      else if (alt === null) missing.push(img);
      else if (!alt.trim()) blank.push(img);
      else if (decorationMarked) hiddenAlt.push(img);
      else provided++;
    }
    const imageReview = [...missing, ...blank, ...hiddenAlt];
    add('IMAGE-ALT', imageReview.length ? 'REVIEW' : provided ? 'PASS' : 'NA',
      images.length
        ? `ALT 제공 ${provided}개, 누락 ${missing.length}개, 공란 ${blank.length}개, 장식으로 명시 ${decorative}개.` +
          (hiddenAlt.length ? ` ALT가 있지만 보조기술에서 제외된 후보 ${hiddenAlt.length}개.` : '') +
          (imageReview.length ? ' 이미지의 용도나 주변 설명이 있는지 확인이 필요합니다.' : '')
        : '현재 문서에 표시된 HTML 이미지가 없습니다.', imageReview.map(where));

    const earlier = (first: Element, second: Element) =>
      !!(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    const mastheadMarker = '#krds-masthead,.krds-masthead,#masthead,.masthead,#gov-top,[id*="official-banner"],[class~="official-banner"]';
    const beforeBanner = (link: Element, banner: Element) =>
      !banner.contains(link) && !link.contains(banner) && earlier(link, banner);
    const afterBanner = (target: Element, banner: Element) => !banner.contains(target) && earlier(banner, target);
    const notice = '이누리집은대한민국공식전자정부누리집입니다';
    const standardizedNotice = (el: Element) => {
      const text = (el.textContent ?? '').normalize('NFKC').replace(/[\s\u200B-\u200D\uFEFF]+/g, '');
      if (text.length > notice.length + 48 || !text.includes(notice)) return false;
      const rect = el.getBoundingClientRect();
      const rendered = (el as HTMLElement).innerText?.normalize('NFKC').replace(/[\s\u200B-\u200D\uFEFF]+/g, '');
      return rect.width >= 8 && rect.height >= 8 && !!rendered?.includes(notice);
    };
    const announcedBanners = elements('body :is(div,p,span,section,header,aside,strong,h1,h2,h3,h4,h5,h6,[role=banner])')
      .filter(el => standardizedNotice(el) && visible(el) &&
        (el.closest(mastheadMarker) || !el.closest('main,[role=main],article,footer') &&
          el.getBoundingClientRect().top < 300));
    const smallest = announcedBanners.filter(el =>
      !announcedBanners.some(other => other !== el && el.contains(other)));
    const banners = [...new Set(smallest.map(el => el.closest(mastheadMarker) ?? el))];
    const explicitBanner = elements(mastheadMarker).find(el => visible(el) && !markedHidden(el));
    const initialBanner = banners.find(banner => visible(banner) && !markedHidden(banner));
    if (initialBanner) {
      add('MASTHEAD-TEXT', 'PASS', '표시된 공식 배너의 표준 누리집 문구를 확인했습니다.', [where(initialBanner)]);
      const landmarks = elements('#krds-header,#header,header,[role=banner],main,[role=main]').filter(el => visible(el) &&
        !markedHidden(el) && !el.closest('article,aside,nav,footer') && !el.contains(initialBanner) &&
        !initialBanner.contains(el));
      const top = initialBanner.getBoundingClientRect().top + scrollY;
      const preceding = landmarks.find(el => el.getBoundingClientRect().top + scrollY + 2 < top);
      const below = landmarks.length > 0 && landmarks.every(el => el.getBoundingClientRect().top + scrollY > top + 2);
      add('MASTHEAD-POSITION', preceding ? 'FAIL' : below ? 'PASS' : 'REVIEW',
        preceding ? '공식 배너보다 위에 헤더 또는 본문 영역이 표시됩니다.'
          : below ? '공식 배너가 헤더·본문보다 위에 표시됩니다.' : '헤더·본문과 배너의 선후 위치를 확정하지 못했습니다.',
        [...(preceding ? [where(preceding)] : []), where(initialBanner)]);
    } else {
      add('MASTHEAD-TEXT', 'REVIEW', explicitBanner
        ? '배너 후보는 있으나 표준 문구를 확인하지 못했습니다. 문구·예외 적용 여부를 확인하세요.'
        : '공식 배너의 표준 문구를 찾지 못했습니다. 해당 기관·서비스의 필수 적용 여부를 확인하세요.',
        explicitBanner ? [where(explicitBanner)] : []);
      add('MASTHEAD-POSITION', 'REVIEW', '표시된 공식 배너를 식별하지 못해 상단 배치를 확인할 수 없습니다.');
    }
    const linkLabel = (el: Element) => {
      const references = (el.getAttribute('aria-labelledby') ?? '').trim().split(/\s+/)
        .map(id => document.getElementById(id)?.textContent?.trim()).filter(Boolean).join(' ');
      return references || el.getAttribute('aria-label')?.trim() || el.textContent?.trim() ||
        el.getAttribute('title')?.trim() || '';
    };
    const skipMarker = '#krds-skip-link,.krds-skip-link,.skip-link,#skip-link,.skip-nav,#skip-nav,.skip-navigation,#skipNavigation';
    const isSkipLink = (el: Element) => !!el.closest(skipMarker) ||
      /(?:본문|주메뉴|주메인메뉴|콘텐츠|컨텐츠)(?:으로|로)?(?:바로가기|건너뛰기|으로|로)|건너뛰기|skipto(?:main|content|navigation)/i
        .test(linkLabel(el).replace(/\s+/g, ''));
    const localFragment = (el: Element) => {
      const href = el.getAttribute('href');
      if (!href) return null;
      try {
        const url = new URL(href, document.baseURI);
        const fragment = url.hash.slice(1);
        url.hash = '';
        const current = new URL(location.href);
        current.hash = '';
        if (!fragment || url.href !== current.href) return null;
        return decodeURIComponent(fragment);
      } catch {
        return null;
      }
    };
    const destination = (el: Element) => {
      const id = localFragment(el);
      return id ? document.getElementById(id) ??
        Array.from(document.getElementsByName(id)).find(element => element.matches('a[name]')) ?? null : null;
    };
    const controlsOnPage = elements('a[href],a[role=link],button,[role=link]');
    const skipLinks = controlsOnPage.filter(isSkipLink);
    const canFocus = (el: Element) => visible(el) && !markedHidden(el) &&
      (el as HTMLElement).tabIndex >= 0 && !el.matches('[disabled]');
    const placedSkip = (link: Element, banner: Element) =>
      link.matches('a[href]') && beforeBanner(link, banner) && canFocus(link) && !!linkLabel(link);
    if (!banners.length) {
      const bannerSummary = elements(mastheadMarker).length
        ? '공식 배너 후보는 있으나 현재 화면에서 표준 문구를 확인할 수 없습니다.'
        : '공식 배너 확인 불가. 기관 유형에 따른 적용 여부를 확인하세요.';
      add('MASTHEAD-SKIP', 'REVIEW', skipLinks.length ? `건너뛰기 링크 발견. ${bannerSummary}` : bannerSummary);
    } else {
      const unresolved = banners.filter(banner => !skipLinks.some(link => placedSkip(link, banner)));
      const uncertain = (banner: Element) => controlsOnPage.some(link => {
        if (!beforeBanner(link, banner) || !canFocus(link)) return false;
        if (isSkipLink(link)) return !link.matches('a[href]');
        const target = destination(link);
        return !!target && afterBanner(target, banner);
      });
      const failure = unresolved.find(banner => !uncertain(banner));
      const firstSkip = skipLinks.find(link => banners.some(banner => placedSkip(link, banner)));
      const focusBeforeSkip = firstSkip && elements(
        'a[href],area[href],button,input:not([type=hidden]),select,textarea,summary,iframe,[tabindex],[contenteditable=true],audio[controls],video[controls]'
      ).some(el => el !== firstSkip && canFocus(el) &&
        (earlier(el, firstSkip) || (el as HTMLElement).tabIndex > 0));

      if (failure) {
        const before = skipLinks.find(link => beforeBanner(link, failure));
        const summary = before
          ? '공식 배너 앞에 이동 요소는 있으나 초점을 받을 수 있는 이름 있는 링크가 아닙니다.'
          : skipLinks.length
            ? '공식 배너 확인. 건너뛰기 링크가 배너 안이나 뒤에만 있습니다.'
            : '공식 배너 확인. 건너뛰기 링크를 찾지 못했습니다.';
        const hiddenLink = skipLinks.find(link => beforeBanner(link, failure) && link.matches('a[href]') &&
          (!visible(link) || markedHidden(link)));
        add('MASTHEAD-SKIP', hiddenLink ? 'REVIEW' : 'FAIL', hiddenLink
          ? '배너 앞 링크가 HTML에 있지만 이 화면에서 숨겨져 있습니다. 실제 접근 가능 여부 확인 필요.'
          : summary, hiddenLink ? [where(failure), where(hiddenLink)] : [where(failure)]);
      } else if (unresolved.length) {
        add('MASTHEAD-SKIP', 'REVIEW', '배너 앞 이동 요소의 역할을 정적 화면에서 확정할 수 없습니다.');
      } else if (focusBeforeSkip) {
        add('MASTHEAD-SKIP', 'REVIEW', '배너 앞 링크를 확인했습니다. 다른 조작 요소가 먼저 탐색되는지 확인이 필요합니다.');
      } else {
        add('MASTHEAD-SKIP', 'PASS', '공식 배너 앞에 건너뛰기 링크가 제공되어 있습니다.',
          [where(banners[0]), ...(firstSkip ? [where(firstSkip)] : [])]);
      }
    }

    const renderedSkipLinks = skipLinks.filter(canFocus);
    const mainSkip = renderedSkipLinks.find(link =>
      /본문|콘텐츠|컨텐츠|skip\s*to\s*(?:main|content)/i.test(linkLabel(link)));
    const selected = mainSkip instanceof HTMLAnchorElement ? mainSkip : undefined;
    const targetId = selected ? localFragment(selected) : null;
    const target = selected ? destination(selected) : null;
    const mainLandmark = target?.closest('main:not([role]),[role=main]');
    const mainArea = mainLandmark ?? target?.closest('#main,#content,#contents,#main-content,#mainContent,#cms-content,#colgroup');
    const otherArea = target?.closest('#gnb,#lnb,[role=menu],[role=menubar]') ?? (!mainLandmark &&
      target?.closest('nav,[role=navigation],header,[role=banner],aside,[role=complementary],footer,[role=contentinfo]'));
    const allAnchors = elements('a[href]');
    const uniqueMain = target && target.id === targetId && mainArea && !otherArea && visible(target) && !markedHidden(target) &&
        elements('[id]').filter(el => el.id === targetId).length === 1;
    const skipProbe = selected && targetId && (!target || uniqueMain) &&
        !selected.hasAttribute('download') &&
        ['', '_self'].includes((selected.target || document.querySelector('base[target]')?.getAttribute('target') || '').toLowerCase())
      ? { anchorIndex: allAnchors.indexOf(selected), href: selected.getAttribute('href')!, targetId, missingTarget: !target }
      : undefined;
    const primaryMissing = selected && targetId && !target ? selected : null;
    const missingTarget = renderedSkipLinks.find(link => localFragment(link) && !destination(link));
    if (otherArea && selected) {
      add('SKIP-TARGET', 'FAIL', `본문 바로가기가 본문 대신 ${where(otherArea)} 영역을 가리킵니다.`, [where(selected)]);
    } else if (missingTarget) {
      const fragment = localFragment(missingTarget)!.replace(/[\s\p{Cc}]+/gu, ' ').slice(0, 75);
      add('SKIP-TARGET', 'REVIEW', `이동 대상 #${fragment} 확인 불가.`, [where(missingTarget)]);
    } else if (renderedSkipLinks.length) {
      const allTargets = renderedSkipLinks.every(link => destination(link));
      add('SKIP-TARGET', allTargets ? 'PASS' : 'REVIEW', allTargets
        ? `이동 대상 확인 · 링크 ${renderedSkipLinks.length}개${targetId ? ` · 본문 #${targetId.slice(0, 75)}` : ''}.`
        : '정적 HTML만으로 일부 이동 대상을 확인할 수 없습니다.');
    } else if (skipLinks.length) {
      add('SKIP-TARGET', 'REVIEW', '건너뛰기 링크가 HTML에 있지만 이 화면에서 숨겨져 있습니다.');
    } else {
      add('SKIP-TARGET', 'NA', '현재 화면에서 건너뛰기 링크가 발견되지 않았습니다.');
    }
    if (otherArea && selected) {
      add('SKIP-DESTINATION', 'FAIL', `본문 바로가기의 연결 대상이 본문이 아닌 ${where(otherArea)} 영역입니다.`, [where(selected)]);
    } else {
      add('SKIP-DESTINATION', skipLinks.length ? 'REVIEW' : 'NA', primaryMissing
        ? '본문 바로가기의 링크가 가리키는 요소가 현재 문서에 없습니다. 스크립트 이동 여부를 확인하세요.'
        : target && !mainArea ? '연결 대상은 찾았으나 본문 영역인지 확정할 수 없습니다.'
        : skipLinks.length ? '이 화면에서 자동으로 실행할 수 있는 본문 바로가기 링크를 확인하지 못했습니다.'
        : '현재 화면에서 건너뛰기 링크가 발견되지 않았습니다.');
    }

    const tabs = elements('[role=tab],[role=tablist] :is(button,a[href],[role=button]),.krds-tab-area .btn-tab')
      .filter(el => el.matches('[role=tab],.krds-tab-area .btn-tab,[aria-selected]') ||
        /^(선택됨|현재 탭|selected|current tab)$/i.test(el.getAttribute('title')?.trim() ?? '') ||
        !!destination(el)?.matches('[role=tabpanel],.tab-conts') ||
        !!document.getElementById(el.getAttribute('aria-controls') ?? '')?.matches('[role=tabpanel],.tab-conts'))
      .filter(el => visible(el) && !markedHidden(el))
      .filter(el => el.matches('[role=tab]') || !el.parentElement?.closest('[role=tab]'));
    const lists = elements('[role=tablist],.krds-tab-area .tab').filter(el => visible(el) && !markedHidden(el));
    const groups = new Map<Element | null, Element[]>();
    for (const list of lists.filter(el => !el.querySelector('[role=tablist]'))) groups.set(list, []);
    for (const tab of tabs) {
      const group = tab.closest('[role=tablist],.krds-tab-area .tab');
      const siblings = groups.get(group) ?? [];
      siblings.push(tab);
      groups.set(group, siblings);
    }
    const idCount = new Map<string, number>();
    for (const el of elements('[id]')) idCount.set(el.id, (idCount.get(el.id) ?? 0) + 1);
    const tabIssues = tabs.flatMap(tab => {
      const panelId = tab.getAttribute('aria-controls')?.trim() ?? '';
      const panel = document.getElementById(panelId);
      const missing = [
        !tab.matches('[role=tab]') && '탭 역할',
        !tab.closest('[role=tablist]') && '탭 목록 역할',
        idCount.get(tab.id) !== 1 && '고유 탭 ID',
        (!panel || idCount.get(panelId) !== 1) && '패널 연결',
        panel && !panel.matches('[role=tabpanel]') && '패널 역할',
        panel && !panel.getAttribute('aria-labelledby')?.split(/\s+/).includes(tab.id) && '패널 이름 연결'
      ].filter(Boolean);
      return missing.length ? [`${where(tab)}: ${missing.join('·')} 확인 실패`] : [];
    });
    const unresolvedLists = [...groups].some(([, group]) => !group.length);
    add('TAB-RELATION', tabIssues.length ? 'FAIL' : unresolvedLists ? 'REVIEW' : tabs.length ? 'PASS' : 'NA',
      tabIssues.length ? `${tabIssues.length}개: ${tabIssues[0]}.` :
        unresolvedLists ? '탭 목록은 있으나 탭 조작부를 식별할 수 없습니다.' :
        tabs.length ? `탭 ${tabs.length}개의 역할과 양방향 패널 연결을 확인했습니다.` : '현재 문서에서 탭을 식별하지 못했습니다.',
      tabIssues);

    const noState: Element[] = [];
    let ambiguous = unresolvedLists;
    for (const [list, group] of groups) {
      if (!group.length) continue;
      const selected = group.filter(tab =>
        tab.getAttribute('aria-selected') === 'true' ||
        ['현재 탭', '선택됨'].includes(tab.getAttribute('title')?.trim() ?? '') ||
        elements('[title]', tab).some(el => ['현재 탭', '선택됨'].includes(el.getAttribute('title')?.trim() ?? ''))
      );
      if (selected.length === 1 &&
          (selected[0].textContent?.trim() || selected[0].getAttribute('aria-label')?.trim() ||
           selected[0].getAttribute('aria-labelledby')?.trim().split(/\s+/).some(id => document.getElementById(id)?.textContent?.trim()))) continue;
      const alternative = group.some(tab => tab.hasAttribute('title') ||
        /현재 탭|선택됨|selected|current tab/i.test(tab.textContent ?? '') ||
        tab.hasAttribute('aria-label') || tab.hasAttribute('aria-labelledby') || tab.hasAttribute('aria-current'));
      if (selected.length || alternative || !list) ambiguous = true;
      else noState.push(list);
    }
    add('TAB-STATE', noState.length ? 'FAIL' : ambiguous ? 'REVIEW' : tabs.length ? 'PASS' : 'NA',
      noState.length ? `선택 상태를 나타내는 표기를 찾지 못한 탭 목록 ${noState.length}개.` :
        ambiguous ? '상태 문구나 선택 탭을 정적 속성만으로 확정할 수 없습니다.' :
        tabs.length ? '식별한 탭 목록의 선택 표시를 확인했습니다.' : '현재 문서에서 탭을 식별하지 못했습니다.',
      noState.map(where));

    const headers = elements('.krds-accordion .accordion-header').filter(visible);
    const controls = headers.map(header => header.matches('.btn-accordion,button,[role=button]')
      ? header : header.querySelector('.btn-accordion,button,[role=button]'));
    const customAccordion = elements('.accordion,[data-accordion],.accordion-item').some(el =>
      visible(el) && !el.closest('.krds-accordion'));
    const badAccordion = controls.filter(el => el && !el.matches('button,[role=button]'));
    add('ACCORDION-ROLE', badAccordion.length ? 'FAIL' : (controls.includes(null) || customAccordion) ? 'REVIEW' : controls.length ? 'PASS' : 'NA',
      badAccordion.length ? '식별한 아코디언 헤더 조작부에 버튼 역할이 없습니다.' :
        (controls.includes(null) || customAccordion) ? '아코디언 후보가 있으나 헤더 조작부나 적용 역할을 확정하기 어렵습니다.' :
        controls.length ? '식별한 헤더 조작부에 버튼 역할이 있습니다.' : '현재 화면에서 식별 가능한 아코디언 후보가 없습니다.');

    const disclosures = elements('.krds-disclosure').filter(visible);
    const customDisclosure = elements('details,.disclosure,[data-disclosure]').some(el =>
      visible(el) && !el.closest('.krds-disclosure'));
    const triggers = disclosures.map(el => el.querySelector('.btn-conts-expand'));
    const missingState = triggers.filter(el => el &&
      !/^(true|false)$/.test(el.getAttribute('aria-expanded') ?? '') && !el.getAttribute('title')?.trim());
    const unclearState = customDisclosure || triggers.some(el => !el || (!/^(true|false)$/.test(el.getAttribute('aria-expanded') ?? '') &&
      !/펼치기|접기|확장됨|축소됨/.test(el.getAttribute('title') ?? '')));
    add('DISCLOSURE-STATE', missingState.length ? 'FAIL' : unclearState ? 'REVIEW' : disclosures.length ? 'PASS' : 'NA',
      missingState.length ? '키트 디스클로저 조작부에 문서에서 제시한 확장 상태 속성이 없습니다.' :
        unclearState ? '확장·축소 요소 후보가 있습니다. 상태가 보조기술에 전달되는지 확인이 필요합니다.' :
        disclosures.length ? '확장 상태 속성 또는 상태를 알리는 제목을 확인했습니다.' : '현재 화면에서 식별 가능한 디스클로저 후보가 없습니다.');

    const modalCandidates = elements('dialog,[role=dialog],[role=alertdialog],[aria-modal=true],.krds-modal,.modal,[data-modal]');
    const modals = modalCandidates.filter(el => visible(el) && !markedHidden(el));
    const closeButtons = modals.map(el => el.querySelector('.btn-close.close-modal,.btn-close:has(.ico-popup-close)'));
    const wrongOrder = closeButtons.filter(button => {
      if (!button) return false;
      const content = button.closest('.modal-content') ?? button.closest('dialog,[role=dialog],[role=alertdialog]');
      if (!content) return false;
      return elements('*', content).some(el => !button.contains(el) && !el.contains(button) &&
        !!(button.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        visible(el) && !markedHidden(el) && !el.closest('script,style,template') && (el.textContent?.trim() || el.matches('img,input,button,a[href]')));
    });
    add('MODAL-ORDER', wrongOrder.length ? 'FAIL' : closeButtons.includes(null) ? 'REVIEW' : modals.length ? 'PASS' : modalCandidates.length ? 'REVIEW' : 'NA',
      wrongOrder.length ? 'X 닫기 버튼 뒤에 다른 콘텐츠 요소가 남아 있습니다.' :
        closeButtons.includes(null) ? '모달은 있지만 X 아이콘 닫기 버튼을 식별하지 못했습니다.' :
        modals.length ? '식별한 X 닫기 버튼이 모달 콘텐츠의 마지막에 있습니다.' : modalCandidates.length ? '닫힌 모달 후보가 있습니다. 초기 화면에서는 내부 배치를 판정하지 않습니다.' : '현재 문서에서 모달 후보가 발견되지 않았습니다.');

    const carousels = elements('.krds-carousel,.swiper,.swiper-container,.carousel,.slick-slider,[data-carousel],[aria-roledescription=carousel]').filter(visible);
    add('CAROUSEL-STATIC', carousels.length ? 'REVIEW' : 'NA',
      carousels.length ? '캐러셀 후보에서 가려진 슬라이드의 접근 범위를 확인해야 합니다.' : '캐러셀 표식을 찾지 못했습니다.');
    const fontRoot = document.querySelector('main,[role=main],#content,#contents') ?? document.body;
    const textSamples = elements('p,li,dd,h1,h2,h3', fontRoot)
      .filter(el => visible(el) && !markedHidden(el) && !!el.textContent?.trim())
      .filter(el => !el.closest('nav,[role=tablist],header,footer,aside')).slice(0, 80);
    const families = textSamples.map(el => getComputedStyle(el).fontFamily.split(',')[0].trim().replace(/["']/g, ''));
    const normalFont = (name: string) => name.toLowerCase().replace(/[\s_-]+/g, '');
    const gov = families.filter(name => /^pretendardgov/.test(normalFont(name)));
    const govLoaded = Array.from(document.fonts).some(face =>
      face.status === 'loaded' && /^pretendardgov/.test(normalFont(face.family.replace(/["']/g, ''))));
    const observed = gov.length ? `Pretendard GOV 지정 ${gov.length}/${textSamples.length}곳${govLoaded ? ' · 웹폰트 로드 확인' : ''}`
      : families.length ? `본문·제목 표본: ${[...new Set(families)].slice(0, 2).join(', ')}` : '본문·제목 서체 표본을 찾지 못했습니다.';
    add('FONT-PROFILE', 'REVIEW', `${observed}. 기관 유형·적용 범위 확인 필요.`);
    const textFields = elements('input:is(:not([type]),[type=text],[type=email],[type=search],[type=tel],[type=url],[type=password],[type=number])')
      .filter(el => visible(el) && !el.matches(':disabled,[aria-disabled=true]'));

    type RGB = [number, number, number];
    const parseColor = (color: string): { rgb: RGB; alpha: number } | undefined => {
      const match = /^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/.exec(color);
      if (match) return { rgb: [Number(match[1]), Number(match[2]), Number(match[3])], alpha: Number(match[4] ?? 1) };
      return undefined;
    };
    const luminance = (color: RGB) => color.reduce((sum, channel, index) => {
      const s = channel / 255;
      return sum + [0.2126, 0.7152, 0.0722][index] * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
    }, 0);
    const composite = (front: { rgb: RGB; alpha: number }, back: RGB): RGB =>
      front.rgb.map((channel, index) => channel * front.alpha + back[index] * (1 - front.alpha)) as RGB;
    const textRects = (node: Text) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return Array.from(range.getClientRects()).filter(rect => rect.width > 0 && rect.height > 0);
    };
    const inViewport = (rect: DOMRect) => rect.right > 0 && rect.bottom > 0 &&
      rect.left < innerWidth && rect.top < innerHeight;
    const fullyInViewport = (rect: DOMRect) => rect.left >= 0 && rect.top >= 0 &&
      rect.right <= innerWidth && rect.bottom <= innerHeight;
    // Ancestor colors omit separate banner layers. Hit testing also skips pointer-events:none.
    // Treat geometric overlap as a reason to measure pixels, not as proof of the paint order.
    const paintedLayers = elements('body *').flatMap(layer => {
      const box = layer.getBoundingClientRect();
      if (!box.width || !box.height || !inViewport(box)) return [];
      const style = getComputedStyle(layer);
      if (style.visibility !== 'visible' || style.opacity === '0') return [];
      const paints = style.backgroundImage !== 'none' || parseColor(style.backgroundColor)?.alpha !== 0 ||
        style.boxShadow !== 'none' || style.backdropFilter !== 'none' ||
        layer.matches('img,svg,video,canvas,iframe,object,embed,input[type=image]');
      return paints ? [{layer, box}] : [];
    });
    function flatBackground(el: Element): RGB | undefined {
      const layers: { rgb: RGB; alpha: number }[] = [];
      let opaque = false;
      for (let ancestor: Element | null = el; ancestor; ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor);
        if (style.opacity !== '1' || style.filter !== 'none' || style.mixBlendMode !== 'normal' ||
            style.backdropFilter !== 'none' || style.clipPath !== 'none' || style.maskImage !== 'none' ||
            style.transform !== 'none' || style.scale !== 'none' || (style.zoom !== '1' && style.zoom !== 'normal') ||
            ['::before','::after'].some(pseudo => !['none','normal'].includes(getComputedStyle(ancestor!, pseudo).content))) return;
        if (!opaque && style.display !== 'contents') {
          if (style.backgroundImage !== 'none') return;
          const bg = parseColor(style.backgroundColor);
          if (!bg || (bg.alpha > 0 && style.backgroundClip !== 'border-box')) return;
          if (bg.alpha > 0) layers.push(bg);
          opaque = bg.alpha === 1;
        }
      }
      if (!opaque && getComputedStyle(document.documentElement).colorScheme.includes('dark')) return;
      return layers.reduceRight<RGB>((back, layer) => composite(layer, back), [255, 255, 255]);
    }
    const ratioOf = (first: RGB, second: RGB) => {
      const a = luminance(first);
      const b = luminance(second);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    function measure(el: Element, boxes: DOMRect[], textStyle: CSSStyleDeclaration): number | undefined {
      const fg = parseColor(textStyle.getPropertyValue('-webkit-text-fill-color') || textStyle.color);
      if (!fg || textStyle.textShadow !== 'none' || parseFloat(textStyle.webkitTextStrokeWidth) > 0 ||
          matchMedia('(forced-colors: active)').matches) return;
      const background = flatBackground(el);
      if (!background) return;
      for (const box of boxes) {
        if (paintedLayers.some(({layer, box: other}) =>
          other.left < box.right && other.right > box.left && other.top < box.bottom && other.bottom > box.top &&
          !layer.contains(el))) return;
        const left = Math.max(0, box.left);
        const right = Math.min(innerWidth, box.right);
        const top = Math.max(0, box.top);
        const bottom = Math.min(innerHeight, box.bottom);
        for (const fraction of [0.25, 0.5, 0.75]) {
          const hit = document.elementFromPoint(left + (right - left) * fraction, (top + bottom) / 2);
          if (hit !== el) return;
        }
      }
      return ratioOf(composite(fg, background), background);
    }
    const supportedInput = /^(text|search|email|url|tel|password|number)$/;
    const nonTextInput = /^(hidden|checkbox|radio|range|image|color)$/;
    const screen = visualViewport;
    const pixelPlan: PixelPlan = {
      viewport:{x:screen?.offsetLeft ?? 0,y:screen?.offsetTop ?? 0,
        width:screen?.width ?? innerWidth,height:screen?.height ?? innerHeight},
      coverage:[]
    };
    const pixelTarget = (el: Element, boxes: DOMRect[], style: CSSStyleDeclaration, threshold: number): PixelTarget | undefined => {
      const node = el.firstChild;
      const text = node?.textContent ?? '';
      const fill = style.getPropertyValue('-webkit-text-fill-color');
      const foreground = parseColor(fill || style.color);
      if (!(el instanceof HTMLElement) || el.childNodes.length !== 1 || node?.nodeType !== Node.TEXT_NODE ||
          !/\p{L}|\p{N}/u.test(text) || text.length > 1000 || !foreground || foreground.alpha <= 0 ||
          el.closest('[aria-hidden=true],[inert],.logo,[data-site-logo],canvas,iframe') ||
          style.textShadow !== 'none' || parseFloat(style.webkitTextStrokeWidth) > 0 ||
          style.textDecorationLine.includes('line-through') || style.backgroundClip.includes('text') ||
          matchMedia('(forced-colors: active)').matches) return;
      const vp = pixelPlan.viewport;
      if (!boxes.every(box => box.left >= vp.x && box.right <= vp.x + vp.width && box.top >= vp.y &&
          box.bottom <= vp.y + vp.height)) return;
      if (['::before','::after','::first-letter','::first-line'].some(pseudo => {
        const computed = getComputedStyle(el,pseudo);
        return !['none','normal'].includes(computed.content) || computed.webkitTextFillColor !== fill ||
          computed.fontSize !== style.fontSize || computed.fontWeight !== style.fontWeight;
      })) return;
      const parts: string[] = [];
      for (let parent: Element | null = el; parent && parent !== document.documentElement; parent = parent.parentElement) {
        const computed = getComputedStyle(parent);
        if (computed.opacity !== '1' || computed.filter !== 'none' || computed.mixBlendMode !== 'normal' ||
            computed.transform !== 'none' || computed.scale !== 'none' || computed.clipPath !== 'none' ||
            computed.maskImage !== 'none' || (computed.zoom !== '1' && computed.zoom !== 'normal')) return;
        const index = Array.prototype.indexOf.call(parent.parentElement?.children ?? [], parent);
        if (index < 0) return;
        parts.unshift(`:nth-child(${index+1})`);
      }
      const label = el.id ? where(el) : el.localName + (el.classList[0] ? '.' + el.classList[0].slice(0,35) : '');
      return {selector:':root > ' + parts.join(' > '),label,text,fill,foreground,threshold,
        boxes:boxes.map(box => ({left:box.left,top:box.top,right:box.right,bottom:box.bottom}))};
    };
    const contrast = (key: string, onlyBadge: boolean) => {
      const candidates = onlyBadge ? elements('.krds-badge').filter(visible) : [];
      const bad: string[] = [];
      const pixelTargets: PixelTarget[] = [];
      let pixelArea = 0;
      let measured = 0, unmeasured = 0, offscreen = 0;
      let limited = false;
      let lowest = Infinity;
      let worst: { ratio: number; threshold: number } | undefined;
      if (onlyBadge) unmeasured += candidates.filter(el => !el.textContent?.trim()).length;
      const record = (el: Element, boxes: DOMRect[], pseudo?: '::placeholder') => {
        if (!boxes.length) return;
        if (measured + unmeasured + offscreen >= 1500) { limited = true; return; }
        const viewportBoxes = boxes.filter(inViewport);
        if (boxes.some(rect => !fullyInViewport(rect))) offscreen++;
        if (!viewportBoxes.length) return;
        const style = getComputedStyle(el, pseudo);
        const ratio = measure(el, viewportBoxes, style);
        const size = parseFloat(style.fontSize);
        const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
        const threshold = onlyBadge || !large ? 4.5 : 3;
        if (ratio === undefined || style.opacity !== '1') {
          unmeasured++;
          if (!pseudo && !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && pixelTargets.length < 40) {
            const area = boxes.reduce((total, box) => total + box.width * box.height, 0);
            if (pixelArea + area <= 160_000) {
              const candidate = pixelTarget(el,boxes,style,threshold);
              if (candidate) { pixelTargets.push(candidate); pixelArea += area; }
            }
          }
          return;
        }
        measured++;
        lowest = Math.min(lowest, ratio);
        if (ratio + Number.EPSILON < threshold) {
          if (!worst || ratio / threshold < worst.ratio / worst.threshold) worst = { ratio, threshold };
          bad.push(`${where(el)} ${ratio.toFixed(3)}:1 / 기준 ${threshold}:1`);
        }
      };
      const tree = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = tree.nextNode(); node; node = tree.nextNode()) {
        const el = node.parentElement;
        if (!el || !node.textContent?.trim() || el.closest('script,style,noscript,template,svg,option,textarea,canvas,object,[disabled],[aria-disabled=true]') ||
            getComputedStyle(el).visibility !== 'visible' || el.closest('[hidden],[inert]') ||
            (onlyBadge && !el.closest('.krds-badge'))) continue;
        record(el, textRects(node as Text));
        if (limited) break;
      }
      if (!onlyBadge) {
        for (const el of elements('input,textarea')) {
          if (!visible(el) || el.matches(':disabled,[aria-disabled=true]')) continue;
          const control = el as HTMLInputElement | HTMLTextAreaElement;
          if (el instanceof HTMLInputElement && !supportedInput.test(el.type)) {
            if (!nonTextInput.test(el.type)) unmeasured++;
            continue;
          }
          if (control.value.trim()) record(el, [el.getBoundingClientRect()]);
          else if (control.matches(':placeholder-shown') && control.placeholder.trim()) {
            record(el, [el.getBoundingClientRect()], '::placeholder');
          }
        }
        unmeasured += elements('iframe,canvas,svg text,object,embed,select')
          .filter(el => visible(el) && !el.matches(':disabled,[aria-disabled=true]')).length;
        if (elements('*').some(el => el.shadowRoot || (visible(el) && ['::before','::after'].some(pseudo =>
          /^["']\s*[^"']+/.test(getComputedStyle(el, pseudo).content))))) unmeasured++;
      }
      const review = Boolean(unmeasured || offscreen || limited);
      const counts = `측정 ${measured}곳(준수 ${measured - bad.length}, 미준수 ${bad.length})`;
      const evidenceText = worst ? `${worst.ratio.toFixed(3)}:1 / 기준 ${worst.threshold}:1 미달 · ` :
        measured ? `최저 ${lowest.toFixed(3)}:1 · ` : '';
      const limits = [
        unmeasured ? `복합 배경·겹침 등 미측정 ${unmeasured}곳` : '',
        offscreen ? `초기 화면 밖 일부 또는 전체 ${offscreen}곳` : '',
        limited ? '측정 한도 초과' : ''
      ].filter(Boolean).join(', ');
      const minimum = onlyBadge ? '최소 4.5:1.' : '최소 일반 4.5:1, 큰 글자 3:1.';
      add(key, bad.length ? 'FAIL' : review ? 'REVIEW' : measured ? 'PASS' : 'NA',
        measured || review ? `${evidenceText}${counts}${review ? ` · 검토: ${limits}` : ''}. ${minimum}` :
          '현재 문서에서 명도 대비를 확인할 표시 텍스트가 없습니다.', bad);
      pixelPlan.coverage.push({ruleId:'KRDS-'+key,targets:pixelTargets,measured,failed:bad.length,
        lowest:Number.isFinite(lowest) ? lowest : null,unmeasured,offscreen,limited});
    };
    const borderContrast = (key: string, controls: Element[], singular: string) => {
      const borderRatios: { el: Element; ratio: number }[] = [];
      for (const el of controls.slice(0, 100)) {
        const style = getComputedStyle(el);
        const parent = el.parentElement;
        const box = el.getBoundingClientRect();
        if (!parent || style.appearance !== 'none' || style.boxShadow !== 'none' || style.outlineStyle !== 'none' ||
            !fullyInViewport(box) || matchMedia('(forced-colors: active)').matches) continue;
        const sides = ['top','right','bottom','left'];
        const fill = parseColor(style.backgroundColor);
        if ((!fill || fill.alpha === 0) && sides.every(side => !parseFloat(style.getPropertyValue('border-' + side + '-width')))) continue;
        const inside = flatBackground(el);
        const outside = flatBackground(parent);
        if (!inside || !outside) continue;
        const middleX = (box.left + box.right) / 2;
        const middleY = (box.top + box.bottom) / 2;
        const samples = [[middleX, box.top - 1], [box.right + 1, middleY], [middleX, box.bottom + 1], [box.left - 1, middleY]];
        if (document.elementFromPoint(middleX, middleY) !== el ||
            !samples.every(([x, y]) => {
              const hit = document.elementFromPoint(x, y);
              return hit && (hit === parent || hit.contains(parent));
            })) continue;
        const borders = sides.map(side => {
          const width = parseFloat(style.getPropertyValue('border-' + side + '-width'));
          if (!width) return 1;
          if (style.getPropertyValue('border-' + side + '-style') !== 'solid' || width < 1) return undefined;
          const color = parseColor(style.getPropertyValue('border-' + side + '-color'));
          return color?.alpha === 1 ? ratioOf(color.rgb, outside) : undefined;
        });
        const fillRatio = ratioOf(inside, outside);
        const knownBorders = borders.filter((value): value is number => value !== undefined);
        if (fillRatio < 3 && (knownBorders.length !== borders.length ||
            (knownBorders.some(ratio => ratio >= 3) && knownBorders.some(ratio => ratio < 3)))) continue;
        borderRatios.push({el, ratio: Math.max(fillRatio, Math.min(...borders.map(value => value ?? 1)))});
      }
      const belowBorder = borderRatios.filter(row => row.ratio < 3);
      const borderUnknown = controls.length - borderRatios.length;
      const borderMinimum = borderRatios.length ? Math.min(...borderRatios.map(row => row.ratio)).toFixed(3) + ':1' : '';
      add(key, belowBorder.length ? 'FAIL' : borderUnknown ? 'REVIEW' : borderRatios.length ? 'PASS' : 'NA',
        !controls.length ? `표시된 ${singular}가 없습니다.`
          : `${borderMinimum ? `최저 ${borderMinimum} / 권장 3:1. ` : ''}측정 ${borderRatios.length}개, 미측정 ${borderUnknown}개.` +
            (borderUnknown ? ' 바깥 감싸기 요소·기본 스타일·복합 배경 또는 화면 밖은 별도 확인.' : ''),
        belowBorder.map(row => `${where(row.el)} ${row.ratio.toFixed(3)}:1`));
    };
    borderContrast('INPUT-BORDER', textFields, '한 줄 텍스트 입력 필드');
    borderContrast('TEXTAREA-BORDER', elements('textarea').filter(el =>
      visible(el) && !el.matches(':disabled,[aria-disabled=true]')), '텍스트 영역');

    const highContrast = [document.body, document.documentElement].some(el =>
      el.matches('[data-krds-mode=high-contrast],[data-krds-mode=high-contrast-dark],[data-krds-mode=highContrast]'));
    if (highContrast) add('TEXT-CONTRAST', 'REVIEW', '일반 모드와 다른 화면 설정이 감지되어 선명한 화면 모드의 별도 기준을 확인해야 합니다.');
    else contrast('TEXT-CONTRAST', false);
    contrast('BADGE-CONTRAST', true);
    return {findings, skipProbe,pixelPlan,locationHints};
  });
}
