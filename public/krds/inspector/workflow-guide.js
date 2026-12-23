const guide = document.querySelector('#workflow-guide');
const launch = document.querySelector('#open-workflow-guide');
const content = guide.querySelector('.workflow-content');
const steps = [...guide.querySelectorAll('.workflow-steps button')];
const panels = steps.map(step => document.getElementById(step.getAttribute('aria-controls')));
const previous = guide.querySelector('#workflow-back');
const next = guide.querySelector('#workflow-next');
const start = guide.querySelector('#workflow-start');
let current = 0;

function showStep(index, moveFocus = true) {
  current = index;
  for (const [position, step] of steps.entries()) {
    const active = position === current;
    if (active) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
    panels[position].hidden = !active;
  }
  previous.hidden = current === 0;
  next.hidden = current === steps.length - 1;
  next.querySelector('span').textContent = current === 0 ? 'PDF 예시 보기' : '판정 결과 보기';
  start.hidden = !next.hidden;
  content.scrollTop = 0;
  if (moveFocus) panels[current].querySelector('h3').focus({preventScroll:true});
}

launch.addEventListener('click', () => {
  showStep(0, false);
  guide.showModal();
  guide.querySelector('#workflow-title').focus();
});

guide.querySelector('#close-workflow-guide').addEventListener('click', () => guide.close());
steps.forEach((step, index) => step.addEventListener('click', () => showStep(index)));
previous.addEventListener('click', () => showStep(current - 1));
next.addEventListener('click', () => showStep(current + 1));
start.addEventListener('click', () => {
  guide.close();
  location.hash = 'scan-setup';
});
