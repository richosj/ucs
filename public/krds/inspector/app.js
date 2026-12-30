import { setupFindings } from './findings.js?v=3';

const select = selector => document.querySelector(selector);
const form = select('#scan-form');
const scanButton = select('#scan');
const statusMessage = select('#status');
const reportPanel = select('#report');
const reportOptions = select('#report-options');
const reportStatus = select('#report-status');
const savePdf = select('#save-pdf');
const previewButton = select('#preview');
const previewPane = select('#preview-pane');
const previewFrame = select('#preview-frame');
const downloadLink = select('#download');
const dataLink = select('#download-data');
const openLink = select('#open-pdf');
const automaticTargets = select('#automatic-targets');
const manualTargets = select('#manual-targets');
const manualUrls = select('#urls');
const seedInput = select('#seed-url');
const limitInput = select('#collect-limit');
const collectButton = select('#collect');
const collectStatus = select('#collect-status');
const search = select('#target-search');
const collectedList = select('#collected-list');
const selectionCount = select('#selection-count');
const toggleTargets = select('#toggle-targets');
const urlModes = [...form.querySelectorAll('input[name=url-mode]')];
const findings = setupFindings();
import { setupSummary } from './summary.js?v=3';
const showSummary = setupSummary((index,ruleId) => {
  findings.selectPage(index,ruleId);
  location.hash = 'findings';
});
const stages = [
  ['scan-setup','검사설정'], ['report','PDF 보고서'], ['findings','문제 위치와 판정 근거']
];
const stepButtons = [...document.querySelectorAll('#progress button')];
function route() {
  let current = stages.findIndex(([id]) => location.hash === '#' + id);
  if (current > 0 && !reportId) {
    current = 0;
    history.replaceState(null,'','#scan-setup');
  }
  select('#home').hidden = current !== -1;
  select('#workspace').hidden = current === -1;
  stepButtons.forEach((button,i) => {
    select('#' + stages[i][0]).hidden = i !== current;
    button.disabled = i > 0 && !reportId;
    button.classList.toggle('done',i < current);
    button.querySelector('i').textContent = i < current ? '✓' : i + 1;
    if (i === current) button.setAttribute('aria-current','step');
    else button.removeAttribute('aria-current');
    button.querySelector('small').textContent = i === current ? '진행 중' : i < current ? '완료' : '대기';
  });
  if (current < 0) {
    if (location.hash === '#inspection-heading') select('#inspection-heading').scrollIntoView();
    else window.scrollTo(0,0);
    return;
  }
  select('#stage-name').textContent = stages[current][1];
  select('#stage-name').focus({preventScroll:true});
  window.scrollTo(0,0);
}
stepButtons.forEach(button => button.addEventListener('click',() => { location.hash = button.dataset.step; }));
window.addEventListener('hashchange',route);
function togglePdf(visible) {
  previewPane.hidden = !visible;
  select('#summary-tabs').hidden = visible;
  select('#report-summary').hidden = visible;
  select('#summary-toggle').hidden = !previewUrl;
  select('#summary-toggle').textContent = visible ? '요약 보기' : 'PDF 보기';
}
select('#summary-toggle').onclick = () => togglePdf(previewPane.hidden);

let reportId;
let previewRequest;
let previewUrl;
let collecting = false;
let scanning = false;
const maxScanUrls = 50;
const expectedEngine = 'krds-inspector-launch-25';

async function verifyEngine() {
  const response = await fetch('./api/health', { cache: 'no-store' });
  if (!response.ok || (await response.text()).trim() !== expectedEngine) {
    throw new Error('검사기 버전이 일치하지 않습니다. UCS 페이지를 새로고침하세요.');
  }
}

async function readError(response, fallback) {
  const data = await response.json().catch(() => null);
  return typeof data?.error === 'string' ? data.error : fallback;
}

function clearPreview() {
  previewRequest?.abort();
  previewRequest = undefined;
  previewButton.hidden = false;
  previewButton.disabled = false;
  savePdf.disabled = false;
  savePdf.hidden = false;
  reportStatus.textContent = '';
  previewPane.hidden = true;
  previewFrame.removeAttribute('src');
  downloadLink.hidden = true;
  downloadLink.removeAttribute('href');
  openLink.hidden = true;
  openLink.removeAttribute('href');
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = undefined;
  togglePdf(false);
}

const autoMode = () => urlModes.find(mode => mode.checked).value === 'auto';
const targetChecks = () => [...collectedList.querySelectorAll('input[type=checkbox]')];
const selectedUrls = () => targetChecks().filter(box => box.checked).map(box => box.value);

function updateTargets() {
  const checks = targetChecks();
  const selected = selectedUrls().length;
  select('#scan-info').textContent = (select('#project').value.trim() || '기관 대표 누리집') + ' · 검사 URL ' + selected + '개';
  select('#list-hint').hidden = !checks.length;
  selectionCount.textContent = checks.length ? '전체 ' + checks.length + '개 중 ' : '';
  if (checks.length) {
    const amount = document.createElement('strong');
    amount.textContent = selected + '개 선택';
    selectionCount.append(amount);
  }
  const shown = checks.filter(box => !box.closest('li').hidden);
  toggleTargets.textContent = shown.length && shown.every(box => box.checked) ? '전체 해제' : '전체 선택';
  if (search.value) toggleTargets.textContent = '검색 결과 ' + toggleTargets.textContent;
  toggleTargets.disabled = scanning || !shown.length;
  select('#list-tools').hidden = !checks.length;
  const empty = select('#empty-targets');
  empty.hidden = shown.length > 0;
  empty.textContent = checks.length ? '검색 결과가 없습니다.' : collecting ? '페이지를 수집하고 있습니다…' :
    autoMode() ? '시작 URL을 입력하고 페이지 수집을 누르면 여기에 목록이 표시됩니다.' : '한 줄에 주소 하나씩 입력하세요.\n검사에서 제외할 주소는 체크를 해제하세요.';
  manualUrls.readOnly = scanning;
  select('#project').readOnly = scanning;
  for (const box of checks) box.disabled = scanning;
  collectButton.disabled = collecting || scanning;
  seedInput.readOnly = collecting || scanning;
  limitInput.readOnly = collecting || scanning;
  for (const mode of urlModes) mode.disabled = collecting || scanning;
  scanButton.disabled = scanning || collecting || selected === 0;
}

select('#project').addEventListener('input',updateTargets);
form.addEventListener('input',()=>{ if (!scanning) statusMessage.textContent=''; });
function updateMode() {
  const auto = autoMode();
  automaticTargets.hidden = !auto;
  manualTargets.hidden = auto;
  seedInput.disabled = !auto;
  limitInput.disabled = !auto;
  manualUrls.disabled = auto;
  setCollected(auto ? collectedPages : manualPages());
}

let collectedPages = [];
function manualPages() {
  const urls = [...new Set(manualUrls.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean))];
  return urls.map((url,i) => ({url,title:'직접 입력 ' + (i+1)}));
}
manualUrls.addEventListener('input',() => setCollected(manualPages(),true));
search.addEventListener('input',() => {
  const term = search.value.trim().toLowerCase();
  for (const row of collectedList.children) row.hidden = !row.textContent.toLowerCase().includes(term);
  updateTargets();
});
function setCollected(pages, keepSelection = false) {
  const excluded = new Set(keepSelection ? targetChecks().filter(c => !c.checked).map(c => c.value) : []);
  search.value = '';
  collectedList.replaceChildren();
  for (const page of pages) {
    const li = document.createElement('li');
    const label = document.createElement('label');
    label.className = 'page-choice';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = page.url;
    box.checked = !excluded.has(page.url);
    const details = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = page.title || '페이지명 확인 불가';
    const url = document.createElement('small');
    url.textContent = page.url;
    details.append(title,url);
    label.append(box,details);
    li.append(label);
    try {
      const address = new URL(page.url);
      if (['http:','https:'].includes(address.protocol)) {
        const open = document.createElement('a');
        open.href = address.href;
        open.target = '_blank';
        open.rel = 'noopener noreferrer';
        open.textContent = '↗';
        open.setAttribute('aria-label',title.textContent + ' 새 창 열기');
        li.append(open);
      }
    } catch { /* The address may still be in progress. */ }
    collectedList.append(li);
  }

  updateTargets();
}

for (const choice of urlModes) choice.addEventListener('change',updateMode);
collectedList.addEventListener('change',updateTargets);
for (const input of [seedInput,limitInput]) {
  input.addEventListener('input',() => {
    collectedPages = []; setCollected([]);
    collectStatus.textContent = '';
  });
  input.addEventListener('keydown',event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      collectButton.click();
    }
  });
}
toggleTargets.addEventListener('click',() => {
  const checks = targetChecks().filter(c => !c.closest('li').hidden);
  const chooseAll = checks.some(box => !box.checked);
  for (const box of checks) box.checked = chooseAll;
  updateTargets();
});
collectButton.addEventListener('click',async () => {
  if (!autoMode()) return;
  const url = seedInput.value.trim();
  if (!/^https?:\/\//i.test(url)) {
    collectStatus.textContent = 'http:// 또는 https://로 시작하는 URL을 입력하세요.';
    seedInput.focus();
    return;
  }
  if (!seedInput.reportValidity()) return;
  const limit = limitInput.valueAsNumber;
  if (!Number.isInteger(limit) || limit < 1 || limit > maxScanUrls) {
    collectStatus.textContent = `수집 페이지 수를 1~${maxScanUrls}개 사이의 정수로 입력하세요.`;
    limitInput.focus();
    return;
  }
  collecting = true;
  collectedPages = []; setCollected([]);
  const working = `최대 ${limit}개 페이지를 수집하는 중입니다…`;
  collectStatus.textContent = working;
  try {
    await verifyEngine();
    const response = await fetch('./api/discover',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url,limit})
    });
    if (!response.ok) throw new Error(await readError(response,'페이지를 수집하지 못했습니다.'));
    const {pages,skipped,limited} = await response.json();
    collectedPages = pages;
    setCollected(pages);
    collectStatus.textContent = (pages.length ? `${pages.length}개 페이지를 수집했습니다.` : '수집한 페이지가 없습니다.') +
      (limited ? (pages.length === limit ? ` 최대 ${limit}개까지 확인했습니다.` : ' 수집 시간 또는 방문 한도에 도달했습니다.') : '') +
      (skipped ? ` 열 수 없거나 제외된 주소 ${skipped}개.` : '');
  } catch (error) {
    collectStatus.textContent = error.message;
  } finally {
    collecting = false;
    updateTargets();
  }
});
updateMode();
route();

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (scanButton.disabled) return;
  const urls = selectedUrls();
  if (urls.some(value => !/^https?:\/\//i.test(value) || !URL.canParse(value))) {
    statusMessage.textContent = '선택한 주소를 확인하세요. http:// 또는 https://로 시작하는 URL만 검사할 수 있습니다.';
    return;
  }
  const projectName = select('#project').value.trim();
  if (!projectName || urls.length < 1 || urls.length > maxScanUrls) {
    statusMessage.textContent = `프로젝트명과 검사 URL 1~${maxScanUrls}개를 입력하세요.`;
    return;
  }
  scanning = true;
  updateTargets();
  reportId = undefined;
  route();
  const started = performance.now();
  if (dataLink.hasAttribute('href')) URL.revokeObjectURL(dataLink.href);
  dataLink.removeAttribute('href');
  findings.clear();
  reportPanel.hidden = true;
  clearPreview();
  const working = `${urls.length}개 페이지를 검사하는 중입니다…`;
  statusMessage.textContent = working;
  try {
    await verifyEngine();
    const response = await fetch('./api/scan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ urls, projectName })
    });
    if (!response.ok) throw new Error(await readError(response, '검사를 완료하지 못했습니다.'));
    const report = await response.json();
    reportId = report.id;
    dataLink.href = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    dataLink.download = 'KRDS-' + report.id + '.json';
    findings.show(report);
    showSummary(report);

    const failed = report.results.filter(result => result.error || result.findings.some(row => row.status === 'ERROR')).length;
    statusMessage.textContent = failed
      ? `전체 ${report.results.length}개 중 ${failed}개 주소에 검사 오류가 있습니다. 문제 위치와 판정 근거에서 확인하세요.`
      : report.results.length + '개 페이지 검사 완료 · ' + ((performance.now() - started)/1000).toFixed(1) + '초';
    select('#scan-result-note').textContent = statusMessage.textContent;
    location.hash = 'report';
  } catch (error) {
    statusMessage.textContent = error.message;
  } finally {
    scanning = false;
    updateTargets();
  }
});

reportOptions.addEventListener('change', clearPreview);

previewButton.addEventListener('click', () => generatePdf(false));
savePdf.addEventListener('click', () => generatePdf(true));
async function generatePdf(download) {
  if (!reportId || previewRequest || previewUrl) return;
  const mode = select('input[name=report-mode]:checked').value;
  const detailed = select('#report-detailed').checked;
  const evidence = select('#report-evidence').checked;
  const controller = new AbortController();
  previewRequest = controller;
  previewButton.disabled = true;
  savePdf.disabled = true;
  reportStatus.textContent = download ? '내려받을 PDF를 만드는 중입니다…' : 'PDF 미리보기를 만드는 중입니다…';
  try {
    const response = await fetch('./api/report', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: reportId, mode, detailed, evidence }),
      signal: controller.signal
    });
    if (!response.ok) throw new Error(await readError(response, 'PDF를 만들지 못했습니다.'));
    const pdf = await response.blob();
    if (previewRequest !== controller) return;
    if (pdf.type !== 'application/pdf' || !pdf.size) throw new Error('PDF 파일을 받지 못했습니다.');
    previewUrl = URL.createObjectURL(pdf);
    previewFrame.src = previewUrl;
    openLink.href = previewUrl;
    openLink.hidden = false;
    downloadLink.href = previewUrl;
    downloadLink.download = mode === 'combined' ? 'KRDS-종합-보고서.pdf' : 'KRDS-URL별-보고서.pdf';
    downloadLink.hidden = false;
    togglePdf(!download);
    savePdf.hidden = true;
    if (download) downloadLink.click();
    reportStatus.textContent = 'PDF 미리보기가 준비되었습니다.';
  } catch (error) {
    if (previewRequest === controller) reportStatus.textContent = error.message;
  } finally {
    if (previewRequest === controller) {
      previewRequest = undefined;
      savePdf.disabled = false;
      previewButton.disabled = Boolean(previewUrl);
      previewButton.hidden = Boolean(previewUrl);
    }
  }
}
