import axe from 'axe-core';
import type { Page } from 'playwright';
import type { Finding } from './types.js';

export async function crosscheckContrast(page: Page, finding: Finding): Promise<Finding> {
  if (finding.summary.includes('선명한 화면 모드')) return finding;
  await page.evaluate(axe.source);
  const checked = await page.evaluate(async () => {
    const engine = (window as Window & {axe?: typeof axe}).axe;
    if (!engine) throw new Error('axe-core unavailable');
    const assessment = await engine.run(document, {
      runOnly:['color-contrast'], iframes:false,
      resultTypes:['violations','incomplete','passes']
    });
    const problems: string[] = [];
    for (const node of assessment.violations.flatMap(rule => rule.nodes)) {
      const data = node.any.find(check => check.id === 'color-contrast')?.data as
        {contrastRatio?: unknown; expectedContrastRatio?: unknown} | undefined;
      const target = node.target.length === 1 && typeof node.target[0] === 'string' ? node.target[0] : null;
      if (!target || typeof data?.contrastRatio !== 'number' || !Number.isFinite(data.contrastRatio)) continue;
      const expected = parseFloat(String(data.expectedContrastRatio));
      if (![3,4.5].includes(expected) || data.contrastRatio >= expected) continue;
      const element = document.querySelector(target);
      if (!element || !element.checkVisibility({visibilityProperty:true, opacityProperty:true}) ||
          element.closest('[inert],[aria-hidden=true],[disabled],[aria-disabled=true]')) continue;
      problems.push(target.slice(0,95) + ' ' + data.contrastRatio + ':1 / 기준 ' + expected + ':1');
    }
    return {
      problems,
      passed:assessment.passes.reduce((count, rule) => count + rule.nodes.length, 0),
      pending:assessment.incomplete.reduce((count, rule) => count + rule.nodes.length, 0)
    };
  });
  if (!checked.passed && !checked.pending && !checked.problems.length) return finding;
  const extra = `axe 보조 측정 · 충족 ${checked.passed}곳, 미달 ${checked.problems.length}곳, 확인 필요 ${checked.pending}곳.`;
  const evidence = [...new Set([...(finding.evidence ?? []), ...checked.problems])].slice(0, 5);
  return {
    ...finding,
    status:checked.problems.length ? 'FAIL' : finding.status,
    summary:checked.problems.length && finding.status !== 'FAIL' ? `${checked.problems[0]} 미달. ${extra} ${finding.summary}`
      : `${finding.summary} ${extra}`,
    evidence
  };
}
