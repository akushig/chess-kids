// Home keeps three destinations; detailed choices live in their own collections.
function renderHome() {
  if(state.activeKind)leaveActivity();
  state.miniOrigin='home';
  const saved=getSavedSession(),profile=profileInfo();
  const resume=saved&&!saved.complete&&SESSION_KEYS[saved.kind];
  const recommendation=recommendedActivity(),showCard=resume||!recommendation.fallback;
  const nextSkin=readData('pending_skin',null),stars=getAllStars(),name=profileText(profile.name),title=workshopTitle(),fresh=readData('workshop_new',null);
  const play=homeEntryDetail('play'),knight=homeEntryDetail('knight'),learn=homeEntryDetail('mission');
  const notices=[
    window.chessUpdateReady?'<button class="new-skin-card" onclick="applyAppUpdate()">새 버전이 있어요 · 저장하고 업데이트</button>':'',
    netHomeCardHTML(),
    nextSkin?`<button class="new-skin-card" onclick="safeStore.removeItem('pending_skin');openSkinDetail('${nextSkin}')">새로운 꾸미기를 얻었어요! 지금 입혀보기</button>`:'',
    Array.isArray(fresh)&&fresh.length?`<button class="new-skin-card" onclick="goWorkshop()">공방에 새 꾸미기: ${fresh.map(profileText).join(', ')}</button>`:'',
  ].filter(Boolean).join('');
  const quest=showCard?`<button class="resume-card quest-card" onclick="${resume?'resumeActivity()':recommendation.action}"><span class="quest-badge" aria-hidden="true">${resume?'▶':'!'}</span><span class="resume-text"><strong>${resume?'이어서 놀기':recommendation.title}</strong><small>${resume?ACTIVITY_NAMES[saved.kind]+' · 하던 판이 기다리고 있어요.':recommendation.description}</small></span><span class="card-verb">${resume?'계속':'가기'}</span></button>`:'';
  document.getElementById('screen-home').innerHTML=`<main class="home-wrap game-lobby">
    <header class="home-topbar hud"><button class="profile-button home-profile" onclick="openFamilySettings()" aria-label="프로필 · 설정 · ${name}"><span class="home-avatar" aria-hidden="true">${profile.icon}</span><span class="hud-who"><span class="home-profile-name">${name}</span><small class="home-title-chip">${title.icon||''} ${title.name}</small></span></button><div class="home-top-actions"><button class="home-chip home-stars hud-stars" onclick="goReward()" aria-label="내 별 ${stars}개와 완료 기록"><span aria-hidden="true">⭐</span><b>${stars}</b></button><button class="hud-gear" onclick="openFamilySettings()" aria-label="설정">${uiIcon('settings',22)}</button></div></header>
    ${notices?`<div class="home-notices">${notices}</div>`:''}
    <section class="home-hero lobby-stage" aria-labelledby="home-hero-title"><h1 id="home-hero-title" class="game-logo"><span>어린이</span><b>체스</b></h1><p class="lobby-tagline">작은 한 수, 큰 세상</p></section>
    <div class="lobby-bottom">
      ${quest}
      ${ongoingActivities().length?'<button class="text-button home-saved-all" onclick="openSavedActivities()">하던 놀이 모두 보기</button>':''}
      <div class="home-destinations">
        <button class="destination-card destination-knight knight-spotlight" onclick="enterActivity('knight')">${gameIcon('journey',58)}<strong>기사의 여행</strong><small>${knight.saved?'<b class="menu-saved">▶ 이어하기</b> ':''}${knight.desc}</small></button>
        <button class="destination-card destination-study" onclick="goStudy()">${gameIcon('learn',58)}<strong>차근차근 배우기</strong><small>${learn.saved?learn.desc:'첫걸음부터 승급까지'}</small></button>
        <button class="destination-card destination-games" onclick="goMiniMenu()">${gameIcon('playground',58)}<strong>마음껏 놀기</strong><small>탐험과 퍼즐 놀이터</small></button>
      </div>
      <button class="hero-play" onclick="goPlay()">${gameIcon('battle',62)}<span><b>체스 대전${play.saved?' 이어하기':''}</b><small${play.saved?' class="hero-save-detail"':''}>${play.desc}</small></span></button>
    </div>
    ${browseNav('home')}
    <footer class="app-version">v${APP_VERSION}</footer></main>`;
}
// Each primary entry says what one tap will do: continue its own saved board or begin.
function homeEntryDetail(kind){
  const saved=activitySaved(kind),open=saved&&!saved.complete,v=open?saved.snapshot.values:null;
  if(kind==='play')return {saved:open,desc:open?playSavedDetail(v.play):'컴퓨터 10단계 · 가족과 함께 두기'};
  if(kind==='knight')return {saved:open,desc:open?knightSavedDetail(v.kt):'나이트 투어 · 모든 칸을 한 번씩'};
  const next=MISSIONS.R.findIndex((m,i)=>!m.optional&&!isMissionCleared('R',i));
  return {saved:open,desc:open?`${t(PIECE_NAMES[v.missionPiece])} ${v.missionIdx+1}단계 · 모험`:next>=0?'룩부터 말 움직임을 한 걸음씩':'배우고 싶은 말을 골라요'};
}
// ===== 스킨 컬렉션 모달 =====
function openSkinSelector() {
  const allStars = getAllStars();
  const cards = SKIN_ORDER.filter(name => typeof workshopSkinVisible !== 'function' || workshopSkinVisible(name)).map(name => {
    const meta = SKIN_META[name];
    const isActive = currentSkin === name;
    const unlocked = isSkinUnlocked(name);
    const required = SKIN_UNLOCK[name] || 0;
    const preview = ['wK','wQ','wR','bK','bQ','bR'].map(p =>
      `<div class="skin-piece-cell">${getPieceSVGForSkin(name, p, 28)}</div>`
    ).join('');

    let badge = '';
    if (isActive) badge = `<div class="skin-badge skin-badge-active">${t('skinCurrent')}</div>`;
    else if (!unlocked) badge = `<div class="skin-badge skin-badge-locked">${t('skinLocked')}</div>`;

    let progress = '';
    if (!unlocked) {
      const pct = Math.min(100, Math.round(allStars / required * 100));
      progress = `<div class="skin-progress-wrap">
        <div class="skin-progress-bar"><div class="skin-progress-fill" style="width:${pct}%"></div></div>
        <div class="skin-progress-text">⭐ ${allStars}/${required}</div>
      </div>`;
    }

    return `
      <button class="skin-card ${isActive ? 'active' : ''} ${!unlocked ? 'locked' : ''}"
        onclick="openSkinDetail('${name}')">
        <div class="skin-preview">${preview}</div>
        <div class="skin-name">${t(meta.nameKey)}</div>
        ${badge}
        ${progress}
      </button>
    `;
  }).join('');

  const next = getNextLockedSkin();
  const nextHint = next ? `<div class="skin-next-hint">⭐ ${next.remaining}${t('rewardStarsNeeded')} → ${t(SKIN_META[next.name].nameKey)}</div>` : '';

  showActivityDialog(t('skinSelectTitle'),`<p>모든 말 스킨을 무료로 선택할 수 있어요.</p>${nextHint}<div class="skin-grid">${cards}</div>`,[{label:'꾸미기 마치기',action:()=>{}}],'skin-overlay');
}

// ===== 스킨 상세보기 모달 =====
// 카드를 누르면 먼저 크게 미리 본다: 지금 고른 판 색 위에 백·흑 12종을 놓고, '이 말 입기'를 눌러야 바뀐다.
function openSkinDetail(name, fromWorkshop = false) {
  if (!workshopSkinVisible(name)) return;
  closeActivityDialog(false);
  const meta = SKIN_META[name], isActive = currentSkin === name, unlocked = isSkinUnlocked(name);
  const required = SKIN_UNLOCK[name] || 0, allStars = getAllStars();
  const d = typeof workshopData === 'function' ? workshopData() : {};
  const board = (typeof WORKSHOP_BOARDS !== 'undefined' && (WORKSHOP_BOARDS.find(x => x.id === d.board && workshopBoardOpen(x)) || WORKSHOP_BOARDS[0])) || { light: '#F5DEB3', dark: '#C4944A', border: '#8B6914' };
  const pieces = ['wK','wQ','wR','wB','wN','wP','bK','bQ','bR','bB','bN','bP'];
  const names = { K: t('pieceKing'), Q: t('pieceQueen'), R: t('pieceRook'), B: t('pieceBishop'), N: t('pieceKnight'), P: t('piecePawn') };
  const grid = pieces.map((p, i) => `<div class="detail-piece" style="background:${(Math.floor(i / 4) + i % 4) % 2 ? board.dark : board.light}"><div class="detail-piece-svg">${getPieceSVGForSkin(name, p, 96)}</div><div class="detail-piece-label">${p[0] === 'w' ? '흰' : '검은'} ${names[p[1]]}</div></div>`).join('');
  let actionBtn;
  if (!unlocked) {
    const pct = Math.min(100, Math.round(allStars / required * 100));
    actionBtn = `<div class="detail-lock-info"><div class="detail-lock-icon">🔒</div><div class="detail-lock-text">${t('skinUnlockAt').replace('{n}', required)}</div><div class="skin-progress-wrap"><div class="skin-progress-bar"><div class="skin-progress-fill" style="width:${pct}%"></div></div><div class="skin-progress-text">⭐ ${allStars} / ${required}</div></div></div>`;
  } else if (isActive) {
    actionBtn = `<div class="detail-now">✓ 지금 이 말을 쓰고 있어요</div>`;
  } else {
    actionBtn = `<button class="action-btn orange detail-equip-btn" onclick="skinEquipFromDetail('${name}')">이 말 입기</button>`;
  }
  showActivityDialog(t(meta.nameKey), `<p class="detail-sub">${meta.styleLabel || '무료 · 모션 포함'} · 미리보기예요. 아직 바뀌지 않았어요.</p><div class="detail-grid skin-board-preview" style="border-color:${board.border}">${grid}</div><div class="detail-action">${actionBtn}</div>`,
    [fromWorkshop ? { label: '공방으로 돌아가기', action: () => {} } : { label: '닫기', action: () => {} }], 'skin-detail-overlay');
}
// 미리보기에서 입으면 창을 닫고, 보던 화면(기록·공방·홈)을 그 자리에서 새로 그린다.
function skinEquipFromDetail(name) {
  if (!isSkinUnlocked(name) || !workshopSkinVisible(name)) return;
  setSkin(name); closeActivityDialog(false); refreshAfterSkin();
  showGameToast(`${t(SKIN_META[name].nameKey)} 말을 입었어요!`);
}
function refreshAfterSkin() {
  if (state.screen === 'reward') {
    const left = document.querySelector('#screen-reward .roadmap-list')?.scrollLeft || 0;
    goReward(); const next = document.querySelector('#screen-reward .roadmap-list'); if (next) next.scrollLeft = left;
  } else if (state.screen === 'workshop') renderWorkshop();
  else if (state.screen === 'home') renderHome();
}

function closeSkinDetail(){closeActivityDialog();}

function selectSkin(name) {
  if (!isSkinUnlocked(name)) return;
  setSkin(name); closeActivityDialog(false); refreshAfterSkin();
}

function closeSkinSelector(){closeActivityDialog();}
