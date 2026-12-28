const scope = document.querySelector('.inspection-overview');
const intro = scope.querySelector('.scope-intro');
const label = intro.querySelector('b');
const title = intro.querySelector('h2');
const description = intro.querySelector('p');
const sources = intro.querySelector('.inspection-sources');
const cards = scope.querySelector('.inspection-cards');
const details = scope.querySelector('.inspection-details');

// Reuse the guide's existing copy for the short slides and the full reference.
const slides = [
  [label.textContent, title.textContent, '납품 전 수정할 항목과 담당자가 확인할 항목을 찾고, 문제 위치와 판정 근거를 PDF로 남깁니다.'],
  ...Array.from(cards.querySelectorAll('article'), article =>
    ['b', 'h3', 'p'].map(selector => article.querySelector(selector).textContent)),
  ['Example', details.querySelector('summary').textContent.trim(), details.querySelector('dd').textContent],
];

scope.insertAdjacentHTML('beforeend', `
  <div class="audit-controls">
    <button type="button" id="audit-expand" aria-haspopup="dialog" aria-controls="audit-dialog">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M21 9V3h-6M21 3l-7 7M3 15v6h6M3 21l7-7"/>
      </svg>
      크게보기
    </button>
    <div class="audit-pagination">
      <button type="button" id="audit-prev" aria-label="이전 검사 기준"></button>
      <span><strong></strong> / <span></span></span>
      <button type="button" id="audit-next" aria-label="다음 검사 기준"></button>
    </div>
  </div>
  <dialog id="audit-dialog" aria-labelledby="audit-title">
    <header>
      <h2 id="audit-title"></h2>
      <button type="button" id="audit-close" autofocus>닫기</button>
    </header>
    <p></p>
  </dialog>
`);

const dialog = scope.querySelector('#audit-dialog');
dialog.append(cards, details, sources);
const controls = scope.querySelector('.audit-controls');
const position = controls.querySelector('strong');
const format = value => String(value).padStart(2, '0');
position.nextElementSibling.textContent = format(slides.length);
intro.setAttribute('aria-live', 'polite');
intro.setAttribute('aria-atomic', 'true');

let current = 0;
function show(index) {
  current = (index + slides.length) % slides.length;
  const slide = slides[current];
  label.textContent = slide[0];
  title.textContent = slide[1];
  description.textContent = slide[2];
  position.textContent = format(current + 1);
}

show(0);
controls.querySelector('#audit-prev').addEventListener('click', () => show(current - 1));
controls.querySelector('#audit-next').addEventListener('click', () => show(current + 1));
controls.addEventListener('keydown', event => {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  event.preventDefault();
  show(current + (event.key === 'ArrowRight' ? 1 : -1));
});
controls.querySelector('#audit-expand').addEventListener('click', () => {
  const examples = current === slides.length - 1;
  dialog.querySelector('h2').textContent = title.textContent;
  const copy = dialog.querySelector('p');
  copy.textContent = description.textContent;
  copy.hidden = examples;
  cards.hidden = current !== 0;
  details.open = examples;
  dialog.showModal();
  dialog.scrollTop = 0;
});
dialog.querySelector('#audit-close').addEventListener('click', () => dialog.close());
window.addEventListener('hashchange', () => dialog.close());
