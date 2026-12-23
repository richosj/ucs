import type { Page } from 'playwright';
import type { Finding } from './types.js';
import { locateFindings, type LocationHint } from './finding-locations.js';

export async function checkPagination(page: Page): Promise<Finding[]> {
  const {findings,hints} = await page.evaluate(() => {
    const navigation = 'nav:not([role]),[role=navigation]';
    const markers = '.krds-pagination,.pagination,.paging,.paginate,.pagenation,#pagination,#paging,[data-pagination]';
    const controls = 'a,button,[role=link],[role=button],.page-link,.page-number,.page-navi,.page-prev,.page-next,.current,.active,.selected,[aria-current]';
    const listItem = 'li:not([role]),[role=listitem]';
    const listRole = 'ul:not([role]),ol:not([role]),[role=list]';
    const pageLabel = /(?:페이지네이션|페이지\s*(?:이동|탐색|번호|목록)|pagination|page\s+navigation)/i;
    const currentLabel = /(?:현재\s*(?:페이지|화면)|현재\s*\d+\s*페이지|\bcurrent\s+page\b)/i;
    const normalize = (value: string | null | undefined) => (value ?? '').normalize('NFKC').replace(/\s+/g,' ').trim();
    const all = (selector: string, root: ParentNode = document) => Array.from(root.querySelectorAll(selector));
    const rendered = (el: Element) => el.checkVisibility({visibilityProperty:true,opacityProperty:true}) && !!el.getClientRects().length;
    const named = (el: Element) => normalize(el.getAttribute('aria-label')) ||
      normalize((el.getAttribute('aria-labelledby') ?? '').trim().split(/\s+/)
        .map(id => document.getElementById(id)?.textContent ?? '').join(' '));
    const text = (el: Element) => normalize(el.textContent);
    const pageNumber = (el: Element) => {
      for (const value of [text(el),named(el)]) {
        const stripped = value.replace(/[()[\]]/g,' ').replace(/현재|(?:페이지|화면)(?:로\s*이동)?|\b(?:current|page|go\s+to)\b/gi,'');
        const number = normalize(stripped);
        if (/^\d+$/.test(number)) return Number(number);
      }
    };
    const direction = (el: Element) => el.matches('.page-navi,.page-prev,.page-next,[rel=prev],[rel=next]') ||
      /^(?:(?:이전|다음|처음|마지막)(?:\s*(?:페이지|화면))?|(?:previous|next|first|last)(?:\s+page)?)$/i.test(named(el) || text(el));
    const explicit = [...new Set([...all(markers), ...all(navigation).filter(el => pageLabel.test(named(el)))])];
    const known = new Set(explicit);

    // Match one changing pagination parameter while preserving the rest of the listing URL.
    const linkSignature = (link: HTMLAnchorElement) => {
      let url: URL;
      try { url = new URL(link.href); } catch { return; }
      if (url.origin !== location.origin || url.hash || link.hasAttribute('download')) return;
      const offsetParameter = /^(?:offset|startindex|startrow|firstrecordindex)$/i;
      const parameter = [...url.searchParams.keys()].find(key => /^(?:page|pageindex|pagenum|pagerno|pageno|pagenumber|currentpage)$/i.test(key)) ??
        [...url.searchParams.keys()].find(key => offsetParameter.test(key));
      if (parameter && /^\d+$/.test(url.searchParams.get(parameter) ?? '')) {
        const value = Number(url.searchParams.get(parameter));
        if (!Number.isSafeInteger(value)) return;
        url.searchParams.delete(parameter);
        url.searchParams.sort();
        return {key:url.pathname + '?' + url.searchParams.toString() + '|' + parameter.toLowerCase(),value,offset:offsetParameter.test(parameter)};
      }
      const part = /^(.*\/(?:page|pages)\/)(\d+)\/?$/i.exec(url.pathname);
      if (part) return {key:part[1] + url.search,value:Number(part[2]),offset:false};
    };
    const groups = new Map<Element,Map<string,{offset:boolean; numbers:Map<number,number>}>>();
    for (const el of document.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      const number = pageNumber(el);
      if (number === undefined) continue;
      if (explicit.some(root => root.contains(el))) continue;
      const signature = linkSignature(el);
      if (!signature) continue;
      for (let parent = el.parentElement, depth = 0; parent && depth < 4 &&
           !parent.matches('body,main,[role=main],article,table'); parent = parent.parentElement, depth++) {
        if (!groups.has(parent)) groups.set(parent,new Map());
        const signatures = groups.get(parent)!;
        if (!signatures.has(signature.key)) signatures.set(signature.key,{offset:signature.offset,numbers:new Map()});
        signatures.get(signature.key)!.numbers.set(signature.value,number);
      }
    }
    for (const [root, signatures] of groups) {
      const matched = [...signatures.values()].some(({offset,numbers}) => {
        if (numbers.size < 2) return false;
        if (!offset) return true;
        if (numbers.size === 2 && !all(controls,root).some(direction)) return false;
        const ordered = [...numbers].sort((a,b) => a[0]-b[0]);
        const [[first,firstPage],[second,secondPage]] = ordered;
        const stride = (second-first)/(secondPage-firstPage);
        return Number.isSafeInteger(stride) && stride > 0 &&
          ordered.every(([start,page]) => start-first === (page-firstPage)*stride);
      });
      if (matched) known.add(root);
    }

    const roots = [...known];
    const candidates = roots.map(root => {
      const options = all(controls,root).filter(item => !roots.some(other =>
        other !== root && root.contains(other) && other.contains(item)));
      const leafOptions = options.filter(item => !options.some(other => other !== item && item.contains(other)));
      const visible = leafOptions.filter(rendered);
      const numbers = visible.flatMap(item => {
        const number = pageNumber(item);
        return number === undefined ? [] : [{item,number}];
      });
      return {root, visible, numbers, hasControls:leafOptions.length > 0};
    }).filter(candidate => candidate.hasControls);
    const visible = candidates.filter(candidate => candidate.visible.length > 0);
    const locator = (el: Element) => el.id ? el.localName+'#'+el.id.slice(0,60) :
      el.localName + [...el.classList].slice(0,2).map(value => '.'+value.slice(0,25)).join('');
    const hints: LocationHint[] = [];
    const selectorFor = (el: Element) => {
      const segments: string[] = [];
      for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
        const index = Array.prototype.indexOf.call(node.parentElement?.children ?? [],node);
        segments.unshift(CSS.escape(node.localName) + ':nth-child(' + (index+1) + ')');
      }
      return ['body',...segments].join(' > ');
    };
    type Verdict = {status:'PASS' | 'FAIL' | 'REVIEW'; detail:string; element?:Element};
    type Candidate = typeof visible[number];
    const decide = (id: string, applicable: Candidate[], check: (candidate: Candidate) => Verdict): Finding => {
      if (!applicable.length) {
        if (!visible.length && candidates.length) {
          return {ruleId:'KRDS-'+id,count:1,status:'REVIEW',summary:'페이지네이션 마크업을 찾았지만 현재 화면 크기에서는 숨겨져 있습니다.',
            evidence:candidates.map(item => locator(item.root)).slice(0,5)};
        }
        return {ruleId:'KRDS-'+id,count:1,status:'NA',summary:visible.length
          ? '페이지네이션을 찾았습니다. 현재 화면에 이 항목을 적용할 숫자 페이지 목록이 없습니다.'
          : '현재 문서에서 페이지네이션 후보를 찾지 못했습니다.'};
      }
      const results = applicable.map(candidate => ({candidate,...check(candidate)}));
      const failures = results.filter(row => row.status === 'FAIL');
      const pending = results.filter(row => row.status === 'REVIEW');
      const issues = [...failures,...pending];
      const first = issues[0] ?? results[0];
      const {numbers} = first.candidate;
      const recorded = (issues.length ? issues : results).slice(0,5);
      const proof = new Map<string,string[]>();
      for (const {candidate,element} of recorded) {
        const label = locator(candidate.root);
        proof.set(label,[...(proof.get(label) ?? []),selectorFor(element ?? candidate.root)]);
      }
      for (const [evidence,selectors] of proof) hints.push({ruleId:'KRDS-'+id,evidence,selectors});
      return {
        ruleId:'KRDS-'+id,count:1,status:first.status,
        summary:`페이지네이션 발견 ${visible.length}곳${numbers.length ? `(번호 ${numbers.length}개)` : ''}. ${first.detail}`,
        evidence:recorded.map(row => locator(row.candidate.root)),
        observations:{candidates:results.length,passed:results.length-issues.length,failed:failures.length,review:pending.length}
      };
    };
    const pass = (detail: string): Verdict => ({status:'PASS',detail});
    const fail = (detail: string, element?:Element): Verdict => ({status:'FAIL',detail,element});
    const review = (detail: string): Verdict => ({status:'REVIEW',detail});
    const unavailable = (candidate: Candidate) => candidate.root.closest('[inert]') ? review('현재 영역의 상호작용이 일시적으로 비활성화되어 있습니다.')
      : candidate.root.closest('[aria-hidden=true]') ? fail('페이지네이션 영역이 보이지만 aria-hidden으로 보조기술에서 숨겨져 있습니다.') : null;
    const numbered = visible.filter(candidate => candidate.numbers.length >= 2);
    const withCurrent = visible.filter(candidate => candidate.numbers.length > 0);
    const findings = [
      decide('PAGINATION-NAV',visible.filter(candidate => candidate.numbers.length || candidate.visible.some(direction)),candidate => {
        return unavailable(candidate) ?? (candidate.root.closest(navigation)
          ? pass('탐색 역할(nav 또는 role=navigation)이 있습니다.')
          : fail('탐색 역할(nav 또는 role=navigation)이 없습니다.'));
      }),
      decide('PAGINATION-LIST',numbered,candidate => {
        const excluded = unavailable(candidate);
        if (excluded) return excluded;
        const entries = candidate.numbers.map(({item}) => item.closest('[aria-hidden=true]') ? null : item.closest(listItem));
        const parents = entries.map(entry => {
          const list = entry?.closest(listRole);
          return list && (candidate.root.contains(list) || list.contains(candidate.root)) ? list : null;
        });
        return parents[0] && parents.every(parent => parent === parents[0]) && new Set(entries).size === entries.length
          ? pass('번호 항목에 목록과 목록 항목 역할이 있습니다.')
          : fail('번호 링크가 목록 항목(ul·li 등)으로 묶이지 않았습니다.');
      }),
      decide('PAGINATION-CURRENT',withCurrent,candidate => {
        const excluded = unavailable(candidate);
        if (excluded) return excluded;
        const itemWrapper = (item: Element) => {
          const wrapper = item.closest('li,.page-item,[role=listitem]');
          return wrapper && wrapper !== candidate.root && candidate.root.contains(wrapper) ? wrapper : item;
        };
        const marked = (el: Element) => el.matches('.active,.current,.selected,[aria-current]:not([aria-current=false])');
        const announced = (el: Element) => /^(?:true|page)$/i.test(el.getAttribute('aria-current') ?? '') ||
          currentLabel.test(named(el)) || currentLabel.test(normalize([el, ...all('*',el)].filter(part => !part.closest('[aria-hidden=true],[hidden]') &&
            part.checkVisibility({visibilityProperty:true})).flatMap(part => [...part.childNodes]
              .filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent)).join(' ')));
        const labeled = candidate.numbers.filter(({item}) => !item.closest('[aria-hidden=true]') &&
          (announced(item) || announced(itemWrapper(item))));
        const selected = candidate.numbers.filter(({item}) => marked(item) || marked(itemWrapper(item)));
        if (labeled.length === 1 && (!selected.length || (selected.length === 1 && selected[0] === labeled[0]))) {
          return pass(`현재 ${labeled[0].number}페이지 정보가 전달됩니다.`);
        }
        if (selected.length === 1 && !labeled.length) return fail(`현재 ${selected[0].number}페이지(${locator(selected[0].item)})에 현재 페이지 정보가 없습니다.`,selected[0].item);
        if (labeled.length > 1 || (selected.length === 1 && labeled.length === 1)) return fail('현재 페이지 표시가 중복되거나 서로 일치하지 않습니다.');
        return review('번호 링크는 있으나 현재 페이지를 하나로 확정하기 어렵습니다.');
      })
    ];
    return {findings,hints};
  });
  const locations = await locateFindings(page,findings,{},hints).catch(() => []);
  return findings.map(row => locations.find(item => item.ruleId === row.ruleId) ?? row);
}
