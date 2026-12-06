// Situation challenges use actual goals, not one hard-coded sequence.
const PUZZLE_LEVELS = [
  {level:2,name:{ko:'말 잡기',en:'Capture'},hint:'표시된 상대 말을 잡아요'},
  {level:5,name:{ko:'왕 구하기',en:'Rescue the king'},hint:'공격받는 내 왕을 구해요'},
  {level:1,name:{ko:'한 수 체크메이트',en:'Mate in one'},hint:'한 번에 상대 왕을 가둬요'},
  {level:3,name:{ko:'동시에 노리기',en:'Fork'},hint:'말 하나로 둘을 노려요'},
  {level:4,name:{ko:'두 수 체크메이트 · 도전',en:'Mate in two · Challenge'},hint:'두 번 만에 왕을 가둬요'},
];
function puzzleLevelName(level){const l=PUZZLE_LEVELS.find(x=>x.level===level);return (l?.name[currentLang]||l?.name.ko||'').replace(' · 도전','');}
const puzzleSearchCache = new Map();
function puzzleMoveAchieves(before, after, move, puzzle) {
  const [fr,fc,tr,tc]=move;
  if(puzzle.type==='capture') return !!before.board[tr][tc] && (!puzzle.target || (puzzle.target[0]===tr&&puzzle.target[1]===tc));
  if(puzzle.type==='escape') { const k=after.findKing(before.turn); return !!k&&!after.isAttacked(after.board,...k,after.turn); }
  if(puzzle.type.startsWith('checkmate')) return after.status==='checkmate';
  if(puzzle.type==='fork') {
    const targets=[];
    for(let r=0;r<8;r++)for(let c=0;c<8;c++) if(after.board[r][c]?.[0]===after.turn&&pieceAttacks(after.board,tr,tc,r,c))targets.push(after.board[r][c]);
    return targets.length>=2&&targets.some(p=>p[1]==='K');
  }
  return false;
}
function puzzleWinningMoves(game,puzzle,remaining=1) {
  const key=puzzle.id+'|'+game.positionKey()+'|'+remaining;
  if(puzzleSearchCache.has(key))return puzzleSearchCache.get(key);
  const wins=[];
  for(const move of game.allMoves()) {
    const next=game.clone();next.move(...move);
    let ok=puzzleMoveAchieves(game,next,move,puzzle);
    if(!ok&&puzzle.type==='checkmate2'&&remaining>1&&next.status!=='draw') {
      const replies=next.allMoves();
      ok=replies.length>0&&replies.every(reply=>{const b=next.clone();b.move(...reply);return puzzleWinningMoves(b,puzzle,remaining-1).length>0;});
    }
    if(ok)wins.push(move);
  }
  if(puzzleSearchCache.size>5000)puzzleSearchCache.clear();
  puzzleSearchCache.set(key,wins);return wins;
}
function goPuzzleLevelSelect(){showScreen('puzzle');renderPuzzleLevelSelect();}
function renderPuzzleLevelSelect(){
  leaveActivity();
  document.getElementById('screen-puzzle').innerHTML=`<div class="screen-wrap"><div class="screen-header"><button class="back-btn" onclick="goMiniMenu()">← 놀이터</button><h2>한 수 발견</h2></div><p class="section-note">잡기부터 왕 구하기까지, 한 장면씩 해봐요.</p>${savedActivityCard('puzzle')}<div class="content-cards choice-list puzzle-level-list">${PUZZLE_LEVELS.map((l,i)=>{const list=PUZZLES.filter(p=>p.level===l.level),done=list.filter(p=>progressLedger().puzzles[p.id]).length;return `<button class="content-card choice-card puzzle-level-card" onclick="requestNewActivity('puzzle',()=>goPuzzleLevel(${l.level}))"><span class="choice-icon" aria-hidden="true">${['🎯','🛟','👑','🍴','🏆'][i]}</span><span class="choice-text"><strong>${l.name[currentLang]||l.name.ko}</strong><span>${done?`${done}/${list.length} 해결`:`${list.length}개 장면`} · ${l.hint}</span></span><span class="choice-arrow" aria-hidden="true">›</span></button>`;}).join('')}</div></div>`;
}
function openPuzzleScene(id){const index=PUZZLES.findIndex(p=>p.id===id);if(index<0)return;showScreen('puzzle');state.puzzleIndex=index;state.puzzleLevel=PUZZLES[index].level;renderPuzzle();}
function goPuzzleLevel(level){showScreen('puzzle');state.puzzleLevel=level;state.puzzleIndex=PUZZLES.findIndex(p=>p.level===level);renderPuzzle();}
function renderPuzzle(){
  beginActivity('puzzle',{index:state.puzzleIndex,id:PUZZLES[state.puzzleIndex].id});
  cancelActivityCallbacks();
  const p=PUZZLES[state.puzzleIndex];
  state.puzzleGame=ChessGame.fromFEN(p.fen);state.puzzleSelected=null;state.puzzleValidMoves=[];
  state.puzzleSolved=false;state.puzzleFailed=false;state.puzzleMoveCount=0;state.puzzleWaiting=false;
  state.puzzleNotice='';state.puzzleRun=(state.puzzleRun||0)+1;
  renderPuzzleBoard();
}
function renderPuzzleBoard(){
  saveActiveSession();
  const p=PUZZLES[state.puzzleIndex],g=state.puzzleGame;
  const group=PUZZLES.filter(q=>q.level===p.level),pos=group.indexOf(p),next=group[pos+1];
  let cells='';
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const pc=g.board[r][c];let cls='board-cell '+((r+c)%2?'dark':'light');
    if(state.puzzleSelected?.[0]===r&&state.puzzleSelected?.[1]===c)cls+=' selected';
    if(state.puzzleValidMoves.some(([mr,mc])=>mr===r&&mc===c))cls+=' move-hint';
    if(state.puzzleSolved&&p.type==='fork'&&g.lastMove&&pc?.[0]==='b'&&pieceAttacks(g.board,g.lastMove[2],g.lastMove[3],r,c))cls+=' goal-cell';
    if(p.target?.[0]===r&&p.target?.[1]===c&&!state.puzzleSolved)cls+=' goal-cell';
    if(pc?.[1]==='K'&&(g.status==='check'||g.status==='checkmate')&&pc[0]===g.turn)cls+=' danger-cell';
    cells+=`<div class="${cls}" onclick="puzzleClick(${r},${c})">${pc?getPieceSVG(pc):''}${p.target?.[0]===r&&p.target?.[1]===c&&!state.puzzleSolved?'<span class="target-badge" aria-label="잡을 목표 말">⚑</span>':''}</div>`;
  }
  renderGameScreen('screen-puzzle', `<div class="screen-wrap"><div class="screen-header"><button class="back-btn" onclick="state.puzzleRun++;renderPuzzleLevelSelect()">← 장면 고르기</button><h2>${puzzleLevelName(p.level)} ${pos+1}/${group.length}</h2></div>
    <div class="status-msg ${state.puzzleSolved?'success':''}" role="status">${state.puzzleSolved?({capture:'목표 말을 잡았어요! ✓ 완료 도장',escape:'왕을 안전하게 했어요! ✓ 완료 도장',fork:'왕과 다른 말을 동시에 노리고 있어요! ✓ 완료 도장',checkmate:'왕이 공격받고 피할 수도 없어요. 체크메이트! ✓',checkmate2:'어떤 응수에도 메이트를 만들었어요! ✓'})[p.type]:p.desc[currentLang]||p.desc.ko}</div>
    <div class="chess-board">${cells}</div><div class="mission-speech" aria-live="polite">${state.puzzleWaiting?'상대가 움직여요. 잠깐 살펴봐요.':''}</div>
    <div class="mission-actions">${!state.puzzleSolved?`<button class="icon-btn" onclick="puzzleUndo()" ${!state.actionHistory?.length||state.puzzleWaiting?'disabled':''}>↶ 되돌리기</button><button class="icon-btn" onclick="puzzleHint()" ${state.puzzleWaiting?'disabled':''}>💡 한 수 보기</button>`:''}<button class="icon-btn" onclick="requestNewActivity('puzzle',renderPuzzle)">🔄 다시</button></div>
    ${state.puzzleSolved?finishLinks(next?`openPuzzleScene('${next.id}')`:'renderPuzzleLevelSelect()',next?'다음 장면':'다른 기술 발견하기',`<button class="text-button" onclick="enterActivity('${p.level===5?'survival':'defense'}')">${p.level===5?'왕을 지키는 놀이로':'잡는 놀이로'}</button>`):''}</div>`);
}
function puzzleClick(r,c){
  if(state.puzzleSolved||state.animating||state.puzzleWaiting||state.puzzleGame.turn!=='w')return;
  const p=PUZZLES[state.puzzleIndex],g=state.puzzleGame;
  if(state.puzzleSelected&&state.puzzleValidMoves.some(([mr,mc])=>mr===r&&mc===c)){
    const [fr,fc]=state.puzzleSelected,move=[fr,fc,r,c];
    const remaining=(p.type==='checkmate2'?2:1)-state.puzzleMoveCount;
    if(!puzzleWinningMoves(g,p,remaining).some(m=>m.every((v,i)=>v===move[i]))){
      const preview=g.clone();preview.move(...move);
      state.puzzleNotice=p.type.startsWith('checkmate')?(preview.status==='check'?'왕이 아직 피할 수 있어요. 다른 길을 찾아봐요.':'아직 체크메이트가 아니에요. 다른 수를 둘 수 있어요.'):
        p.type==='fork'?'왕과 다른 말을 동시에 노려야 해요. 다른 칸을 살펴봐요.':p.type==='capture'?'깃발이 있는 상대 말을 찾아봐요.':'아직 왕이 위험해요.';
      state.puzzleSelected=null;state.puzzleValidMoves=[];renderPuzzleBoard();return;
    }
    rememberAction();
    const before=g.clone();
    const pc=g.board[fr][fc],el=document.querySelector('#screen-puzzle .chess-board');
    g.move(...move);state.puzzleMoveCount++;state.puzzleSelected=null;state.puzzleValidMoves=[];state.puzzleNotice='';
    const solved=puzzleMoveAchieves(before,g,move,p);
    state.puzzleSolved=solved;state.puzzleWaiting=!solved;
    if(solved)savePuzzleStars(p.level,state.puzzleIndex,1);
    saveActiveSession();
    animateMove(el,fr,fc,r,c,pc,()=>{
      renderPuzzleBoard();
      if(solved)spawnParticles();
      else {const run=state.puzzleRun;laterInScreen(()=>{if(run!==state.puzzleRun)return;doPuzzleAiMove();state.puzzleWaiting=false;renderPuzzleBoard();},650);}
    });return;
  }
  if(state.puzzleSelected&&g.board[r][c]?.[0]!=='w'){state.puzzleNotice=explainPlayMove(g,...state.puzzleSelected,r,c);renderPuzzleBoard();return;}
  const pc=g.board[r][c];state.puzzleSelected=pc?.[0]==='w'?[r,c]:null;
  state.puzzleValidMoves=state.puzzleSelected?g.legalMoves(r,c):[];renderPuzzleBoard();
}
function puzzleUndo(){ undoActivity(); }
function puzzleHint(){
  if(state.puzzleSolved||state.puzzleWaiting)return;
  const p=PUZZLES[state.puzzleIndex],m=puzzleWinningMoves(state.puzzleGame,p,(p.type==='checkmate2'?2:1)-state.puzzleMoveCount)[0];
  if(m)showHintArrow(document.querySelector('#screen-puzzle .chess-board'),...m,8,'이 한 수를 직접 움직여 봐요.');
}
function doPuzzleAiMove(){
  const g=state.puzzleGame,p=PUZZLES[state.puzzleIndex];
  const replies=g.allMoves().map(m=>{const b=g.clone();b.move(...m);return {m,count:puzzleWinningMoves(b,p,1).length};}).sort((a,b)=>a.count-b.count);
  if(replies.length)g.move(...replies[0].m);
}
