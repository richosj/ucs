import type { Page } from 'playwright';
import type { Finding, Status } from './types.js';
import { checkPagination } from './pagination.js';

export async function checkStructure(page: Page): Promise<Finding[]> {
  const pagination = checkPagination(page);
  const structure = page.evaluate(() => {
    const findings: Finding[] = [];
    const visible = (el: Element) => el.checkVisibility({visibilityProperty:true, opacityProperty:true}) &&
      !el.closest('[inert],[aria-hidden=true]');
    const query = (selector: string, root: ParentNode = document) => Array.from(root.querySelectorAll(selector));
    const shown = (selector: string, root: ParentNode = document) => query(selector, root).filter(visible);
    const plain = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
    const text = (el: Element | null | undefined) => plain(el?.textContent);
    const where = (el: Element) => {
      if (el.id) return el.localName + '#' + el.id.slice(0, 70);
      const path: string[] = [];
      for (let part: Element | null = el; part && part !== document.body && path.length < 3; part = part.parentElement) {
        if (part.id) { path.unshift(part.localName + '#' + part.id.slice(0, 40)); break; }
        const siblings = Array.from(part.parentElement?.children ?? []).filter(sibling => sibling.localName === part!.localName);
        path.unshift(part.localName + (siblings.length > 1 ? ':nth-of-type(' + (siblings.indexOf(part) + 1) + ')' : ''));
      }
      return path.join(' > ') || el.localName;
    };
    const ids = new Map<string, Element | null>();
    for (const el of query('[id]')) ids.set(el.id, ids.has(el.id) ? null : el);
    const label = (el: Element) => plain(el.getAttribute('aria-label')) ||
      plain((el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map(id => text(ids.get(id))).join(' '));
    type Outcome = 'PASS' | 'FAIL' | 'REVIEW';
    const check = (id: string, candidates: Element[], assess: (el: Element) => Outcome, explanation: string) => {
      const issues: Record<'FAIL' | 'REVIEW', string[]> = {FAIL:[], REVIEW:[]};
      for (const el of candidates) {
        const status = assess(el);
        if (status !== 'PASS') issues[status].push(where(el));
      }
      const {FAIL:bad, REVIEW:uncertain} = issues;
      const status: Status = bad.length ? 'FAIL' : uncertain.length ? 'REVIEW' : candidates.length ? 'PASS' : 'NA';
      findings.push({
        ruleId:'KRDS-' + id, count:1, status,
        summary:candidates.length
          ? `대상 ${candidates.length}곳 · 충족 ${candidates.length - bad.length - uncertain.length} · 미충족 ${bad.length} · 확인 필요 ${uncertain.length}. ${explanation}`
          : '현재 화면에서 이 조건에 해당하는 요소를 찾지 못했습니다.',
        evidence:[...bad, ...uncertain].slice(0, 5),
        observations:{candidates:candidates.length, passed:candidates.length - bad.length - uncertain.length, failed:bad.length, review:uncertain.length}
      });
    };
    const result = (ok: unknown): Outcome => ok ? 'PASS' : 'FAIL';
    const button = (el: Element) => el.matches('button,[role=button],input[type=button],details > summary:first-of-type');
    const nav = 'nav:not([role]),[role=navigation]';
    const footer = 'body footer:not([role]):not(article footer,aside footer,main footer,nav footer,section footer),[role=contentinfo]';
    const header = 'body header:not(article header,aside header,main header,nav header,section header),[role=banner],#krds-header,#header,.site-header';
    const footers = shown(footer + ',#krds-footer,.krds-footer,#footer,.site-footer,[data-site-footer]');
    check('FOOTER-LANDMARK', footers, el => result(el.closest(footer)), '사이트 푸터의 랜드마크 역할을 확인했습니다.');
    check('IDENTIFIER-FOOTER', shown('.krds-identifier,[data-krds-identifier]'), el => result(el.closest(footer)),
      '식별자가 푸터에 포함되는지 확인했습니다.');
    const logos = (selector: string) => shown('img').filter(el => el.closest(selector) &&
      el.closest('.logo,.header-logo,.footer-logo,.site-logo,[data-site-logo]'));
    const logoName = (el: Element) => !el.matches('[role=none],[role=presentation]') &&
      (label(el) || plain(el.getAttribute('alt'))) ? 'PASS' : 'REVIEW';
    check('HEADER-LOGO-ALT', logos(header), logoName, '식별된 이미지 로고의 대체 텍스트를 확인했습니다.');
    check('FOOTER-LOGO-ALT', logos(footer + ',#krds-footer,.krds-footer,#footer,.site-footer'), logoName,
      '식별된 이미지 로고의 대체 텍스트를 확인했습니다.');

    const outer = (els: Element[]) => els.filter(el => !els.some(other => other !== el && other.contains(el)));
    const mainMenu = outer(shown('.krds-main-menu,#gnb,nav[aria-label="메인 메뉴"],nav[aria-label="주메뉴"]'));
    const sideMenu = outer(shown('.krds-side-navigation,nav[aria-label="사이드 메뉴"],[data-side-navigation]'));
    check('MAIN-NAV-LANDMARK', mainMenu, el => result(el.closest(nav)), '메인 메뉴의 탐색 영역 역할을 확인했습니다.');
    check('SIDE-NAV-LANDMARK', sideMenu, el => result(el.closest(nav)), '사이드 메뉴의 탐색 영역 역할을 확인했습니다.');
    const crumbs = outer(shown('.krds-breadcrumb-wrap,[data-breadcrumb],#breadcrumb,.breadcrumb').map(el => el.closest(nav) ?? el));
    check('BREADCRUMB-LABEL', crumbs, el => result(el.matches(nav) && label(el)),
      '이름 있는 탐색 영역인지 확인했습니다.');
    const ordered = (el: Element) => [el, ...query('ol', el)].some(list => list.matches('ol') &&
      Array.from(list.children).filter(item => item.matches('li')).length >= 2);
    check('BREADCRUMB-ORDER', crumbs, el => result(ordered(el)), '경로가 순서 있는 목록으로 표시되는지 확인했습니다.');
    const current = (el: Element) => /^(page|step|true)$/.test(el.getAttribute('aria-current') ?? '');
    const hasStateText = (el: Element, pattern: RegExp) => {
      if (pattern.test(label(el))) return true;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const parts: string[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement && visible(node.parentElement)) parts.push(node.textContent ?? '');
      }
      return pattern.test(plain(parts.join(' ')));
    };
    const selected = '.active,.current,.selected,[aria-current]:not([aria-current=false])';

    const minimum = matchMedia('(pointer: coarse)').matches ? 44 : 17;
    const linkBoxes = shown('a[href],[role=link]').filter(el => !el.matches('[aria-disabled=true]') &&
      /^(?:inline-)?(?:block|flex|grid)$/.test(getComputedStyle(el).display) &&
      !el.closest('#krds-skip-link,.krds-skip-link,#accessibility'));
    check('LINK-TARGET-SIZE', linkBoxes, el => {
      const bounds = el.getBoundingClientRect();
      if (bounds.left < 0 || bounds.right > innerWidth || bounds.top < 0 || bounds.bottom > innerHeight ||
          !el.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2))) {
        return 'REVIEW';
      }
      return result(bounds.width >= minimum && bounds.height >= minimum);
    }, `독립 링크의 클릭·터치 영역 권장 크기 ${minimum}×${minimum} CSS px를 확인했습니다.`);

    const sectionLinks = shown('.in-page-navigation-list a[href^="#"],[data-in-page-navigation] a[href^="#"]');
    check('INPAGE-LOCAL-TARGET', sectionLinks, el => {
      try { return ids.get(decodeURIComponent(el.getAttribute('href')!.slice(1))) ? 'PASS' : 'REVIEW'; }
      catch { return 'REVIEW'; }
    }, '같은 문서 안에서 유일한 대상 ID를 확인했습니다.');
    check('CRITICAL-LANDMARK', shown('.krds-critical-alerts,[data-critical-alert]'),
      el => result(el.matches('[role=banner]') || el.closest('.main-urgent-wrap[role=banner]')),
      '긴급 공지 섹션의 배너 역할을 확인했습니다.');
    check('DISCLOSURE-ROLE', shown('.krds-disclosure .btn-conts-expand,[data-disclosure-trigger]'),
      el => result(button(el)), '확장 조작부의 버튼 역할을 확인했습니다.');
    const accHeaders = shown('.krds-accordion .accordion-header,[data-accordion-header]');
    check('ACCORDION-HEADING', accHeaders, el => result(
      el.matches('h1,h2,h3,h4,h5,h6,[role=heading][aria-level]') ||
      el.querySelector('h1,h2,h3,h4,h5,h6,[role=heading][aria-level]') ||
      el.closest('h1,h2,h3,h4,h5,h6,[role=heading][aria-level]')
    ), '헤더에 제목 태그나 수준을 가진 제목 역할이 있는지 확인했습니다.');
    check('ACCORDION-STATE', accHeaders, el => {
      const control = button(el) ? el : el.querySelector('button,[role=button],summary');
      if (!control) return 'REVIEW';
      const pattern = /(?:펼치기|접기|축소됨|확장됨|접힌|펼쳐진|collapsed|expanded)/i;
      return result(/^(true|false)$/.test(control.getAttribute('aria-expanded') ?? '') ||
        pattern.test(control.getAttribute('title') ?? '') || hasStateText(control, pattern) || control.matches('details > summary:first-of-type'));
    }, '확장·축소를 전달할 수 있는 속성이나 상태 텍스트를 확인했습니다.');

    const tableRoot = 'table,[role=table],[role=grid],[role=treegrid]';
    const tables = shown(tableRoot).filter(el => !el.matches('[role=presentation],[role=none]') &&
      shown('tr,[role=row]', el).filter(row => row.closest(tableRoot) === el).length >= 2 &&
      shown('td,th,[role=cell],[role=gridcell]', el).filter(cell => cell.closest(tableRoot) === el).length >= 4);
    const tableHeaders = 'th:not([role]),[role=columnheader],[role=rowheader]';
    check('TABLE-STRUCTURE', tables, el => {
      const namedHeader = (cell: Element) => cell.matches(tableHeaders) && Boolean(text(cell) || label(cell));
      const rowHeader = (cell: Element) => cell.matches('th[scope=row],[role=rowheader]') && namedHeader(cell);
      const rows = shown('tr,[role=row]',el).filter(row => row.closest(tableRoot) === el);
      const cells = rows.map(row => shown(':scope > :is(td,th,[role=cell],[role=gridcell],[role=columnheader],[role=rowheader])',row));
      const headerRows = rows.filter(row => row.closest('thead')?.closest(tableRoot) === el);
      const dataTable = el.matches('[role=table],[role=grid],[role=treegrid]') || el.closest('.krds-table-wrap') ||
        headerRows.length || query('caption',el).some(caption => caption.closest(tableRoot) === el && text(caption));
      if (!cells.flat().some(namedHeader)) return dataTable ? 'FAIL' : 'REVIEW';
      if (el.matches('[role=grid],[role=treegrid]') || headerRows.length > 1 ||
          cells.some(row => row.length !== cells[0].length || row.some(cell =>
            cell.matches('[aria-rowspan],[aria-colspan],[scope=rowgroup],[scope=colgroup]') ||
            (cell instanceof HTMLTableCellElement && (cell.rowSpan !== 1 || cell.colSpan !== 1))))) return 'REVIEW';

      const first = cells[0];
      const body = cells.slice(1);
      const bodyHasRowHeaders = body.every(row => namedHeader(row[0]) &&
        (rowHeader(row[0]) || row[0].matches('th:not([scope]):not([role])')));
      if (headerRows.length && rows[0] !== headerRows[0]) return 'REVIEW';
      if (headerRows.length || first.some(cell => namedHeader(cell) && !rowHeader(cell)) &&
          !(bodyHasRowHeaders && first.slice(1).every(cell => !namedHeader(cell)))) {
        return result(first.every((cell,index) => namedHeader(cell) && !rowHeader(cell) ||
          (index === 0 && !text(cell) && !label(cell) && bodyHasRowHeaders)));
      }
      if (cells.every(row => rowHeader(row[0]) || (bodyHasRowHeaders && namedHeader(row[0]) &&
          row[0].matches('th:not([scope]):not([role])')))) return 'PASS';
      return 'REVIEW';
    }, '단순 데이터 표에서 각 열의 머리글 또는 각 행의 머리글을 확인합니다. 병합·다단 구조는 검토가 필요합니다.');
    // Native rowIndex/cellIndex correspond to the data grid only in an unmerged, rectangular table.
    const headerAxes = (table: Element) => {
      const axes = new Map<Element, '행' | '열'>();
      if (!(table instanceof HTMLTableElement) || table.matches('[role=grid],[role=treegrid]') ||
          (table.tHead?.rows.length ?? 0) > 1) return axes;
      const rows = Array.from(table.rows, row => Array.from(row.cells));
      if (rows.length < 2 || rows[0].length < 2 || rows.some(row => row.length !== rows[0].length || row.some(cell =>
        cell.rowSpan !== 1 || cell.colSpan !== 1 || !visible(cell) ||
        cell.matches('[aria-rowspan],[aria-colspan],[aria-colindex],[aria-rowindex],[scope=rowgroup],[scope=colgroup]')))) return axes;
      const columnHeadings = rows[0].slice(1).every(cell => cell.matches('th') &&
        !cell.matches('[scope=row],[role=rowheader]'));
      const body = columnHeadings ? rows.slice(1) : rows;
      if (body.some(row => row.slice(1).some(cell => cell.matches(tableHeaders)))) return axes;
      if (columnHeadings) {
        for (const cell of rows[0]) {
          if (cell.matches('th:not([scope=row]):not([role=rowheader])')) axes.set(cell, '열');
        }
      }
      for (const [first] of body) {
        if (first?.matches('th:not([scope=col]):not([role=columnheader])')) axes.set(first, '행');
      }
      return axes;
    };
    const references = new Map<Element, Outcome>();
    let firstFailure = '';
    for (const table of tables) {
      const cells = shown('td[headers],th[headers]', table).filter(cell => cell.closest(tableRoot) === table);
      if (!cells.length) continue;
      const axes = headerAxes(table);
      for (const cell of cells) {
        const tokens = plain(cell.getAttribute('headers')).split(' ').filter(Boolean);
        let failure = tokens.length ? '' : 'headers에 머리글 ID가 없습니다.';
        let uncertain = false;
        for (const id of tokens) {
          const target = ids.get(id);
          if (!target || target === cell || !target.matches(tableHeaders) || target.closest(tableRoot) !== table) {
            failure = `#${id.slice(0,50)} 참조가 같은 표의 유일한 머리글로 연결되지 않습니다.`;
            break;
          }
          const axis = axes.get(target);
          if (!axis || !hasStateText(target, /\S/) || !cell.matches('td') ||
              !(cell instanceof HTMLTableCellElement) || !(target instanceof HTMLTableCellElement) ||
              !(cell.parentElement instanceof HTMLTableRowElement) || !(target.parentElement instanceof HTMLTableRowElement)) {
            uncertain = true;
            continue;
          }
          const row = cell.parentElement.rowIndex;
          const expected = axis === '열' ? cell.cellIndex : row;
          const actual = axis === '열' ? target.cellIndex : target.parentElement.rowIndex;
          if (expected !== actual) {
            failure = `${row+1}행 ${cell.cellIndex+1}열에서 ${actual+1}${axis} 머리글(#${id.slice(0,50)})을 참조합니다.`;
            break;
          }
        }
        firstFailure ||= failure;
        references.set(cell, failure ? 'FAIL' : uncertain ? 'REVIEW' : 'PASS');
      }
    }
    check('TABLE-HEADER-REF', [...references.keys()], cell => references.get(cell)!,
      firstFailure || ([...references.values()].includes('REVIEW') ? '표의 복합 구조 또는 머리글 이름과 연결 방향을 확인해 주세요.'
        : '같은 표의 고유한 머리글 ID와 참조한 행·열 위치가 일치합니다.'));

    const groupLabel = (el: Element) => label(el) || text(el.querySelector(':scope > legend'));
    const radios = shown('input[type=radio],[role=radio]');
    const siblings = new Map<Element, Map<string, Element[]>>();
    for (const item of radios) {
      const owner = item instanceof HTMLInputElement ? item.form ?? document.body : item.closest('[role=radiogroup]');
      const name = item instanceof HTMLInputElement ? item.name : 'role=radiogroup';
      if (!owner || !name) continue;
      if (!siblings.has(owner)) siblings.set(owner, new Map());
      const groups = siblings.get(owner)!;
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name)!.push(item);
    }
    const radioGroups = Array.from(siblings.values()).flatMap(byName => Array.from(byName.values())).filter(group => group.length > 1);
    const radioContainers = new Map(radioGroups.map(group => [group[0], group]));
    const explicitRadio = shown('[role=radiogroup]').filter(el => radios.filter(item => item.closest('[role=radiogroup]') === el).length > 1);
    check('RADIO-GROUP-LABEL', [...radioContainers.keys(), ...explicitRadio.filter(el => !radioGroups.some(group =>
      group.every(item => item.closest('[role=radiogroup]') === el)))], el => {
      const group = radioContainers.get(el);
      if (!group) return result(groupLabel(el));
      const container = el.closest('fieldset,[role=radiogroup],[role=group]');
      return result(container && group.every(item => item.closest('fieldset,[role=radiogroup],[role=group]') === container) &&
        groupLabel(container));
    }, '같은 선택 그룹의 공통 이름이 각 옵션을 포괄하는지 확인했습니다.');
    const boxes = shown('input[type=checkbox]:not([role=switch]),[role=checkbox]');
    const checkboxGroups = shown('fieldset,[role=group]').filter(el => boxes.filter(box => box.closest('fieldset,[role=group]') === el).length > 1 &&
      !shown('input:not([type=checkbox],[type=hidden],[type=button],[type=submit]),select,textarea,[role=radio],[role=switch]', el).length);
    check('CHECKBOX-GROUP-LABEL', checkboxGroups, el => result(groupLabel(el)), '명시된 체크박스 그룹의 공통 이름을 확인했습니다.');

    const steps = outer(shown('.krds-step-wrap,[data-step-indicator]'));
    check('STEP-LIST', steps, el => result(ordered(el)), '진행 단계가 순서 있는 목록인지 확인했습니다.');
    check('STEP-CURRENT', steps, el => {
      const active = shown('li,[role=listitem]', el).filter(item => item.matches(selected) ||
        item.querySelector('[aria-current]:not([aria-current=false])'));
      const named = shown('li,[role=listitem]', el).filter(item => current(item) ||
        query('[aria-current]', item).some(current) || hasStateText(item, /(?:현재\s*단계|\bcurrent\s*step\b)/i));
      return named.length === 1 && (!active.length || (active.length === 1 && active[0] === named[0])) ? 'PASS'
        : active.length === 1 || named.length > 1 ? 'FAIL' : 'REVIEW';
    }, '현재 단계를 프로그램 정보나 텍스트로 구별할 수 있는지 확인했습니다.');
    check('SPINNER-LIVE', outer(shown('.krds-spinner,[data-loading-spinner]')), el => {
      const live = el.closest('[aria-live],[role=status],[role=alert]') ?? el.querySelector('[aria-live],[role=status],[role=alert]');
      if (!live) return 'REVIEW';
      return result(live.getAttribute('aria-live') === 'polite' ||
        (!live.hasAttribute('aria-live') && live.matches('[role=status]')));
    }, '라이브 영역 우선순위를 확인했습니다. 알림 내용과 시작·종료 전달은 검토 대상입니다.');
    return findings;
  });
  const [base, pages] = await Promise.all([structure,pagination]);
  return [...base,...pages];
}
