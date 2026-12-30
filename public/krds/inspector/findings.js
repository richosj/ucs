const statuses = {PASS:'준수',FAIL:'미준수',REVIEW:'검토 필요',NA:'해당 없음',ERROR:'검사 오류'};
const levels = {required:'필수',recommended:'권장',review:'별도 검토'};

function element(tag,text,className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function setupFindings() {
  const menu = document.querySelector('#finding-menu');
  const prev = document.querySelector('#prev-page');
  const next = document.querySelector('#next-page');
  function selectPage(index, ruleId) {
    if (ruleId) selected = 'issues';
    page.selectedIndex = index;
    render(ruleId);
  }
  prev.onclick = () => selectPage(page.selectedIndex - 1);
  next.onclick = () => selectPage(page.selectedIndex + 1);
  function copyButton(button, value) {
    const original = button.textContent;
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(value());
        button.textContent = '복사 완료';
      } catch {
        button.textContent = '직접 복사해 주세요';
      }
      setTimeout(() => { button.textContent = original; },1500);
    };
  }
  copyButton(document.querySelector('#copy-url'),() => url.textContent);
  const page = document.querySelector('#finding-page');
  const filters = document.querySelector('#filters');
  let selected = 'issues';
  const buttons = new Map();
  for (const status of ['all','issues','FAIL','REVIEW','ERROR','PASS','NA']) {
    const button = element('button',statuses[status] || (status === 'issues' ? '확인 필요' : '전체'));
    button.append(element('span','',status.toLowerCase()));
    button.onclick = () => {
      selected = status;
      render();
    };
    buttons.set(status,button);
    filters.append(button);
  }
  const list = document.querySelector('#findings-list');
  const url = document.querySelector('#findings-url');
  const count = document.querySelector('#findings-count');
  const rules = new Map();
  let rulesRequest;
  let report;

  function resultLink(link,href) {
    if (/^https?:\/\//i.test(href ?? '')) link.href = href;
    else link.removeAttribute('href');
    link.textContent = href ?? '';
  }

  function addLocation(container, location, payload, pageUrl) {
    const row = element('div', '', 'finding-location');
    const address = element('div', '', 'finding-address');
    const code = element('code',location.markup,'finding-markup');
    const selector = element('code',location.selector,'finding-selector');
    const copy = element('button','요소 복사','button-secondary');
    copyButton(copy,() => location.markup + '\n' + location.selector);
    address.append(element('strong','확인한 요소'),code,selector,copy);
    if (!['127.0.0.1','localhost'].includes(window.location.hostname) || window.location.pathname.startsWith('/ucs/')) {
      const link = element('a',location.id ? '위치 열기' : '페이지 열기','button-link');
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const target = new URL(pageUrl);
      if (location.id) target.hash = encodeURIComponent(location.id);
      if (['http:','https:'].includes(target.protocol)) link.href = target.href;
      row.append(address,link);
      container.append(row);
      return;
    }
    const open = element('button','위치 열기','button-secondary');
    open.type = 'button';
    open.title = location.selector;
    const message = element('p','','finding-message');
    message.setAttribute('role','status');
    open.addEventListener('click',async () => {
      open.disabled = true;
      message.textContent = '실제 페이지를 여는 중입니다…';
      try {
        const response = await fetch('./api/open-finding',{
          method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '문제 위치를 열지 못했습니다.');
        message.textContent = result.highlighted ? '새 창에서 해당 요소를 강조했습니다.'
          : '페이지를 열었습니다. 현재 화면에서 검사 당시 요소를 다시 확인하지 못했습니다.';
      } catch (error) {
        message.textContent = error.message;
      } finally {
        open.disabled = false;
      }
    });
    row.append(address,open,message);
    container.append(row);
  }

  function render(ruleId) {
    list.replaceChildren();
    menu.replaceChildren();
    menu.scrollTop = 0;
    list.scrollTop = 0;
    const index = Number(page.value);
    const result = report?.results[index];
    if (!result) return;
    resultLink(url,result.finalUrl ?? result.url);
    const visit = document.querySelector('#visit-url');
    if (url.hasAttribute('href')) visit.href = url.href;
    else visit.removeAttribute('href');
    prev.disabled = index <= 0;
    next.disabled = index >= report.results.length - 1;
    document.querySelector('#page-index').textContent = (index + 1) + ' / ' + report.results.length;
    const totals = {all:result.findings.length, PASS:0, REVIEW:0, FAIL:0, NA:0, ERROR:0};
    for (const row of result.findings) totals[row.status]++;
    totals.issues = totals.FAIL + totals.REVIEW + totals.ERROR;
    for (const [status,button] of buttons) {
      button.lastElementChild.textContent = totals[status];
      button.setAttribute('aria-pressed', String(status === selected));
      button.disabled = status !== 'all' && !totals[status] && status !== selected;
    }
    document.querySelector('#findings-info').textContent = (result.title || result.url) +
      ' · 미준수 ' + totals.FAIL + ' · 검토 필요 ' + totals.REVIEW + ' · 검사 오류 ' + totals.ERROR;
    const visible = result.findings.filter(row => selected === 'all' || row.status === selected ||
      (selected === 'issues' && ['FAIL','REVIEW','ERROR'].includes(row.status)));
    count.textContent = visible.length || '선택한 항목 없음';
    menu.hidden = !!result.error || !visible.length;
    list.hidden = !result.error && !visible.length;
    if (result.error) {
      count.textContent = '페이지 검사 실패 · 비율 집계 제외';
      const card = element('li','','finding-card');
      card.append(element('span','검사 오류','badge error'),
        element('p',result.error,'finding-reason'),
        element('p',`요청 주소 ${result.url}`,'finding-evidence'),
        element('p',`${result.httpStatus ? 'HTTP ' + result.httpStatus + ' · ' : ''}${result.findings.length}개 항목의 판정을 보류했습니다.`,'finding-context'));
      list.append(card);
      return;
    }

    const active = Math.max(0,visible.findIndex(row => row.ruleId === ruleId));
    for (const [position,finding] of visible.entries()) {
      const rule = rules.get(finding.ruleId);
      const card = element('li','','finding-card');
      const item = element('li');
      const button = element('button');
      const info = element('span',rule?.title || finding.ruleId);
      info.append(element('small',[levels[rule?.level],rule?.source.section].filter(Boolean).join(' · ')));
      button.append(element('b',String(position + 1)),info,element('span',statuses[finding.status], 'badge ' + finding.status.toLowerCase()));
      button.setAttribute('aria-pressed',String(position === active));
      item.append(button);
      menu.append(item);
      card.hidden = position !== active;
      button.onclick = () => {
        for (const other of menu.querySelectorAll('button')) other.setAttribute('aria-pressed',String(other === button));
        for (const child of list.children) child.hidden = child !== card;
        list.scrollTop = 0;
        if (matchMedia('(max-width:800px)').matches) list.scrollIntoView({block:'start'});
      };
      const heading = element('div','','finding-heading');
      heading.append(element('span',statuses[finding.status], 'badge ' + finding.status.toLowerCase()),
        element('h3',rule?.title ?? finding.ruleId));
      if (rule?.source?.pages && /^https?:\/\//i.test(rule.source.url)) {
        const source = element('a',`KRDS ${rule.source.pages}쪽`,'finding-source');
        source.href = './guides/krds-2025-08.pdf#page=' + parseInt(rule.source.pages,10);
        source.target = '_blank';
        source.rel = 'noopener';
        heading.append(source);
      }
      card.append(heading);
      if (rule?.level) card.append(element('p',`${levels[rule.level]} · ${rule.source.section}`,'finding-context'));
      card.append(element('h4','판정 근거 및 수정 권고'),element('p',finding.summary,'finding-reason'));
      if (finding.observations && !finding.summary.startsWith('대상 ')) {
        const obs = finding.observations;
        card.append(element('p',`대상 ${obs.candidates} · 충족 ${obs.passed} · 미충족 ${obs.failed} · 확인 필요 ${obs.review}`,'finding-context'));
      }
      if (rule?.appliesWhen && rule.method) {
        const criteria = element('section','','finding-criteria');
        const conditions = element('p');
        conditions.append(element('strong','적용 대상'), ` ${rule.appliesWhen}`);
        const method = element('p');
        method.append(element('strong','확인 방법'), ` ${rule.method}`);
        criteria.append(element('h4','적용 대상 · 확인 방법 · 한계'),conditions,method);
        if (rule.limitations) {
          const limitations = element('p');
          limitations.append(element('strong','한계'), ` ${rule.limitations}`);
          criteria.append(limitations);
        }
        card.append(criteria);
      }
      if (finding.status === 'ERROR' && result.error) card.append(element('p',result.error,'finding-evidence'));
      if (finding.evidence?.length) {
        const evidence = element('ul','','finding-evidence');
        for (const proof of finding.evidence) evidence.append(element('li',proof));
        card.append(evidence);
      }
      if (finding.locations?.length) {
        finding.locations.forEach((location, position) => addLocation(card,location,
          {id:report.id,result:index,ruleId:finding.ruleId,location:position},result.finalUrl ?? result.url));
      } else if (['FAIL','REVIEW'].includes(finding.status)) {
        card.append(element('p','이 항목은 화면에서 열 수 있는 요소 위치를 확인하지 못했습니다.','finding-context'));
      }
      list.append(card);
    }
  }

  page.addEventListener('change',() => selectPage(page.selectedIndex));
  return {
    selectPage,
    clear() {
      report = undefined;
      list.replaceChildren();
    },
    show(data) {
      report = data;
      page.replaceChildren();
      data.results.forEach((result,index) => {
        const marker = result.error ? '[검사 실패] ' : result.findings.some(row => row.status === 'ERROR') ? '[일부 오류] ' : '';
        const option = element('option',`${index+1}. ${marker}${result.title || result.url}`);
        option.value = String(index);
        page.append(option);
      });
      selected = 'issues';
      if (data.audit?.catalog) {
        rules.clear();
        for (const rule of data.audit.catalog) rules.set(rule.id,rule);
        render();
        return;
      }
      render();
      if (!rulesRequest) {
        rulesRequest = fetch('./api/rules').then(response => {
          if (!response.ok) throw new Error('Rule list unavailable');
          return response.json();
        }).then(data => {
          for (const rule of data) rules.set(rule.id,rule);
          if (report) render();
        }).catch(() => { rulesRequest = undefined; });
      }
    }
  };
}
