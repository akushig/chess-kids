function miniArt(piece){return getPieceSVGForSkin('royal',piece,72);}
function goMiniMenu(){leaveActivity();showScreen('mini');renderMiniMenu();}
// 놀이터: 탭 없이 놀이 8개를 같은 모양 타일로 한 화면에. 묶음 이름은 타일 위 작은 딱지로만.
function renderMiniMenu(){
  state.miniOrigin='mini';
  const games=[
    ['knight','wN','기사의 여행','나이트 투어 · 모든 칸 밟기','탐험','mini-green'],
    ['puzzle','wQ','한 수 발견','잡기 · 왕 구하기 · 메이트','탐험','mini-purple'],
    ['collector','wB','별 모으기','말을 움직여 별 모으기','길찾기','mini-orange'],
    ['bomb','wR','이동 수 도전','숫자 안에 목표 닿기','길찾기','mini-orange'],
    ['defense','wP','성 지키기','다가오는 말 잡기','잡기와 안전','mini-blue'],
    ['survival','wK','왕 지키기','공격 피해 깃발 모으기','잡기와 안전','mini-red'],
    ['solo','bQ','잡아서 하나 남기기','서로 잡아 하나만 남기기','새로운 도전','mini-purple'],
    ['challenge','bN','내가 만든 도전장','나이트 길을 만들어 건네기','새로운 도전','mini-blue'],
  ];
  document.getElementById('screen-mini').innerHTML=`<div class="screen-wrap browse-screen playground-screen">${browseHeading('mini','놀이터')}<div class="playground-grid">${games.map(([kind,piece,name,desc,tag,color])=>`<button class="menu-btn playground-tile ${color}" onclick="enterActivity('${kind}')" aria-label="${name} · ${desc}"><span class="tile-in"><span class="tile-tag">${tag}</span><span class="menu-icon" aria-hidden="true">${miniArt(piece)}</span><span class="tile-text"><span class="menu-title">${name}</span><span class="menu-sub">${desc}</span></span></span></button>`).join('')}</div><button class="text-button playground-more" onclick="openMatchGames()">${uiIcon('people',18)} 대전 놀이 · 원정대 · 팀 체스 · 장면 대전</button></div>`;
}
// 대전 놀이 묶음은 창으로: 카드를 누르면 창이 닫히고 그 놀이로 간다.
function openMatchGames(){
  showActivityDialog('대전 놀이',`<div class="match-games" onclick="if(event.target.closest('button'))closeActivityDialog(false)">${playContentMenuHTML()}</div>`,[{label:'닫기',action:()=>{},tone:'secondary'}],'match-overlay');
}
