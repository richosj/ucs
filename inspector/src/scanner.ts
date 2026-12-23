import type { Browser, Response } from 'playwright';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { verifyTarget } from './target-check.js';
import { checkNames, inspectStatic, nameTargets } from './official-checks.js';
import { checkSkipNavigation } from './skip-navigation.js';
import { isolateInteractions } from './interaction-session.js';
import { checkComponentActions } from './component-actions.js';
import { checkReversibleActions, reversibleRules } from './reversible-actions.js';
import { checkButtonFocus } from './button-focus.js';
import { checkStructure } from './structural-checks.js';
import { crosscheckContrast } from './contrast-crosscheck.js';
import { applyPixelContrast, measurePixelContrast } from './pixel-contrast.js';
import { locateFindings, type LocationHint } from './finding-locations.js';
import { rules, RULESET_VERSION } from './rules.js';
import { DESKTOP_VIEWPORT, type Finding, type ScanReport, type UrlResult } from './types.js';
import { launchInspectionBrowser, type BrowserAccess } from './browser-network.js';

async function scanOne(browser: Browser, url: string): Promise<UrlResult> {
  const start = Date.now();
  const context = await browser.newContext({viewport:DESKTOP_VIEWPORT, locale:'ko-KR', serviceWorkers:'block'});
  let documentResponse: Response | undefined;
  let finalUrl: string | undefined;
  let title: string | undefined;
  try {
    const page = await context.newPage();
    page.on('response', response => {
      if (response.request().isNavigationRequest() && response.frame() === page.mainFrame()) {
        documentResponse = response;
      }
    });
    const loaded = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
    documentResponse = documentResponse ?? loaded ?? undefined;
    const validateResponse = () => {
      finalUrl = page.url();
      if (!documentResponse) throw new Error('대상 문서의 HTTP 응답을 확인하지 못했습니다.');
      if (!documentResponse.ok()) throw new Error(`페이지 응답 오류 (HTTP ${documentResponse.status()}).`);
      if (!/^(?:text\/html|application\/xhtml\+xml)(?:[;\s]|$)/i.test(documentResponse.headers()['content-type'] ?? '')) {
        throw new Error('검사할 수 있는 HTML 문서가 아닙니다.');
      }
    };
    validateResponse();
    await page.waitForLoadState('load', { timeout: 5000 }).catch(() => {});
    await page.evaluate(() => Promise.all([
      Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 1200))]).then(() => undefined),
      new Promise<void>(resolve => {
        let quiet: ReturnType<typeof setTimeout>;
        const finish = () => {
          observer.disconnect();
          clearTimeout(quiet);
          clearTimeout(deadline);
          resolve();
        };
        const reset = () => {
          clearTimeout(quiet);
          quiet = setTimeout(finish, 250);
        };
        const observer = new MutationObserver(reset);
        const deadline = setTimeout(finish, 1500);
        observer.observe(document.body ?? document.documentElement, { childList: true, subtree: true });
        reset();
      })
    ]));
    validateResponse();
    title = (await page.title()).trim();
    await verifyTarget(page, url);
    validateResponse();
    title = (await page.title()).trim() || await page.locator('main h1,[role=main] h1,h1').first()
      .textContent({timeout:250}).then(text => text?.trim() ?? '').catch(() => '');
    const measuredResponse = documentResponse;
    const initialScroll = await page.evaluate(() => ({x:scrollX,y:scrollY}));
    const [names, structure, additional] = await Promise.allSettled([checkNames(page), inspectStatic(page), checkStructure(page)]);
    if ([names, structure, additional].every(result => result.status === 'rejected')) {
      throw new Error('페이지의 검사 정보를 읽지 못했습니다.');
    }
    const findings = [
      ...(names.status === 'fulfilled' ? names.value : []),
      ...(structure.status === 'fulfilled' ? structure.value.findings : []),
      ...(additional.status === 'fulfilled' ? additional.value : [])
    ];
    const byId = new Map(findings.map(finding => [finding.ruleId, finding]));
    const pixelHints: LocationHint[] = [];
    if (structure.status === 'fulfilled') {
      const plan = structure.value.pixelPlan;
      const measured = await measurePixelContrast(page,plan).catch(() => new Map());
      for (const coverage of plan.coverage) {
        const finding = byId.get(coverage.ruleId);
        if (!finding) continue;
        const updated = applyPixelContrast(finding,coverage,measured);
        byId.set(coverage.ruleId,updated);
        coverage.targets.filter(target => measured.get(target)?.status === 'FAIL').slice(0,5).forEach((target,index) => {
          const evidence = updated.evidence?.[index];
          if (evidence) pixelHints.push({ruleId:finding.ruleId,evidence,selectors:[target.selector]});
        });
      }
    }
    const contrast = byId.get('KRDS-TEXT-CONTRAST');
    if (contrast) {
      const checked = await crosscheckContrast(page, contrast).catch(() => contrast);
      byId.set(contrast.ruleId, checked);
    }
    const hints = structure.status === 'fulfilled' ? structure.value.locationHints : [];
    for (const located of await locateFindings(page,[...byId.values()],nameTargets,[...pixelHints,...hints]).catch(() => [])) {
      byId.set(located.ruleId,located);
    }
    if (page.url() !== finalUrl || measuredResponse !== documentResponse) {
      throw new Error('측정 중 문서가 바뀌어 동일 화면의 검사 결과로 확정할 수 없습니다.');
    }
    const requests = await isolateInteractions(context).catch(() => undefined);
    if (requests && structure.status === 'fulfilled' && structure.value.skipProbe) {
      const keyboard = await checkSkipNavigation(page, structure.value.skipProbe, requests);
      byId.set(keyboard.ruleId, keyboard);
    }
    // A tab transition or an unclosed modal can replace the initial button population.
    const buttonFocus = await checkButtonFocus(page,initialScroll,Boolean(requests)).catch((): Finding => ({
      ruleId:'KRDS-BUTTON-FOCUS-VISIBLE',count:1,status:'ERROR',summary:'버튼의 초점 전후 화면을 읽지 못했습니다.'
    }));
    byId.set(buttonFocus.ruleId,buttonFocus);
    if (requests) {
      for (const action of await checkComponentActions(page, requests)) byId.set(action.ruleId, action);
      for (const action of await checkReversibleActions(page, requests)) byId.set(action.ruleId, action);
      const actionRows = [...byId.values()].filter(row => row.ruleId.endsWith('-ACTION') || row.ruleId === 'KRDS-SKIP-DESTINATION');
      for (const located of await locateFindings(page,actionRows,nameTargets).catch(() => [])) byId.set(located.ruleId,located);
    } else {
      for (const ruleId of ['KRDS-TAB-ACTION', 'KRDS-CAROUSEL-ACTION', ...reversibleRules]) {
        byId.set(ruleId, {ruleId, count:1, status:'REVIEW', summary:'안전한 실행 조건을 준비하지 못해 동작을 확인하지 않았습니다.'});
      }
    }
    if (names.status === 'fulfilled' && structure.status === 'fulfilled' && additional.status === 'fulfilled' &&
        (byId.size !== rules.length || rules.some(rule => !byId.has(rule.id)))) {
      throw new Error('규칙 목록과 판정 결과가 일치하지 않습니다.');
    }
    return {
      url, finalUrl, title, httpStatus: measuredResponse?.status(), scannedAt: new Date().toISOString(),
      durationMs: Date.now() - start, findings: rules.map(rule => byId.get(rule.id) ?? {
        ruleId: rule.id, status: 'ERROR', count: 1, summary: '이 항목의 검사 정보를 읽지 못했습니다.'
      })
    };
  } catch (error) {
    const message = error instanceof Error ? error.message.split('\n')[0] : String(error);
    return {
      url, finalUrl: finalUrl ?? documentResponse?.url(), title, httpStatus: documentResponse?.status(),
      scannedAt: new Date().toISOString(), durationMs: Date.now() - start, error: message,
      findings: rules.map(rule => ({
        ruleId: rule.id, status: 'ERROR', count: 1, summary: '페이지를 열거나 측정하지 못했습니다.'
      }))
    };
  } finally {
    await context.close();
  }
}

export async function scanUrls(urls: string[], projectName = '', access?: BrowserAccess): Promise<ScanReport> {
  const guide = createReadStream(new URL('../../public/krds/inspector/guides/krds-2025-08.pdf', import.meta.url), {signal:access?.signal});
  const hash = createHash('sha256');
  for await (const chunk of guide) hash.update(chunk);
  const guideSha256 = hash.digest('hex');
  const browser = await launchInspectionBrowser(access);
  try {
    const results: UrlResult[] = [];
    for (const url of urls) {
      access?.signal.throwIfAborted();
      results.push(await scanOne(browser,url));
    }
    access?.signal.throwIfAborted();
    const {width,height} = DESKTOP_VIEWPORT;
    return {
      projectName, id: crypto.randomUUID(), createdAt: new Date().toISOString(),
      scope: `PC ${width}×${height} 초기 화면`,
      rulesVersion: RULESET_VERSION, audit: {chromium: browser.version(), guideSha256, catalog: rules}, results
    };
  } finally {
    await browser.close();
  }
}
