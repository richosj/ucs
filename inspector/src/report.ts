import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { rules, summarize, summarizeRequired, usesLegacySkipLevel } from './rules.js';
import type { Finding, Level, ReportOptions, RuleDefinition, ScanReport, Status, UrlResult } from './types.js';

const defaults: ReportOptions = { mode: 'combined', detailed: false };
const statusLabels: Record<Status, string> = {
  PASS: '준수', FAIL: '미준수', REVIEW: '검토 필요', NA: '해당 없음', ERROR: '검사 오류'
};
const levelLabels: Record<Level, string> = {
  required: '필수', recommended: '권장', review: '별도 검토'
};
const statuses = Object.keys(statusLabels) as Status[];
function reportRules(report: ScanReport) {
  return report.audit?.catalog ?? rules;
}
function guideGroup(rule: (typeof rules)[number]) {
  const [chapter, section] = rule.source.section.split(' / ');
  return chapter === '컴포넌트' && section ? `${chapter} · ${section}` : chapter;
}
function byGuidePage(a: RuleDefinition, b: RuleDefinition) {
  return (parseInt(a.source.pages ?? '', 10) || Infinity) - (parseInt(b.source.pages ?? '', 10) || Infinity);
}
const detailPageSize = 29;
const coverPageSize = 20;

function escapeHtml(value: unknown) {
  const codes: Record<string, string> = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  };
  return String(value ?? '').replace(/[&<>"']/g, character => codes[character]);
}

function link(url: string) {
  const value = escapeHtml(url);
  return /^https?:\/\//i.test(url) ? `<a href="${value}">${value}</a>` : value;
}

function percentage(value: number | null) {
  return value === null ? '-' : `${value}%`;
}

function countCells(findings: Finding[]) {
  const { counts } = summarize(findings);
  return statuses.map(status => `<td class="number ${status.toLowerCase()}">${counts[status]}</td>`).join('');
}

function countHeaders() {
  return statuses.map(status => `<th scope="col" class="number">${statusLabels[status]}</th>`).join('');
}

function pageLabel(result: UrlResult) {
  return result.title?.trim() || '페이지명 확인 불가';
}

function reportMetadata(report: ScanReport) {
  const sourceUrl = reportRules(report)[0]?.source.url;
  const scanDate = new Date(report.createdAt);
  const date = Number.isNaN(scanDate.getTime()) ? '-' : scanDate.toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' });
  return `<dl class="metadata">
      <div><dt>프로젝트</dt><dd><span class="project-name">${escapeHtml(report.projectName || '-')}</span></dd></div>
      <div><dt>검사 일자</dt><dd>${escapeHtml(date)}</dd></div>
      <div><dt>진단 기준</dt><dd>${sourceUrl ? `<a href="${escapeHtml(sourceUrl)}">KRDS 2025.08</a>` : 'KRDS 2025.08'}</dd></div>
      <div><dt>검사 화면</dt><dd>${escapeHtml(report.scope)}</dd></div>
    </dl>`;
}

function targetCover(report: ScanReport, results: UrlResult[], page: number, pages: number, origin: string) {
  const offset = (page-1) * coverPageSize;
  return `<section class="sheet target-cover">
    <header class="sheet-title">
      <div class="heading"><div class="scope-label">KRDS 진단 보고서</div><h1>검사 대상 목록</h1></div>
      <span class="page-number">${page} / ${pages}</span>
    </header>
    ${reportMetadata(report)}
    <p class="cover-total">검사 페이지 <strong>총 ${report.results.length}개</strong>${report.results.length > coverPageSize ? ` · ${offset+1}~${offset+results.length}번` : ''}</p>
    <table class="target-table" aria-label="검사 대상 페이지">
      <colgroup><col class="target-no"><col class="target-title"><col><col style="width:12%"></colgroup>
      <thead><tr><th scope="col">번호</th><th scope="col">페이지명</th><th scope="col">검사 URL</th><th scope="col">측정 상태</th></tr></thead>
      <tbody>${results.map((result, index) => `<tr>
        <td>${offset + index + 1}</td><th scope="row"><span class="cover-name">${escapeHtml(pageLabel(result))}</span></th>
        <td><span class="cover-url">${link(result.url)}</span></td>
        <td class="target-state">${result.error ? '<strong class="error-text">검사 실패</strong>' :
          result.findings.some(f => f.status === 'ERROR') ? '<strong class="error-text">일부 오류</strong>' :
          result.finalUrl && result.finalUrl !== result.url ? '주소 이동' : '측정 완료'}</td>
      </tr>`).join('')}</tbody>
    </table>
    ${origin}
    <footer>표의 URL을 누르면 요청한 주소가 열립니다. 측정 상태는 검사 수행 여부를 나타냅니다.<br>
      검사 번호 ${escapeHtml(report.id)} · 점검 규칙 ${escapeHtml(report.rulesVersion.split(' ').at(-1))}
      ${report.audit ? ' · Chromium ' + escapeHtml(report.audit.chromium) : ''}</footer>
  </section>`;
}

function summaryTable(all: Finding[], catalog: RuleDefinition[]) {
  const allRules = new Map(catalog.map(rule => [rule.id, rule]));
  const categories = [...new Set([...catalog].sort(byGuidePage).map(guideGroup))];
  return `<h2>KRDS 가이드라인 영역별 검사 결과</h2>
    <table class="counts summary">
      <thead><tr><th scope="col">원문 영역</th><th scope="col" class="number">항목 수</th>${countHeaders()}</tr></thead>
      <tbody>${categories.map(category => {
        const findings = all.filter(finding => {
          const rule = allRules.get(finding.ruleId);
          return rule && guideGroup(rule) === category;
        });
        const count = findings.reduce((total, finding) => total + finding.count, 0);
        return `<tr><th scope="row">${escapeHtml(category)}</th><td class="number">${count}</td>${countCells(findings)}</tr>`;
      }).join('')}</tbody>
      <tfoot><tr><th scope="row">합계</th><td class="number">${all.reduce((total, finding) => total + finding.count, 0)}</td>
        ${countCells(all)}</tr></tfoot>
    </table>`;
}

function sourceCell(rule: (typeof rules)[number]) {
  return `<td class="number source">${escapeHtml(rule.source.pages ?? '-')}${rule.source.pages ? '쪽' : ''}</td>`;
}

function priorities(report: ScanReport, results: UrlResult[]) {
  const items = reportRules(report).filter(rule => rule.level === 'required' &&
    !(rule.id === 'KRDS-SKIP-DESTINATION' && usesLegacySkipLevel(report.rulesVersion)));
  const affected = new Map<string,number[]>();
  for (const result of results) {
    const number = report.results.indexOf(result) + 1;
    for (const row of result.findings) {
      if (row.status !== 'FAIL' && row.status !== 'REVIEW') continue;
      const key = row.status + row.ruleId;
      const pages = affected.get(key) ?? [];
      pages.push(number);
      affected.set(key,pages);
    }
  }
  const rows = (['FAIL','REVIEW'] as const).flatMap(status => items
    .map(rule => ({status,rule,numbers:affected.get(status + rule.id) ?? []}))
    .filter(item => item.numbers.length)
    .sort((a,b) => b.numbers.length - a.numbers.length || byGuidePage(a.rule,b.rule)));
  if (!rows.length) return '';
  return `<h2>먼저 확인할 필수 항목 <small>미준수 우선 · 해당 주소 수 순 · 최대 4건</small></h2>
    <table class="priorities"><thead><tr><th style="width:15%">판정</th><th style="width:40%">진단 항목</th><th style="width:12%">근거</th><th>검사 대상 목록 번호</th></tr></thead>
      <tbody>${rows.slice(0,4).map(({status,rule,numbers}) => `<tr>
        <td class="${status.toLowerCase()}">${statusLabels[status]}</td><th scope="row">${escapeHtml(rule.title)}</th>
        ${sourceCell(rule)}<td>${numbers.slice(0,6).join(', ')}${numbers.length > 6 ? ' 외 ' + (numbers.length-6) + '개' : ''}</td>
      </tr>`).join('')}</tbody>
    </table>`;
}

function detailedResults(all: Finding[], aggregate: boolean, pageRules: RuleDefinition[], rulesVersion: string) {
  const byRule = new Map<string, Finding[]>();
  for (const finding of all) {
    const entries = byRule.get(finding.ruleId);
    if (entries) entries.push(finding);
    else byRule.set(finding.ruleId, [finding]);
  }
  const ruleColumns = '<th scope="col" class="rule">진단 항목</th><th scope="col" class="level">기준 구분</th><th scope="col" class="source number">근거</th>';
  const columns = ruleColumns + (aggregate
    ? countHeaders()
    : '<th scope="col" class="verdict">판정</th><th scope="col">판정 설명</th>');
  const rows = pageRules.map(rule => {
    const entries = byRule.get(rule.id) ?? [];
    const finding = entries[0];
    const actionCheck = rule.id === 'KRDS-SKIP-DESTINATION' || rule.id.endsWith('-ACTION');
    const locations = finding?.evidence?.filter(item => !finding.summary.includes(item)) ?? [];
    const evidence = actionCheck ? locations.find(item => item.includes('#')) ?? locations[0] : locations[0];
    const summary = finding?.summary ?? '기록 없음';
    const description = evidence && finding?.status === 'FAIL' ? `위치 ${evidence} · ${summary}`
      : evidence && actionCheck && finding?.status === 'PASS' ? `${summary} · 위치 ${evidence}` : summary;
    const targetCheck = ['KRDS-SKIP-TARGET','KRDS-INPAGE-LOCAL-TARGET'].includes(rule.id);
    const level = rule.id === 'KRDS-SKIP-DESTINATION' && usesLegacySkipLevel(rulesVersion) ? 'review' : rule.level;
    const separateCheck = level === 'review' && (actionCheck || targetCheck);
    const wrap = actionCheck || targetCheck || finding?.status === 'FAIL' || finding?.status === 'REVIEW';
    const verdict = targetCheck && finding?.status === 'PASS' ? '대상 확인' :
      actionCheck && separateCheck && finding?.status === 'PASS' ? '동작 확인' :
      actionCheck && separateCheck && finding?.status === 'FAIL' ? '동작 미충족' :
      finding ? statusLabels[finding.status] : '-';
    return `<tr><th scope="row" class="rule">${escapeHtml(rule.title)}</th><td class="level ${level}">${separateCheck ? '별도 확인' : levelLabels[level]}</td>${sourceCell(rule)}${aggregate
      ? countCells(entries)
      : `<td class="verdict ${finding?.status.toLowerCase() ?? ''}">${verdict}</td>
        <td><span class="reason${wrap ? ' reason-wrap' : ''}">${escapeHtml(description)}</span></td>`}</tr>`;
  }).join('');
  return `<table aria-label="판정 상세" class="counts detail ${aggregate ? 'aggregate' : 'per-url'}">
      <thead><tr>${columns}</tr></thead><tbody>${rows}</tbody>
    </table>`;
}

function sheet(report: ScanReport, results: UrlResult[], options: ReportOptions, page: number, pages: number, detail?: RuleDefinition[]) {
  const all = results.flatMap(result => result.findings);
  const outcome = summarizeRequired(all,report.rulesVersion,reportRules(report));
  const {PASS:passed,FAIL:failedRules,REVIEW:review,NA:na,ERROR:errors} = outcome.counts;
  const decided = passed + failedRules;
  const reportMode = options.mode === 'combined' ? '전체 URL 종합' : 'URL별 보고서';
  const failed = results.filter(result => result.error || result.findings.some(finding => finding.status === 'ERROR')).length;
  return `<section class="sheet">
    <header class="sheet-title">
      <div class="heading">
        <div class="scope-label">${reportMode}</div>
        <h1>KRDS 진단 ${detail ? '판정 상세' : '요약 보고서'}</h1>
      </div>
      <span class="page-number">${page} / ${pages}</span>
    </header>
    ${reportMetadata(report)}
    ${options.mode === 'per-url' && results[0] ? `<div class="targets">
      <p class="target-name">${escapeHtml(pageLabel(results[0]))}</p>
      <div class="single-url"><strong>검사 URL</strong> ${link(results[0].url)}</div>
      ${results[0].error ? '<span class="error-text">페이지 검사 실패</span>' : ''}
    </div>` : ''}
    ${detail ? detailedResults(all, results.length > 1, detail, report.rulesVersion) : `<dl class="metrics">
      <div><dt>검사 URL</dt><dd>${results.length}개</dd><small class="${failed ? 'error-text' : ''}">검사 오류 URL ${failed}개${failed ? (decided ? ' · 부분 집계' : ' · 확정 없음') : ''}</small></div>
      <div><dt>필수 확정 준수율</dt><dd>${percentage(outcome.complianceRate)}</dd><small>확정 ${decided}건 중 ${passed}건 준수</small></div>
      <div><dt>필수 확정 미준수율</dt><dd>${percentage(outcome.nonComplianceRate)}</dd><small>확정 ${decided}건 중 ${failedRules}건 미준수</small></div>
      <div><dt>필수 자동 확정률</dt><dd>${percentage(outcome.automationRate)}</dd><small>확정·검토 ${decided+review}건 중 ${decided}건 확정</small></div>
    </dl>
    <p class="required-counts"><strong>필수 판정 ${decided+review+na+errors}건</strong><span>확정 ${decided}건</span><span>검토 필요 ${review}건</span><span>해당 없음 ${na}건</span><span>검사 오류 ${errors}건</span></p>
    ${summaryTable(all,reportRules(report))}
    ${options.evidence ? priorities(report,results) : ''}`}
    ${detail ? `<footer>필수는 적용 조건에 해당할 때 요구되는 기준입니다. 요소 위치와 처음 화면 또는 대표 조작의 판정을 기록합니다. 점검 규칙 ${escapeHtml(report.rulesVersion.split(' ').at(-1))}.</footer>`
      : `<footer>KRDS 2025.08 조항을 기준으로 초기 화면의 구조·이름·글자 대비를 확인하고, 식별된 대표 조작을 실행합니다.<br>
      URL마다 규칙 하나가 한 건입니다. 준수율·미준수율은 필수 확정 판정에서, 자동 확정률은 필수 확정 및 검토 필요 건에서 계산합니다.<br>
      검토 필요는 근거·예외를 확인할 항목, 해당 없음은 초기 화면에서 대상을 찾지 못한 항목입니다.<br>
      별도 검수 범위는 모바일, 로그인 뒤 화면, 실제 보조기기, 서비스 과업, 문구의 적절성, 기관별 확장형 예외입니다. 점검 규칙 ${escapeHtml(report.rulesVersion.split(' ').at(-1))}.</footer>`}
  </section>`;
}

function evidenceRow(finding: Finding, rule: RuleDefinition | undefined, version: string) {
  const level = rule?.id === 'KRDS-SKIP-DESTINATION' && usesLegacySkipLevel(version) ? 'review' : rule?.level;
  const obs = finding.observations;
  const seen = obs ? `대상 ${obs.candidates} · 충족 ${obs.passed} · 미충족 ${obs.failed} · 확인 필요 ${obs.review}` : '';
  const proof = [...new Set([...(finding.evidence ?? []), ...(finding.locations ?? []).map(loc => loc.selector)])]
    .filter(value => !finding.summary.includes(value));
  const excerpt = (text: string, max: number) => escapeHtml(text.length > max ? text.slice(0, max) + '… (원본 JSON 참조)' : text);
  return `<article class="proof">
    <div class="proof-title"><strong class="${finding.status.toLowerCase()}">${statusLabels[finding.status]}</strong>
      <b>${escapeHtml(rule?.title ?? finding.ruleId)}</b>
      <span>${level ? levelLabels[level] : '구분 미기록'} · ${rule?.source.pages ? escapeHtml(rule.source.pages) + '쪽' : '근거 미기록'}</span>
    </div>
    ${rule ? `<p class="proof-source">${escapeHtml(rule.source.section)}</p>
      <p><b>적용</b> ${escapeHtml(rule.appliesWhen)}</p>
      <p><b>기준</b> ${escapeHtml(rule.method)}</p>` : ''}
    <p><b>관찰</b> ${excerpt(finding.summary,650)}</p>
    ${obs && !finding.summary.startsWith('대상 ') ? `<p>${seen}</p>` : ''}
    ${proof.length ? `<p class="proof-data"><b>기록</b> ${excerpt(proof.join(' · '),600)}</p>` : ''}
    ${rule?.limitations ? `<p class="proof-limit"><b>범위</b> ${escapeHtml(rule.limitations)}</p>` : ''}
  </article>`;
}

function evidenceSheet(report: ScanReport, result: UrlResult, index: number, page: number, pages: number) {
  const catalog = new Map(reportRules(report).map(rule => [rule.id, rule]));
  const time = new Date(result.scannedAt);
  const date = Number.isNaN(time.getTime()) ? '시각 미기록' :
    time.toLocaleString('ko-KR', {timeZone:'Asia/Seoul',hour12:false}) + ' KST';
  const {counts} = summarize(result.findings);
  const order = ['ERROR','FAIL','REVIEW','PASS'];
  const rows = result.findings.filter(f => f.status !== 'NA').sort((a,b) => order.indexOf(a.status) - order.indexOf(b.status));
  const url = result.finalUrl || result.url;
  return `<section class="sheet audit-sheet">
    <header class="sheet-title">
      <div class="heading"><div class="scope-label">검사 대상 ${index+1} · ${escapeHtml(date)} · ${result.durationMs}ms${result.httpStatus ? ' · HTTP ' + result.httpStatus : ''}</div>
        <h1>실사 근거표 <span>${escapeHtml(pageLabel(result))}</span></h1></div>
      <span class="page-number">${page} / ${pages}</span>
    </header>
    <div class="proof-meta">
      <div><b>${result.finalUrl ? '최종 주소' : '요청 주소'}</b> ${link(url)}</div>
      ${url !== result.url ? `<div><b>요청 주소</b> ${link(result.url)}</div>` : ''}
      <p>${statuses.map(status => statusLabels[status] + ' ' + counts[status]).join(' · ')} · 해당 없음은 건수만 표시</p>
      <p>검사 번호 ${escapeHtml(report.id)} · ${escapeHtml(report.scope)} · ${escapeHtml(report.rulesVersion.split(' ').at(-1))}</p>
    </div>
    ${result.error ? `<article class="proof error-text"><b>페이지 검사 실패</b><p>${escapeHtml(result.error)}</p>이 페이지의 오류는 비율 계산에서 제외했습니다.</article>`
      : rows.map(f => evidenceRow(f, catalog.get(f.ruleId), report.rulesVersion)).join('')}
  </section>`;
}

function auditOrigin(report: ScanReport) {
  const digest = createHash('sha256').update(JSON.stringify(report,null,2)).digest('hex');
  return `<div class="audit-origin">
    <strong>검사 기준 · 행정안전부 「디지털 정부서비스 UI/UX 가이드라인」 2025.08</strong>
    <p>근거표의 적용 조건과 측정 방법은 KRDS 조항을 검사기에 구현한 방식입니다. 위치와 수치는 저장된 대표 사례이며 한 항목에 여러 요소가 포함될 수 있습니다.</p>
    <p>${report.audit ? '원본 JSON에 검사 당시 규칙과 브라우저 버전, URL별 측정 기록이 포함됩니다.' :
      '이전 검사 기록입니다. 당시 규칙 원본이 없어 설명은 현재 규칙을 참조합니다.'}</p>
    <p>검사 원본 JSON · SHA-256 <code>${digest}</code></p>
    ${report.audit ? `<p>가이드 PDF · SHA-256 <code>${escapeHtml(report.audit.guideSha256)}</code></p>` : ''}
  </div>`;
}

export function reportHtml(report: ScanReport, options: ReportOptions = defaults) {
  const orderedRules = [...reportRules(report)].sort(byGuidePage);
  const targets = options.mode === 'per-url' && report.results.length ? report.results.map(result => [result]) : [report.results];
  const pages: {results: UrlResult[]; detail?: RuleDefinition[]}[] = [];
  for (const results of targets) {
    pages.push({results});
    if (!options.detailed) continue;
    const recorded = new Set(results.flatMap(result => result.findings.map(finding => finding.ruleId)));
    const reportRules = orderedRules.filter(rule => recorded.has(rule.id));
    for (let offset=0; offset<reportRules.length; offset+=detailPageSize) {
      pages.push({results,detail:reportRules.slice(offset, offset+detailPageSize)});
    }
  }
  const coverPages: UrlResult[][] = [];
  for (let offset=0; offset<report.results.length; offset+=coverPageSize) {
    coverPages.push(report.results.slice(offset,offset+coverPageSize));
  }
  const appendix = options.evidence ? report.results : [];
  const totalPages = pages.length + coverPages.length + appendix.length;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
  <title>KRDS 진단 요약 보고서</title>
  <style>
    @page { size: A4; margin: 11mm 13mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font: 11px/1.42 "Malgun Gothic", "Noto Sans KR", sans-serif; color: #192b3f; }
    .sheet { break-after: page; }
    .sheet:last-child { break-after: auto; }
    .sheet-title { border-top: 4px solid #184d8c; border-bottom: 1px solid #a9b8c6; padding: 10px 0 9px;
      display: flex; align-items: end; justify-content: space-between; }
    .scope-label { color: #285784; font-size: 11px; font-weight: 700; }
    .page-number { color: #44566b; white-space: nowrap; padding: 0 0 3px 12px; }
    h1 { margin: 2px 0 0; color: #12335d; font-size: 25px; line-height: 1.25; }
    h2 { margin: 16px 0 5px; color: #17385c; font-size: 14px; break-after: avoid; }
    h2 small { font-weight: 400; font-size: 10px; color: #455c72; margin-left: 8px; }
    .priorities td, .priorities th { padding: 3px 5px; font-size: 10.5px; }
    dl, dd, ol { margin: 0; }
    .metadata { display: grid; grid-template-columns: 56% 44%; margin-top: 9px; border-top: 1px solid #d4dde6; border-left: 1px solid #d4dde6; }
    .metadata > div { min-width: 0; display: grid; grid-template-columns: 62px minmax(0, 1fr);
      border-right: 1px solid #d4dde6; border-bottom: 1px solid #d4dde6; }
    .metadata dt { background: #edf3fa; padding: 4px 7px; font-weight: 700; }
    .metadata dd { padding: 4px 7px; overflow-wrap: anywhere; }
    .project-name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
    .targets { margin-top: 8px; }
    .target-name { margin: 0 0 2px; color: #17385c; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .single-url { display: flex; align-items: baseline; gap: 8px; }
    .single-url strong { white-space: nowrap; }
    .single-url a, .reason { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cover-total { margin: 14px 0 6px; font-size: 13px; color: #17385c; }
    .target-no { width: 7%; }
    .target-title { width: 29%; }
    .target-state { white-space: nowrap; }
    .target-table td, .target-table th { padding: 5px 7px; vertical-align: middle; line-height: 1.25; }
    .target-cover:has(.audit-origin) .target-table :is(th,td) { padding-block: 2px; }
    .target-table :is(td,th):first-child { text-align: center; }
    .cover-name, .cover-url { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
    a { color: #174f91; }
    .muted, footer { color: #4d6076; }
    .metrics { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 6px; margin-top: 11px; }
    .metrics > div { border: 1px solid #b4c7da; background: #f5f9fe; min-height: 62px; padding: 6px 8px; }
    .metrics dt { font-weight: 700; }
    .metrics dd { margin-top: 2px; font-size: 18px; line-height: 1.12; font-weight: 700; color: #153b69; }
    .metrics small { display: block; margin-top: 3px; font-size: 10px; color: #344a63; }
    .required-counts { display: flex; flex-wrap: wrap; gap: 4px 13px; margin: 8px 0 0; padding: 6px 8px; background: #edf3fa; color: #344a63; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    tr { break-inside: avoid; }
    th, td { border: 1px solid #c4cfda; padding: 4px 6px; text-align: left; }
    thead th { background: #e8f0f8; }
    tbody th { font-weight: 500; }
    tbody tr:nth-child(even) { background: #f7f9fb; }
    tfoot th, tfoot td { font-weight: 700; background: #e8f0f8; }
    .counts .number { text-align: center; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .summary th:first-child { width: 34%; }
    .detail th, .detail td { font-size: 10px; padding: 2.75px 5px; }
    .detail { margin-top: 12px; }
    .detail.per-url th, .detail.per-url td { padding-block: 1px; line-height: 1.2; }
    .detail .source { width: 13.5%; }
    .detail.aggregate .rule { width: 33%; }
    .detail.per-url .rule { width: 31%; }
    .detail .level { width: 9%; text-align: center; white-space: nowrap; }
    .detail td.required { color: #153b69; font-weight: 700; }
    .detail td.recommended { color: #30594c; }
    .detail td.level.review { color: #4d6076; }
    .detail .verdict { width: 12%; white-space: nowrap; }
    .reason { max-width: 100%; }
    .reason-wrap { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; overflow-wrap: anywhere; }
    .fail, .error-text, .metrics .error-text, .error { color: #a22d39; }
    .review { color: #735012; }
    .audit-sheet .heading { min-width: 0; }
    .audit-sheet h1 { font-size: 21px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .audit-sheet h1 span { color: #465d70; font-size: 13px; padding-left: 8px; }
    .proof-meta, .audit-origin { padding: 7px 9px; background: #edf3fa; margin-top: 7px; font-size: 10px; }
    .proof-meta div { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .proof-meta b, .proof b { margin-right: 4px; }
    .audit-sheet p, .audit-origin p { margin: 1px 0; }
    .audit-origin code { font: 10px Consolas, monospace; }
    .proof { break-inside: avoid; padding: 8px 2px; border-bottom: 1px solid #c3d2e0; overflow-wrap: anywhere; font-size: 11px; }
    .proof-title { display: flex; align-items: baseline; gap: 8px; font-size: 13px; color: #153b69; }
    .proof-title span { font-size: 11px; margin-left: auto; }
    .proof-source, .proof-limit { color: #455c72; font-size: 10px; }
    .proof-data { color: #264967; }
    .proof-title .pass { color: #14604e; }
    @media print { .audit-sheet { width: 184mm; } }
    footer { border-top: 1px solid #d4dde6; padding-top: 6px; margin-top: 12px; font-size: 9.5px; }
    @media screen {
      body { background: #e9eef4; }
      .sheet { width: min(210mm,100%); min-height: 297mm; padding: 11mm 13mm; margin: 14px auto; background: white; }
    }
  </style></head><body>
  ${coverPages.map((results,index) => targetCover(report,results,index+1,totalPages,
    index === 0 && options.evidence ? auditOrigin(report) : '')).join('')}
  ${pages.map(({results,detail}, index) => sheet(report, results, options, index + 1 + coverPages.length, totalPages, detail)).join('')}
  ${appendix.map((result,index) => evidenceSheet(report,result,index,coverPages.length+pages.length+index+1,totalPages)).join('')}
  </body></html>`;
}

// Size the evidence blocks with the actual Korean print font and print width.
function paginateEvidence() {
  const pageHeight = 273 * 96 / 25.4;
  for (const sheet of document.querySelectorAll<HTMLElement>('.audit-sheet')) {
    const entries = Array.from(sheet.querySelectorAll<HTMLElement>('.proof'));
    if (!entries.length) continue;
    const header = entries[0].getBoundingClientRect().top - sheet.getBoundingClientRect().top;
    const heights = entries.map(entry => entry.getBoundingClientRect().height);
    const template = sheet.cloneNode(false) as HTMLElement;
    for (const element of sheet.querySelectorAll('header, .proof-meta')) template.append(element.cloneNode(true));
    let current = sheet;
    let used = header;
    entries.forEach((entry,index) => {
      if (used > header && used + heights[index] > pageHeight) {
        const next = template.cloneNode(true) as HTMLElement;
        current.after(next);
        current = next;
        used = header;
      }
      if (current !== sheet) current.append(entry);
      used += heights[index];
    });
  }
  const numbers = document.querySelectorAll('.sheet .page-number');
  numbers.forEach((node,index) => { node.textContent = (index + 1) + ' / ' + numbers.length; });
}

export async function createPdf(report: ScanReport, options: ReportOptions = defaults): Promise<Buffer> {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.emulateMedia({media:'print'});
    await page.setContent(reportHtml(report, options), { waitUntil: 'load' });
    if (options.evidence) {
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.evaluate(paginateEvidence);
    }
    return await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
  } finally {
    await browser.close();
  }
}

export async function writePdf(report: ScanReport, path: string, options?: ReportOptions) {
  await writeFile(path, await createPdf(report, options));
}
