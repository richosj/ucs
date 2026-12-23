const get = id => document.getElementById(id);
const node = (tag, text) => {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
};

export function setupSummary(openFinding) {
  let report, required, current = 0;
  function measure(results) {
    let pass = 0, fail = 0, review = 0, error = 0;
    for (const result of results) {
      for (const item of result.findings) {
        if (!required.has(item.ruleId)) continue;
        if (item.status === 'PASS') pass += item.count;
        if (item.status === 'FAIL') fail += item.count;
        if (item.status === 'REVIEW') review += item.count;
        if (item.status === 'ERROR') error += item.count;
      }
    }
    const rate = pass + fail ? Math.round(1000 * pass / (pass + fail)) / 10 + '%' : '—';
    return {pass,fail,review,error,rate};
  }

  function render() {
    if (!report) return;
    const results = report.results;
    const combined = document.querySelector('[name=report-mode]:checked').value === 'combined';
    const groups = combined ? [results] : results.map(result => [result]);
    const size = combined ? 4 : 1;
    const start = current * size;
    const scope = combined ? results : groups[current];
    const {pass, fail, review, error, rate} = measure(scope);
    get('summary-title').textContent = report.projectName + (combined ? ' — 종합 요약' : ' — URL별 요약');
    const metrics = get('metrics');
    metrics.replaceChildren();
    for (const [label,value] of [['준수율',rate],['준수',pass],['미준수',fail],['검토 필요',review],['검사 오류',error]]) {
      const block = node('div',label);
      block.append(node('b',value));
      metrics.append(block);
    }
    const rows = get('summary-rows');
    rows.replaceChildren();
    results.slice(start,start + size).forEach((result,offset) => {
      const row = node('button','');
      const name = node('span',result.title || '페이지명 확인 불가');
      name.append(node('small',result.url));
      const item = measure([result]);
      row.append(name,node('strong',result.error ? '검사 실패' : item.rate),node('small',result.error ? '집계 제외' : '미준수 '+item.fail+'건'));
      row.addEventListener('click',() => openFinding(start + offset));
      rows.append(row);
    });
    const total = Math.ceil(results.length / size);
    get('summary-index').textContent = (current + 1) + ' / ' + total;
    get('prev-summary').disabled = !current;
    get('next-summary').disabled = current + 1 >= total;
    get('report-name').textContent = report.projectName;
    get('report-size').textContent = results.length + '개';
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
  get('prev-summary').onclick = () => { current--; render(); };
  get('next-summary').onclick = () => { current++; render(); };
  get('report-options').addEventListener('change',event => {
    if (event.target.name === 'report-mode') current = 0;
    render();
  });
  return data => {
    report = data;
    required = new Set(data.audit.catalog.filter(r => r.level === 'required').map(r => r.id));
    current = 0;
    render();
  };
}
