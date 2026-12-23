import type { Page } from 'playwright';
import type { Finding, FindingLocation } from './types.js';

export type LocationHint = {ruleId:string; evidence:string; selectors:string[]};

export async function locateFindings(page: Page, findings: Finding[], nameTargets: Record<string,string>, hints: LocationHint[] = []) {
  const candidates = findings.filter(row => ['FAIL','REVIEW'].includes(row.status) && row.evidence?.length && !row.locations?.length);
  if (!candidates.length) return [];
  const result = await page.evaluate(({rows,nameTargets,hints}) => {
    const clean = (value: string | null | undefined) => (value ?? '').replace(/\s+/g,' ').trim();
    const visible = (el: Element) => el.checkVisibility({visibilityProperty:true,opacityProperty:true}) && !!el.getClientRects().length;
    const exact = (el: Element) => {
      const parts: string[] = [];
      for (let node: Element | null = el; node && node !== document.documentElement; node = node.parentElement) {
        if (node.id && document.querySelectorAll('#' + CSS.escape(node.id)).length === 1) {
          parts.unshift('#' + CSS.escape(node.id));
          return parts.join(' > ');
        }
        const index = Array.prototype.indexOf.call(node.parentElement?.children ?? [],node);
        if (index < 0) return '';
        parts.unshift(CSS.escape(node.localName) + ':nth-child(' + (index+1) + ')');
      }
      return [':root',...parts].join(' > ');
    };
    const select = (proof: string, ruleId: string): Element | undefined => {
      const ordinal = /^([\w-]+) \(유형 내 (\d+)번째\)$/.exec(proof);
      if (ordinal) {
        const selector = nameTargets[ruleId.replace(/^KRDS-/, '')];
        const element = selector && document.querySelectorAll(selector)[Number(ordinal[2])-1];
        return element && element.localName === ordinal[1] ? element : undefined;
      }
      const selector = proof.split(/\s+\d+(?:\.\d+)?:1(?=\s|$)/)[0].trim();
      if (!selector || selector.length > 700 || (selector.includes(' ') && !selector.includes('>'))) return;
      try {
        const matches = Array.from(document.querySelectorAll(selector)).filter(visible);
        if (matches.length === 1) return matches[0];
      } catch { /* A text-only evidence entry does not identify a DOM element. */ }
      const withId = /^([\w-]+)?#([^\s>]+)$/.exec(selector);
      if (!withId) return;
      const matches = Array.from(document.querySelectorAll('#' + CSS.escape(withId[2]))).filter(el => visible(el) &&
        (!withId[1] || el.localName === withId[1]));
      return matches.length === 1 ? matches[0] : undefined;
    };
    return rows.map(row => {
      const locations: FindingLocation[] = [];
      const prepared = (row.evidence ?? []).flatMap(proof => {
        const explicit = hints.find(hint => hint.ruleId === row.ruleId && hint.evidence === proof);
        if (explicit?.selectors.length) {
          return explicit.selectors.flatMap(selector => {
            const matches = document.querySelectorAll(selector);
            return matches.length === 1 ? [{proof,el:matches[0]}] : [];
          });
        }
        return [{proof,el:select(proof,row.ruleId)}];
      });
      for (const { proof, el } of prepared) {
        if (locations.length >= 5) break;
        if (!el || !visible(el)) continue;
        const selector = exact(el);
        if (!selector || locations.some(location => location.selector === selector)) continue;
        const sample = document.createElement(el.localName);
        for (const {name,value} of Array.from(el.attributes)) {
          if (/^(?:id|class|role|type|alt|title|tabindex|aria-[\w-]+)$/.test(name)) sample.setAttribute(name,value.slice(0,100));
        }
        const markup = sample.outerHTML.replace(new RegExp('</' + sample.localName + '>$'), '');
        locations.push({selector,evidence:proof,markup:markup.slice(0,320),
          tag:el.localName,id:el.id,text:clean((el as HTMLElement).innerText ?? el.textContent).slice(0,100)});
      }
      return {ruleId:row.ruleId,locations};
    });
  }, {rows:candidates.map(({ruleId,evidence}) => ({ruleId,evidence})),nameTargets,hints});
  const matched = new Map(result.map(({ruleId,locations}) => [ruleId,locations]));
  return candidates.flatMap(row => {
    const locations = matched.get(row.ruleId);
    return locations?.length ? [{...row,locations}] : [];
  });
}
