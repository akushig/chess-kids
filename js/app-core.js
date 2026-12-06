// ===== 앱 코어: 상태, 화면전환, 애니메이션, 파티클, 초기화 =====
const APP_VERSION = CHESS_BUILD;

const state = {
  screen: 'home',
  animating: false,
  // 모험
  missionPiece: null,
  missionIdx: 0,
  missionBoard: null,
  missionPlayerPos: null,
  missionSolved: false,
  missionFailed: false,
  missionMoveCount: 0,
  // 퍼즐
  puzzleLevel: null,
  puzzleIndex: 0,
  puzzleSolved: false,
  puzzleFailed: false,
  puzzleGame: null,
  puzzleSelected: null,
  puzzleValidMoves: [],
  puzzleMoveCount: 0,
  puzzleSolutionStep: 0,
  // 대전
  game: null,
  play: null,
};

const PIECE_ORDER = ['R', 'B', 'Q', 'P', 'N', 'K'];
const PIECE_ICONS = { P:'wP', N:'wN', B:'wB', R:'wR', Q:'wQ', K:'wK' };
const PIECE_NAMES = { P:'piecePawn', N:'pieceKnight', B:'pieceBishop', R:'pieceRook', Q:'pieceQueen', K:'pieceKing' };
const MISSION_BOARD_SIZE = 6;

// ===== 화면 전환 =====
let screenEpoch = 0;
// Keep the board in the same document and viewport position across game renders.
// Feedback lives outside the screen so it cannot resize the board's ancestors.
let gameToastTimer, gameToastKey = '', gameLayoutSession = 0;
function hideGameToast() {
  clearTimeout(gameToastTimer);
  document.getElementById('game-toast')?.remove();
}
function showGameToast(html, key = '', repeat = false, sticky = false) {
  if (!html || (!repeat && key && key === gameToastKey)) return;
  hideGameToast();
  gameToastKey = key;
  const toast = document.createElement('aside');
  if (!toast.setAttribute) return; // Non-DOM content test harness.
  toast.id = 'game-toast'; toast.className = 'game-toast';
  toast.setAttribute('aria-label', '게임 안내');
  toast.innerHTML = `<div class="game-toast-content" role="status" aria-live="polite">${html}</div><div class="game-toast-tools"><button type="button" class="toast-read" aria-label="안내 듣기">🔊</button><button type="button" class="toast-close" aria-label="안내 닫기">✕</button></div>`;
  toast.querySelector('.toast-close').onclick = hideGameToast;
  toast.querySelector('.toast-read').onclick = () => speakGuide(toast.querySelector('.game-toast-content').textContent);
  const prefs = readData('preferences', {});
  document.body.appendChild(toast);
  if (prefs.voice) speakGuide(toast.querySelector('.game-toast-content').textContent);
  // Interactive rescue choices stay available until dismissed or the next move.
  if (!sticky && !toast.querySelector('.game-toast-content button')) gameToastTimer = setTimeout(()=>{hideGameToast();gameToastKey='';}, 6500);
}
function renderGameScreen(id, html) {
  const screen = document.getElementById(id);
  // The game shell never scrolls: the board fills whatever height the other fixed rows leave.
  screen.innerHTML = html.replace('screen-wrap', 'screen-wrap game-screen');
  const wrap = screen.querySelector('.game-screen');
  if (wrap) { wrap.dataset.session = String(gameLayoutSession); placeBoardStage(wrap); }
  const notice = ({mission: state.missionNotice, puzzle: state.puzzleNotice, collector: state.cl?.notice, bomb: state.bm?.notice, defense: state.df?.notice, survival: state.sv?.notice})[state.activeKind];
  if (notice) showGameToast(notice, state.activeKind + '|' + notice);
  else if (state.activeKind !== 'play') { hideGameToast(); gameToastKey = ''; }
}
// Put the main board in a stage that sizes it to the free space (width and height), so the whole game fits one screen.
// The size is decided once per screen, kind of play and screen size, and then kept, so hints, check help or results never move the board.
// Rows under the board share one area; when they no longer fit (a finished game), that area rises over the board as a panel.
let boardStageMemo = null;
const boardStageSizes = new Map();
function placeBoardStage(wrap) {
  const board = wrap.querySelector('.chess-board');
  if (!board || board.closest('.board-stage')) return;
  let host = board;
  while (host.parentElement && host.parentElement !== wrap) host = host.parentElement;
  if (host.parentElement !== wrap) return;
  const stage = document.createElement('div');
  stage.className = 'board-stage';
  host.replaceWith(stage); stage.appendChild(host);
  if (host !== board) host.classList.add('board-stage-host');
  const rest = [];
  for (let n = stage.nextSibling; n; n = n.nextSibling) rest.push(n);
  if (rest.length) {
    const below = document.createElement('div'); below.className = 'game-below'; rest.forEach(n => below.appendChild(n)); stage.after(below);
    // Help chips come and go during a game; they live in one rail whose height is always reserved on the play screen.
    const chips = [...below.children].filter(n => n.classList.contains('play-chip'));
    if (chips.length || wrap.parentElement?.id === 'screen-play') {
      const rail = document.createElement('div'); rail.className = 'chip-rail'; rail.setAttribute('role', 'group'); rail.setAttribute('aria-label', '도움 버튼');
      chips.forEach(n => rail.appendChild(n)); below.prepend(rail);
    }
    if (below.querySelector('.play-rematch-summary, .play-finish-actions, [onclick^="playRematch"]')) {
      const handle = document.createElement('button'); handle.type = 'button'; handle.className = 'below-handle'; handle.textContent = '판 보기 ▾'; handle.hidden = true;
      handle.setAttribute('aria-expanded', 'true');
      handle.onclick = () => { const c = below.classList.toggle('collapsed'); handle.textContent = c ? '결과 보기 ▴' : '판 보기 ▾'; handle.setAttribute('aria-expanded', String(!c)); };
      below.prepend(handle);
    }
  }
  sizeBoardStage(wrap);
}
function sizeBoardStage(wrap) {
  const stage = wrap && wrap.querySelector(':scope > .board-stage');
  if (!stage || typeof stage.getBoundingClientRect !== 'function') return;
  const host = stage.firstElementChild, below = wrap.querySelector(':scope > .game-below');
  if (!wrap.getClientRects().length) { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => sizeBoardStage(wrap)); return; }
  // Re-measure for a new board, a new screen size, or a different set of rows above the board (e.g. computer → together).
  const above = []; for (let n = stage.previousElementSibling; n; n = n.previousElementSibling) above.push(n.className.split(' ')[0]);
  const kind = state.activeKind === 'play' ? ['play', state.play?.mode || '', state.play?.content?.type || '', state.play?.preset ? 'preset' : ''].join(':') : state.activeKind || '';
  const key = [wrap.parentElement?.id, kind, window.innerWidth, window.innerHeight, above.join(',')].join('|');
  // One remembered size per screen, kind of play and layout, so a reconnect, rematch or resume keeps the same board.
  if (!boardStageMemo || boardStageMemo.key !== key) boardStageMemo = boardStageSizes.get(key) || null;
  if (!boardStageMemo || boardStageMemo.key !== key) {
    // Measure the free space with the board taken out and the rows below at their natural height.
    // Rows that only show for a moment (a finished game's result) are left out of the measurement.
    // Two-device play swaps its connection row (faces ↔ reconnect); one row of height is reserved for it instead.
    const passing = below ? [...below.querySelectorAll(':scope > .below-handle, :scope > .play-rematch-summary, :scope > .text-button, :scope > .net-auto-line, :scope > .net-fix, :scope > .net-emoji-row')] : [];
    const reserve = wrap.classList.contains('play-net') ? 56 : 0;
    passing.forEach(n => { n.dataset.wasDisplay = n.style.display; n.style.display = 'none'; });
    wrap.classList.add('board-measuring');
    // A panel open as a sheet floats above the screen; measure with its closed row in place, as it looks when closed.
    const ghosts = below ? [...below.querySelectorAll('details[open]')].filter(d => getComputedStyle(d).position === 'fixed').map(d => {
      const g = document.createElement('details'); g.className = d.className; g.setAttribute('aria-hidden', 'true');
      const sum = d.querySelector(':scope > summary'); if (sum) g.appendChild(sum.cloneNode(true));
      d.before(g); return g;
    }) : [];
    host.style.display = 'none'; stage.style.flex = '1 1 0'; stage.style.height = '';
    if (below) below.style.flex = '0 0 auto';
    const r = stage.getBoundingClientRect(), w = Math.floor(r.width), h = Math.floor(r.height) - reserve;
    host.style.display = ''; if (below) below.style.flex = ''; wrap.classList.remove('board-measuring'); ghosts.forEach(g => g.remove());
    passing.forEach(n => { n.style.display = n.dataset.wasDisplay || ''; delete n.dataset.wasDisplay; });
    // Without a chip rail, leave room for one help row (about 50px) when height is the limit, unless that would make the board small.
    let side = Math.min(w, h, 560);
    if (!wrap.querySelector('.chip-rail') && h - side < 50) side = Math.max(Math.min(w, h - 50), Math.min(w, h, 240));
    boardStageMemo = { key, side: Math.max(120, side) };
    boardStageSizes.set(key, boardStageMemo);
    if (boardStageSizes.size > 24) boardStageSizes.delete(boardStageSizes.keys().next().value);
  }
  const side = boardStageMemo.side;
  stage.style.flex = '0 0 auto'; stage.style.height = side + 'px';
  host.style.width = side + 'px'; host.style.maxWidth = 'none';
  if (below) {
    below.classList.remove('raised');
    const handle = below.querySelector(':scope > .below-handle'); if (handle) handle.hidden = true;
    // Only a finished game's result rises over the board; during a game extra rows scroll inside their own area.
    const over = below.querySelector('.play-rematch-summary, .play-finish-actions, [onclick^="playRematch"]');
    if (over && below.scrollHeight > below.clientHeight + 2) { below.classList.add('raised'); if (handle) handle.hidden = false; }
  }
}
if (typeof window.addEventListener === 'function') window.addEventListener('resize', () => { boardStageMemo = null; boardStageSizes.clear(); document.querySelectorAll('.screen.active > .game-screen').forEach(sizeBoardStage); });
function laterInScreen(callback,delay) { const epoch=screenEpoch; return setTimeout(()=>{if(epoch===screenEpoch)callback();},delay); }
function cancelActivityCallbacks() { cancelRoyalAnimations(); closeActivityDialog(false); if(typeof playCloseDialog==='function')playCloseDialog(false);hideGameToast(); gameToastKey=''; screenEpoch++; state.animating=false; document.querySelectorAll('.hint-arrow,.hint-path-overlay,.clear-overlay').forEach(el=>el.remove()); }
function showScreen(name) {
  if(state.screen!==name)closeActivityDialog(false);
  if(state.screen!==name&&typeof playCloseDialog==='function')playCloseDialog(false);
  hideGameToast(); gameToastKey='';
  if (state.screen !== name) { cancelRoyalAnimations(); screenEpoch++; state.animating=false; document.querySelectorAll('.hint-arrow,.hint-path-overlay,.clear-overlay').forEach(el=>el.remove()); }
  if (state.screen !== name) saveActiveSession?.();
  state.screen = name;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById('screen-' + name);
  if (el) el.classList.add('active');
}

// ===== 이동 애니메이션 =====
function animateMove(boardEl, fromR, fromC, toR, toC, pieceKey, callback, gridSize, options) {
  const epoch = screenEpoch;
  if(!boardEl||readData('preferences',{}).motion===false||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){state.animating=false;callback();return;}
  state.animating = true;
  const cols = gridSize || 8;
  const cellSize = boardEl.offsetWidth / cols;

  if (fromR === toR && fromC === toC) {
    state.animating = false;
    callback();
    return;
  }

  if(SPRITE_SKINS[currentSkin]&&typeof boardEl.animate==='function')return animateRoyalMove(boardEl,fromR,fromC,toR,toC,pieceKey,callback,cols,options);

  const ghost = document.createElement('div');
  ghost.className = 'move-anim pc-' + pieceKey[0];
  ghost.innerHTML = getPieceSVG(pieceKey, Math.round(cellSize * 0.8));
  ghost.style.width = cellSize + 'px';
  ghost.style.height = cellSize + 'px';
  ghost.style.top = (fromR * cellSize) + 'px';
  ghost.style.left = (fromC * cellSize) + 'px';
  boardEl.appendChild(ghost);

  const fromIdx = fromR * cols + fromC;
  const fromCell = boardEl.querySelectorAll('.board-cell')[fromIdx];
  if (fromCell) {
    const inner = fromCell.querySelector('svg') || fromCell.querySelector('span');
    if (inner) inner.style.visibility = 'hidden';
  }

  let done = false;
  function finish() {
    if (done) return;
    done = true;
    if (ghost.parentNode) ghost.remove();
    if(epoch === screenEpoch) { state.animating = false; callback(); }
  }

  ghost.addEventListener('transitionend', finish, { once: true });
  setTimeout(finish, 400);

  requestAnimationFrame(() => {
    ghost.style.top = (toR * cellSize) + 'px';
    ghost.style.left = (toC * cellSize) + 'px';
  });
}

// ===== 캡처 애니메이션 =====
// 잡힌 말은 판의 칸에서 출발해 잡은 말 줄에 새로 쌓인 바로 그 자리로 날아간다.
// 시작 칸은 다시 그리기 전에 재고(captureStart), 도착 자리는 다시 그린 뒤 마지막으로 쌓인 말에서 잰다.
function captureMotionOff() {
  return readData('preferences',{}).motion===false||!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
function captureStart(boardEl, row, col) {
  if (!boardEl || !boardEl.getBoundingClientRect) return null;
  const rect = boardEl.getBoundingClientRect(), cell = rect.width / 8;
  if (boardEl.classList.contains('flipped')) { row = 7 - row; col = 7 - col; }
  return { left: rect.left + col * cell, top: rect.top + row * cell, size: cell };
}
function captureSlot(targetId) {
  const box = document.getElementById(targetId);
  if (!box) return null;
  const list = box.querySelector('.net-side-captured') || box;
  const slot = list.lastElementChild;
  if (!slot) return null;
  if (list.scrollWidth > list.clientWidth) list.scrollLeft = list.scrollWidth;
  const r = slot.getBoundingClientRect();
  return r.width ? { el: slot, rect: r } : null;
}
function animateCapture(from, capturedPieceKey, targetId) {
  if (!from || captureMotionOff()) return;
  const slot = captureSlot(targetId);
  if (!slot) return;
  const to = slot.rect, size = to.width;
  slot.el.classList.add('capture-arriving');
  const ghost = document.createElement('div');
  ghost.className = 'capture-anim';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.innerHTML = getPieceSVG(capturedPieceKey, Math.round(from.size));
  Object.assign(ghost.style, {
    position: 'fixed', zIndex: '1300', pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
    left: from.left + 'px', top: from.top + 'px', width: from.size + 'px', height: from.size + 'px',
    transformOrigin: '0 0', transition: 'transform .45s cubic-bezier(.45,0,.3,1)',
  });
  document.body.appendChild(ghost);
  let done = false;
  const finish = () => {
    if (done) return; done = true;
    ghost.remove();
    slot.el.classList.remove('capture-arriving');
    slot.el.classList.add('capture-landed');
    setTimeout(() => slot.el.classList.remove('capture-landed'), 320);
  };
  ghost.addEventListener('transitionend', finish, { once: true });
  setTimeout(finish, 650);
  const k = size / from.size;
  // 두 번 기다려야 시작 위치가 먼저 그려지고 날아간다.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    ghost.style.transform = `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${k})`;
  }));
}

// ===== 파티클 효과 =====
function spawnParticles() {
  const container = document.createElement('div');
  container.className = 'particle-container';
  document.body.appendChild(container);

  const colors = ['#FFD93D','#FF6B6B','#4ECDC4','#A29BFE','#55EFC4','#FF9F43'];
  // 공방에서 고른 성공 효과: 색종이(기본) · 별똥별 · 하트 · 비눗방울 · 불꽃놀이
  const effect = typeof workshopEffect === 'function' ? workshopEffect() : 'confetti';
  const emoji = { stars: ['⭐', '🌟', '✨'], hearts: ['💖', '💗', '💕'], fireworks: ['🎆', '🎇', '✨'] }[effect];
  for (let i = 0; i < 30; i++) {
    const p = document.createElement('div');
    p.className = 'confetti' + (emoji ? ' confetti-emoji' : effect === 'bubbles' ? ' confetti-bubble' : '');
    if (emoji) p.textContent = emoji[i % emoji.length];
    p.style.left = Math.random() * 100 + '%';
    p.style.top = '-20px';
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.animationDelay = (Math.random() * 0.5) + 's';
    p.style.animationDuration = (1.5 + Math.random()) + 's';
    container.appendChild(p);
  }
  setTimeout(() => { if (container.parentNode) container.remove(); }, 3000);
}

// ===== 공통 힌트 화살표 유틸리티 =====
function showHintArrow(boardEl, fromR, fromC, toR, toC, gridSize, text) {
  if (!boardEl) return;
  noteHelp(2);
  const cols = gridSize || 8;
  const cellSize = boardEl.offsetWidth / cols;

  boardEl.querySelectorAll('.hint-arrow,.hint-path-overlay').forEach(el=>el.remove());
  // 출발칸 하이라이트
  const fromIdx = fromR * cols + fromC;
  const fromCell = boardEl.querySelectorAll('.board-cell')[fromIdx];
  if (fromCell) fromCell.classList.add('hint-highlight');

  // 도착칸 하이라이트
  const toIdx = toR * cols + toC;
  const toCell = boardEl.querySelectorAll('.board-cell')[toIdx];
  if (toCell) toCell.classList.add('hint-highlight');

  // 화살표 SVG
  const arrow = document.createElement('div');
  arrow.className = 'hint-arrow';
  const fx = (fromC + 0.5) * cellSize;
  const fy = (fromR + 0.5) * cellSize;
  const tx = (toC + 0.5) * cellSize;
  const ty = (toR + 0.5) * cellSize;
  const knight=fromCell?.querySelector('[data-piece]')?.getAttribute('data-piece')?.[1]==='N';
  const guide=knight?`<path d="M ${fx} ${fy} ${Math.abs(toR-fromR)===2?`V ${ty} H ${tx}`:`H ${tx} V ${ty}`}" fill="none"`:`<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}"`;
  arrow.innerHTML = `
    <svg width="${boardEl.offsetWidth}" height="${boardEl.offsetHeight}" style="position:absolute;top:0;left:0;pointer-events:none;z-index:15;">
      <defs><marker id="hintHead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
        <polygon points="0 0, 10 3.5, 0 7" fill="#FF6B6B"/>
      </marker></defs>
      ${guide} stroke="#FF6B6B" stroke-width="4" stroke-linecap="round" marker-end="url(#hintHead)" opacity="0.85" class="hint-arrow-line"/>
    </svg>`;
  boardEl.appendChild(arrow);

  // 텍스트 표시
  if (text) showGameToast('💡 ' + text, '', true);

  // 3초 후 제거
  setTimeout(() => {
    if (fromCell) fromCell.classList.remove('hint-highlight');
    if (toCell) toCell.classList.remove('hint-highlight');
    if (arrow.parentNode) arrow.remove();
  }, 3000);
}

function showHintTarget(boardEl, targetR, targetC, gridSize, text) {
  if (!boardEl) return;
  noteHelp(2);
  const cols = gridSize || 8;
  const idx = targetR * cols + targetC;
  const cell = boardEl.querySelectorAll('.board-cell')[idx];
  if (cell) cell.classList.add('hint-highlight');

  if (text) showGameToast('💡 ' + text, '', true);

  setTimeout(() => {
    if (cell) cell.classList.remove('hint-highlight');
  }, 3000);
}

// ===== 전체 경로 힌트 표시 =====
// path: [[r,c], ...] 순서대로 이동할 위치 배열 (첫 번째는 현재 위치)
function showHintPath(boardEl, path, gridSize, text) {
  if (!boardEl || !path || path.length < 2) return;
  const cols = gridSize || 8;
  const cellSize = boardEl.offsetWidth / cols;

  // 경로 셀 하이라이트
  for (let i = 0; i < path.length; i++) {
    const [r, c] = path[i];
    const idx = r * cols + c;
    const cell = boardEl.querySelectorAll('.board-cell')[idx];
    if (cell) cell.classList.add(i === 0 ? 'hint-path-start' : 'hint-path-cell');
  }

  // 화살표 SVG
  let lines = '';
  for (let i = 0; i < path.length - 1; i++) {
    const [fr, fc] = path[i];
    const [tr, tc] = path[i + 1];
    const fx = (fc + 0.5) * cellSize, fy = (fr + 0.5) * cellSize;
    const tx = (tc + 0.5) * cellSize, ty = (tr + 0.5) * cellSize;
    lines += `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}"
      stroke="#43A047" stroke-width="3" stroke-linecap="round"
      marker-end="url(#pathHead)" opacity="0.7" class="hint-path-line"/>`;
  }
  const arrowEl = document.createElement('div');
  arrowEl.className = 'hint-arrow hint-path-overlay';
  arrowEl.innerHTML = `
    <svg width="${boardEl.offsetWidth}" height="${boardEl.offsetHeight}" style="position:absolute;top:0;left:0;pointer-events:none;z-index:15;">
      <defs><marker id="pathHead" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
        <polygon points="0 0, 8 3, 0 6" fill="#43A047"/>
      </marker></defs>
      ${lines}
    </svg>`;
  boardEl.appendChild(arrowEl);

  // 번호 마커
  const markerEl = document.createElement('div');
  markerEl.className = 'hint-path-overlay';
  markerEl.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:16;';
  for (let i = 1; i < path.length; i++) {
    const [r, c] = path[i];
    const badge = document.createElement('div');
    badge.className = 'hint-step-badge';
    badge.style.left = ((c + 0.5) * cellSize) + 'px';
    badge.style.top = ((r + 0.5) * cellSize) + 'px';
    badge.textContent = i;
    markerEl.appendChild(badge);
  }
  boardEl.appendChild(markerEl);

  // 텍스트
  if (text) showGameToast('💡 ' + text, '', true);
}

// moves: [[fromR, fromC, toR, toC], ...] 각 수의 출발/도착 배열 (퍼즐용)
function showHintMoves(boardEl, moves, gridSize, text) {
  if (!boardEl || !moves || moves.length === 0) return;
  const cols = gridSize || 8;
  const cellSize = boardEl.offsetWidth / cols;

  let lines = '';
  for (let i = 0; i < moves.length; i++) {
    const [fr, fc, tr, tc] = moves[i];
    const fx = (fc + 0.5) * cellSize, fy = (fr + 0.5) * cellSize;
    const tx = (tc + 0.5) * cellSize, ty = (tr + 0.5) * cellSize;
    // 출발/도착 하이라이트
    const fromIdx = fr * cols + fc, toIdx = tr * cols + tc;
    const fromCell = boardEl.querySelectorAll('.board-cell')[fromIdx], toCell = boardEl.querySelectorAll('.board-cell')[toIdx];
    if (fromCell) fromCell.classList.add('hint-path-start');
    if (toCell) toCell.classList.add('hint-path-cell');
    lines += `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}"
      stroke="#43A047" stroke-width="3" stroke-linecap="round"
      marker-end="url(#pathHead2)" opacity="0.75" class="hint-path-line"/>`;
  }

  const arrowEl = document.createElement('div');
  arrowEl.className = 'hint-arrow hint-path-overlay';
  arrowEl.innerHTML = `
    <svg width="${boardEl.offsetWidth}" height="${boardEl.offsetHeight}" style="position:absolute;top:0;left:0;pointer-events:none;z-index:15;">
      <defs><marker id="pathHead2" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
        <polygon points="0 0, 8 3, 0 6" fill="#43A047"/>
      </marker></defs>
      ${lines}
    </svg>`;
  boardEl.appendChild(arrowEl);

  // 번호 마커 (도착칸에 표시)
  const markerEl = document.createElement('div');
  markerEl.className = 'hint-path-overlay';
  markerEl.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:16;';
  for (let i = 0; i < moves.length; i++) {
    const [, , tr, tc] = moves[i];
    const badge = document.createElement('div');
    badge.className = 'hint-step-badge';
    badge.style.left = ((tc + 0.5) * cellSize) + 'px';
    badge.style.top = ((tr + 0.5) * cellSize) + 'px';
    badge.textContent = i + 1;
    markerEl.appendChild(badge);
  }
  boardEl.appendChild(markerEl);

  if (text) showGameToast('💡 ' + text, '', true);
}

function showHintUnsolvable() {
  showGameToast('⚠️ ' + t('hintUnsolvable'), '', true);
}

// ===== 초기화 =====
document.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(reg=>{
      window.chessWorkerRegistration=reg;
      const ready=()=>{if(navigator.serviceWorker.controller){window.chessUpdateReady=true;if(state.screen==='home')renderHome();}};
      if(reg.waiting)ready();
      reg.addEventListener('updatefound',()=>{reg.installing?.addEventListener('statechange',()=>{if(reg.waiting)ready();});});
      navigator.serviceWorker.addEventListener('controllerchange',()=>{if(window.chessApplyingUpdate)window.location.reload();});
    }).catch(()=>{});
  }
  applyPreferences();
  workshopUnlockCheck();
  storeRefresh().then(()=>{if(state.screen==='home')renderHome();});
  renderHome();
  showScreen('home');
});

// One dialog contract for learning, choices and settings. Games keep their board layout.
let activityDialog=null;
function closeActivityDialog(resume=true){
  if(!activityDialog)return;
  const {overlay,focus,keydown,onDismiss}=activityDialog;activityDialog=null;
  overlay.remove();document.removeEventListener?.('keydown',keydown);
  const app=document.getElementById('app');if(app)app.inert=false;
  if(focus?.isConnected)focus.focus({preventScroll:true});
  if(resume)onDismiss?.();
}
function showActivityDialog(title,html,actions=[],id='choice-overlay',onDismiss=null){
  closeActivityDialog(false);hideGameToast();
  const overlay=document.createElement('div');if(!overlay.setAttribute)return;
  overlay.id=id;overlay.className='clear-overlay activity-dialog-overlay';
  overlay.innerHTML=`<section class="activity-dialog" role="dialog" aria-modal="true" aria-labelledby="activity-dialog-title"><header><h2 id="activity-dialog-title"></h2><div class="dialog-tools"><button class="dialog-read" aria-label="설명 듣기">🔊</button><button class="dialog-close" aria-label="닫기">✕</button></div></header><div class="activity-dialog-body">${html}</div><footer class="activity-dialog-actions"></footer></section>`;
  overlay.querySelector('h2').textContent=title;
  const keydown=e=>{if(e.key==='Escape'){e.preventDefault();closeActivityDialog();}};
  activityDialog={overlay,focus:document.activeElement,keydown,onDismiss};
  overlay.querySelector('.dialog-close').onclick=()=>closeActivityDialog();
  overlay.querySelector('.dialog-read').onclick=()=>speakGuide(title+' '+overlay.querySelector('.activity-dialog-body').textContent);
  actions.forEach((choice,i)=>{const b=document.createElement('button');b.className='action-btn '+(choice.tone||(i?'secondary':'green'))+(/다음/.test(choice.label)?' progress-action':'');b.textContent=choice.label;b.onclick=()=>{closeActivityDialog(false);choice.action?.();};overlay.querySelector('footer').appendChild(b);});
  document.body.appendChild(overlay);document.getElementById('app').inert=true;
  document.addEventListener('keydown',keydown);(overlay.querySelector('footer button')||overlay.querySelector('button')).focus({preventScroll:true});
}
function showChoice(message,choices,onDismiss=null,title='골라 주세요'){showActivityDialog(title,`<p>${message}</p>`,choices,'choice-overlay',onDismiss);}

function applyAppUpdate(){
  saveActiveSession();const waiting=window.chessWorkerRegistration?.waiting;
  if(waiting){window.chessApplyingUpdate=true;waiting.postMessage({type:'ACTIVATE_UPDATE'});}
}
