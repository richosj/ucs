const get = id => document.getElementById(id);
const node = (tag, text, cls) => {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
};

export function setupSummary(openFinding) {
  let report, rules, current = 0;
  const cover = get('cover-tab');
  const detail = get('detail-tab');

  function measure(results) {
    const counts = {PASS:0, FAIL:0, REVIEW:0, ERROR:0};
    for (const result of results) {
      for (const row of result.findings) {
        if (rules.get(row.ruleId)?.level === 'required' && row.status in counts) counts[row.status] += row.count;
      }
    }
    const decided = counts.PASS + counts.FAIL;
    counts.rate = decided ? Math.round(1000 * counts.PASS / decided) / 10 + '%' : '—';
    return counts;
  }

  function render() {
    if (!report) return;
    const results = report.results;
    const combined = document.querySelector('[name=report-mode]:checked').value === 'combined';
    const groups = combined ? [results] : results.map(result => [result]);
    // The interactive summary has one overview plus a view for each inspected URL.
    const target = results[current - 1];
    cover.setAttribute('aria-pressed', String(!target));
    detail.setAttribute('aria-pressed', String(!!target));
    const total = measure(results);
    const stats = target ? measure([target]) : total;
    const title = get('summary-title');
    const date = new Date(report.createdAt);
    title.replaceChildren(
      node('small',target ? 'URL별 요약 · ' + current + '/' + results.length : 'KRDS 2025.08 UI/UX 검수 보고서'),
      node('strong',target ? target.title || '페이지명 확인 불가' : report.projectName + ' · 종합 요약'),
      node('span',target ? target.url : isNaN(date) ? '' : date.toLocaleDateString('ko-KR'))
    );
    const metrics = get('metrics');
    metrics.replaceChildren();
    const fields = [['준수율','rate'],['준수','PASS'],['검토 필요','REVIEW'],['미준수','FAIL']];
    if (stats.ERROR) fields.push(['검사 오류','ERROR']);
    for (const [label,key] of fields) {
      const block = node('div',label,key.toLowerCase());
      block.append(node('b',stats[key]));
      metrics.append(block);
    }
    const rows = get('summary-rows');
    rows.replaceChildren();
    rows.scrollTop = 0;
    if (!target) {
      const header = node('div','','row-head');
      header.append(node('span','페이지·URL'),node('span','준수율'),node('span','미준수'));
      rows.append(node('h3','검사 대상 페이지　' + results.length + '개'),header);
      results.forEach((result,index) => {
        const row = node('button','');
        const name = node('span', result.title || '페이지명 확인 불가');
        name.append(node('small',result.url));
        const stats = measure([result]);
        row.append(name,node('strong',result.error ? '검사 실패' : stats.rate),node('small',result.error ? '집계 제외' : stats.FAIL+'건'));
        row.onclick = () => openFinding(index);
        rows.append(row);
      });
    } else {
      const labels = {FAIL:'미준수', REVIEW:'검토 필요', ERROR:'검사 오류'};
      const items = target.findings.filter(f => f.status in labels);
      rows.append(node('h3','확인이 필요한 항목　' + items.length + '개'));
      if (target.error) rows.append(node('p',target.error));
      else if (!items.length) rows.append(node('p','확인이 필요한 항목이 없습니다.'));
      else for (const finding of items) {
        const rule = rules.get(finding.ruleId);
        const row = node('button','','issue');
        row.append(node('span',labels[finding.status],'badge '+finding.status.toLowerCase()),
          node('span',rule?.title || finding.ruleId),node('span',rule?.source.pages ? rule.source.pages + '쪽' : ''));
        row.onclick = () => openFinding(current - 1, finding.ruleId);
        rows.append(row);
      }
    }
    get('sheet-number').textContent = '미리보기 ' + (current + 1) + ' / ' + (results.length + 1);
    get('summary-index').textContent = [current + 1,results.length + 1].map(v=>String(v).padStart(2,'0')).join(' / ');
    get('prev-summary').disabled = !current;
    get('next-summary').disabled = current >= results.length;
    get('report-name').textContent = report.projectName;
    get('report-size').textContent = results.length + '개';
    get('report-info').replaceChildren('전체 준수율 ',node('mark',total.rate),' · 미준수 ',node('mark',total.FAIL+'건'));
    // Match the cover and detail group sizes in src/report.ts. Evidence may overflow.
    let pages = Math.ceil(results.length / 20) + groups.length;
    if (get('report-detailed').checked) {
      for (const group of groups) {
        const ids = new Set(group.flatMap(r => r.findings.map(f => f.ruleId)));
        pages += Math.ceil(ids.size / 29);
      }
    }
    get('report-pages').textContent = get('report-evidence').checked ? (pages + results.length) + '쪽 이상' : pages + '쪽';
  }
  cover.onclick = () => { current = 0; render(); };
  detail.onclick = () => { current ||= 1; render(); };
  get('prev-summary').onclick = () => { current--; render(); };
  get('next-summary').onclick = () => { current++; render(); };
  get('report-options').addEventListener('change',event => {
    if (event.target.name === 'report-mode') current = event.target.value === 'combined' ? 0 : 1;
    render();
  });
  return data => {
    report = data;
    rules = new Map(data.audit.catalog.map(r => [r.id,r]));
    current = 0;
    render();
  };
}
