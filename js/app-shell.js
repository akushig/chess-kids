// Game shell: one fixed screen per view. Long lists page sideways, extra panels open as sheets.
(function () {
  if (typeof window.addEventListener !== 'function' || !document.documentElement || typeof MutationObserver !== 'function') return;
  // Older mobile browsers without dvh: keep the real visible height in a CSS variable.
  function syncHeight() { document.documentElement.style.setProperty('--app-h', window.innerHeight + 'px'); }
  syncHeight();
  window.addEventListener('resize', syncHeight);
  window.addEventListener('orientationchange', syncHeight);

  // Under every sideways list (.h-pager): big ◀ ▶ buttons (children often miss a swipe) and page dots.
  function pagerPages(el) { return Math.max(1, Math.round(el.scrollWidth / Math.max(1, el.clientWidth))); }
  function pagerTurn(el, step) {
    const pages = pagerPages(el), current = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    const next = Math.max(0, Math.min(pages - 1, current + step));
    el.scrollTo({ left: next * el.clientWidth, behavior: document.documentElement.classList.contains('reduced-motion') ? 'auto' : 'smooth' });
  }
  function paintDots(el) {
    const bar = el.nextElementSibling;
    if (!bar || !bar.classList.contains('pager-dots')) return;
    const list = bar.querySelector('.pager-dot-list'); if (!list) return;
    const pages = pagerPages(el), current = Math.min(pages - 1, Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    if (list.childElementCount !== pages) list.innerHTML = pages > 1 ? Array.from({ length: pages }, () => '<button type="button" tabindex="-1" aria-hidden="true"></button>').join('') : '';
    bar.style.visibility = pages < 2 ? 'hidden' : '';
    [...list.children].forEach((d, i) => { d.setAttribute('aria-current', i === current ? 'true' : 'false'); });
    const prev = bar.querySelector('.pager-prev'), next = bar.querySelector('.pager-next');
    if (prev) prev.disabled = current <= 0;
    if (next) next.disabled = current >= pages - 1;
    const label = bar.querySelector('.pager-count'); if (label) label.textContent = pages > 1 ? `${current + 1} / ${pages}` : '';
    el.classList.toggle('pager-start', current <= 0);
    el.classList.toggle('pager-end', current >= pages - 1);
  }
  function enhancePagers(root) {
    (root || document).querySelectorAll('.h-pager').forEach(el => {
      let bar = el.nextElementSibling;
      if (!bar || !bar.classList.contains('pager-dots')) { bar = document.createElement('div'); bar.className = 'pager-dots'; el.after(bar); }
      if (!bar.querySelector('.pager-dot-list')) {
        bar.removeAttribute('aria-hidden');
        bar.innerHTML = '<button type="button" class="pager-prev" aria-label="앞쪽 보기">◀</button><span class="pager-dot-list" aria-hidden="true"></span><span class="pager-count visually-hidden" aria-live="polite"></span><button type="button" class="pager-next" aria-label="다음 쪽 보기">▶</button>';
        bar.querySelector('.pager-prev').addEventListener('click', () => pagerTurn(el, -1));
        bar.querySelector('.pager-next').addEventListener('click', () => pagerTurn(el, 1));
        bar.querySelector('.pager-dot-list').addEventListener('click', e => {
          const i = [...e.currentTarget.children].indexOf(e.target);
          if (i >= 0) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
        });
      }
      if (!el.dataset.pagerBound) {
        el.dataset.pagerBound = '1';
        el.addEventListener('scroll', () => paintDots(el), { passive: true });
        // Mouse wheel on desktop: a vertical wheel turns the page sideways instead.
        el.addEventListener('wheel', e => {
          if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
          el.scrollLeft += e.deltaY; e.preventDefault();
        }, { passive: false });
      }
      paintDots(el);
    });
  }
  window.enhancePagers = enhancePagers;
  // When a screen still does not fit (e.g. saved-game cards on top), compact it step by step instead of scrolling.
  function fitScreen() {
    document.querySelectorAll('.screen.active > .screen-wrap:not(.game-screen), .screen.active > .home-wrap').forEach(el => {
      el.classList.remove('fit-1', 'fit-2', 'fit-3');
      for (const level of ['fit-1', 'fit-2', 'fit-3']) {
        if (el.scrollHeight <= el.clientHeight + 1) break;
        el.classList.add(level);
      }
    });
  }
  window.fitScreen = fitScreen;
  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return; queued = true;
    requestAnimationFrame(() => { queued = false; fitScreen(); enhancePagers(); });
  });
  function start() {
    const app = document.getElementById('app');
    if (app) observer.observe(app, { childList: true, subtree: true });
    enhancePagers();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.addEventListener('resize', () => { fitScreen(); document.querySelectorAll('.h-pager').forEach(paintDots); });
  document.addEventListener('toggle', () => requestAnimationFrame(fitScreen), true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitScreen());

  // Disclosure panels open as bottom sheets; tapping the dimmed backdrop closes them.
  document.addEventListener('click', e => {
    const sheet = e.target.closest && e.target.closest('details.setup-disclosure[open],details.game-options[open],details.kt-settings[open]');
    if (sheet && e.target === sheet) { e.preventDefault(); sheet.open = false; if (sheet.classList.contains('kt-settings') && window.state && state.kt) state.kt.settingsOpen = false; }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = document.querySelector('.screen.active details.setup-disclosure[open],.screen.active details.game-options[open]');
    if (open) open.open = false;
  });
})();

// Bottom dock shared by the lobby screens. Big pictures, short words.
const GAME_DOCK = [
  ['home', '홈', "showScreen('home');renderHome()", 'home', ''],
  ['study', '배우기', 'goStudy()', 'learn', ''],
  ['mini', '놀이터', 'goMiniMenu()', 'playground', ''],
  ['workshop', '공방', 'goWorkshop()', 'workshop', '나의 체스 공방'],
  ['reward', '기록', 'goReward()', 'records', '내가 모은 기록'],
];
function gameIcon(name, size = 48) {
  if (name === 'home') return `<span class="game-icon game-icon-home" style="--s:${size}px" aria-hidden="true">${uiIcon('home', Math.round(size * .56))}</span>`;
  return `<span class="game-icon game-icon-${name}" style="--s:${size}px" aria-hidden="true"></span>`;
}
function gameDock(active) {
  return `<nav class="browse-nav game-dock" aria-label="주 메뉴">${GAME_DOCK.map(([id, label, action, icon, long]) => `<button ${id === active ? 'aria-current="page"' : ''}${long ? ` aria-label="${long}"` : ''} onclick="${action}">${gameIcon(icon, 34)}<span>${label}</span></button>`).join('')}</nav>`;
}
