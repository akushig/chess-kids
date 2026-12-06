// Game shell: main screens fit one screen without vertical scrolling, and turned-around pieces stay inside their squares.
const {chromium}=require(process.env.CHESS_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const output=process.env.CHESS_SHELL_QA_OUTPUT||'/tmp/chess-shell-qa';
fs.mkdirSync(output,{recursive:true});
const SCREENS=[
 ['home','showScreen("home");renderHome()'],
 ['study','goStudy()'],
 ['playground','goMiniMenu()'],
 ['play setup','goPlay()'],
 ['play computer','playStart();state.play.mode="ai";renderPlay()'],
 ['play together','playStart();state.play.mode="friend";renderPlay()'],
 ['mission','goMissionPlay("R",2)'],
 ['puzzle','goPuzzleLevel(2)'],
 ['knight tour','goKnightTour(0,"tour")'],
 ['records','goReward()'],
 ['workshop','goWorkshop("skin")'],
 ['lessons','goLessons()'],
 ['course','goCourse()'],
 ['collector','goCollector(0)'],
];
// Every piece picture must be centred inside its own square (no piece pushed out of view).
async function piecesInside(page){
 return page.evaluate(()=>[...document.querySelectorAll('.screen.active .chess-board .board-cell')].filter(c=>c.querySelector('svg,img')).filter(c=>{
  const a=c.getBoundingClientRect(),k=c.querySelector('svg,img').getBoundingClientRect(),x=k.x+k.width/2,y=k.y+k.height/2;
  return !(x>a.left&&x<a.right&&y>a.top&&y<a.bottom);
 }).length);
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHESS_BROWSER_EXECUTABLE?{executablePath:process.env.CHESS_BROWSER_EXECUTABLE}:{})});
 const errors=[],checks=[];
 try{
  for(const [width,height] of [[360,640],[375,667],[390,844],[768,1024],[1280,800],[844,390]]){
   const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block'}),page=await context.newPage();
   page.on('pageerror',e=>errors.push(`${width}x${height}: ${e.message}`));
   await page.route('https://fonts.googleapis.com/**',r=>r.abort());
   await page.goto(process.env.CHESS_TEST_URL||'http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
   await page.evaluate(()=>{writeData('preferences',{motion:false,voice:false});applyPreferences();});
   for(const [label,code] of SCREENS){
    await page.evaluate(code);await page.waitForTimeout(120);
    const m=await page.evaluate(()=>{const w=document.querySelector('.screen.active > .screen-wrap, .screen.active > .home-wrap');return {page:document.documentElement.scrollHeight-innerHeight,inner:w.scrollHeight-w.clientHeight,wide:document.documentElement.scrollWidth-innerWidth};});
    assert.ok(m.page<=1,`${width}x${height} ${label}: page scrolls ${m.page}px`);
    assert.ok(m.inner<=1,`${width}x${height} ${label}: content needs ${m.inner}px of vertical scrolling`);
    assert.ok(m.wide<=1,`${width}x${height} ${label}: horizontal overflow ${m.wide}px`);
    if(await page.locator('.screen.active .chess-board').count()){
     const box=await page.locator('.screen.active .chess-board').boundingBox();
     assert.ok(box.width>=200,`${width}x${height} ${label}: board too small (${box.width})`);
     assert.ok(box.y+box.height<=height+1,`${width}x${height} ${label}: board below the screen`);
    }
    checks.push(`${width}x${height} ${label}`);
   }
   // Home lobby shows off the pieces being worn: inside the stage, not covering the logo or menus, tap opens the 12-piece view.
   await page.evaluate(()=>{setSkin('cosmic');showScreen('home');renderHome();});await page.waitForTimeout(80);
   const show=await page.evaluate(()=>{const box=r=>r.getBoundingClientRect(),hit=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
    const sc=document.querySelector('#screen-home .skin-showcase'),st=box(document.querySelector('#screen-home .lobby-stage')),r=box(sc);
    return {label:sc.querySelector('.sc-plaque b').textContent,skin:sc.querySelector('.sc-hero svg').dataset.spriteSkin,inside:r.top>=st.top-1&&r.bottom<=st.bottom+1&&r.right<=innerWidth,
     logo:hit(r,box(document.querySelector('#screen-home .game-logo'))),menu:hit(r,box(document.querySelector('#screen-home .lobby-bottom'))),h:r.height,stage:st.height};});
   assert.equal(show.skin,'cosmic',`${width}x${height} showcase wears the current skin`);
   assert.equal(show.label,'우주 탐사대',`${width}x${height} showcase names the current skin`);
   assert.ok(show.inside&&!show.logo&&!show.menu,`${width}x${height} showcase fits the lobby stage without covering logo or menus ${JSON.stringify(show)}`);
   assert.ok(show.h>=Math.min(120,show.stage*.8),`${width}x${height} showcase is big enough to enjoy (${show.h} in a ${show.stage}px stage)`);
   await page.locator('#screen-home .skin-showcase').click();
   assert.equal(await page.locator('#skin-detail-overlay .detail-piece').count(),12,'showcase opens the 12-piece view');
   await page.getByRole('button',{name:'다른 말도 구경하기'}).click();
   assert.equal(await page.evaluate(()=>state.screen),'workshop','showcase view leads to the workshop to see other pieces');
   await page.evaluate(()=>setSkin('royal'));
   // Home is always the same three rows; a saved battle only adds a sticker and moves nothing. Study | playground are the same size.
   const homeRows=()=>page.evaluate(()=>{showScreen('home');renderHome();return ['.quest-card','.destination-study','.destination-games','.hero-play'].map(sel=>{const r=document.querySelector('#screen-home '+sel).getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)];});});
   await page.evaluate(()=>{const s=readData('sessions',{});delete s.play;writeData('sessions',s);});
   const rowsEmpty=await homeRows();
   assert.deepEqual(rowsEmpty[1].slice(1),rowsEmpty[2].slice(1),`${width}x${height} study and playground doors are the same size`);
   await page.evaluate(()=>{playStart({mode:'ai',level:0});playCommitMove([6,4,4,4]);saveActiveSession();leaveActivity();});
   const rowsSaved=await homeRows();
   assert.deepEqual(rowsSaved,rowsEmpty,`${width}x${height} a saved battle moves nothing on home`);
   assert.equal(await page.locator('#screen-home .hero-sticker').count(),1,'saved battle shows only a sticker');
   assert.equal(await page.locator('#screen-home .hero-play b').innerText(),'체스 대전','the big button stays a start button');
   // The play setup keeps the start button as the only big yellow action; the saved game is a quiet white row.
   await page.evaluate(()=>goPlay());
   assert.equal(await page.locator('#screen-play .saved-quiet').count(),1);
   assert.equal(await page.locator('#screen-play .action-btn.green').count(),0,`${width}x${height} no green continue button on the play setup`);
   await page.locator('#screen-play .play-start').click();
   assert.equal(await page.locator('#choice-overlay').count(),0,'a new game starts without a continue-or-replace question');
   assert.equal(await page.evaluate(()=>state.actionHistory.length),0);
   await page.evaluate(()=>leaveActivity());
   // Dialogs stop at a readable width on tablets and computers; phones keep the full width.
   for(const [label,open,max] of [['choice',()=>showChoice('테스트',[{label:'예'},{label:'아니요'}]),460],['settings',()=>openFamilySettings(),560],['skin',()=>openSkinDetail('royal'),520]]){
    await page.evaluate(open);
    const w=await page.evaluate(()=>document.querySelector('.activity-dialog').getBoundingClientRect().width);
    assert.ok(w<=max+1,`${width}x${height} ${label} dialog is ${w}px wide (max ${max})`);
    assert.ok(w>=Math.min(max,width-24)-8,`${width}x${height} ${label} dialog uses the phone width (${w})`);
    await page.evaluate(()=>closeActivityDialog(false));
   }
   // Playground: all eight games on one page, every tile the same size.
   await page.evaluate(()=>goMiniMenu());
   const tiles=await page.evaluate(()=>[...document.querySelectorAll('#screen-mini .playground-tile')].map(t=>{const r=t.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height),r.bottom<=innerHeight+1];}));
   assert.equal(tiles.length,8);assert.ok(tiles.every(t=>t[0]===tiles[0][0]&&t[1]===tiles[0][1]&&t[2]),`${width}x${height} playground tiles are equal and on screen ${JSON.stringify(tiles)}`);
   // Face to face: the black side is turned around and must still show every piece.
   await page.evaluate(()=>{playStart({mode:'friend',face:true});state.play.mode='friend';state.play.face=true;renderPlay();});
   assert.ok(await page.locator('#screen-play .chess-board.face-to-face').count(),'face-to-face board');
   assert.equal(await piecesInside(page),0,`${width}x${height} face-to-face pieces stay in their squares`);
   // Two devices: the second player sees the board turned around.
   await page.evaluate(()=>{showScreen('play');document.getElementById('screen-play').innerHTML='<div class="screen-wrap">'+playBoardHTML(false,true)+'</div>';});
   assert.equal(await piecesInside(page),0,`${width}x${height} flipped board pieces stay in their squares`);
   // Extra panels open as a bottom sheet and close from the dimmed backdrop.
   await page.evaluate(()=>goPlay());
   await page.locator('.play-variants>summary').click();
   const sheet=await page.locator('.play-variants').evaluate(el=>({pos:getComputedStyle(el.querySelector(':scope > .sheet-body')).position,open:el.open,row:getComputedStyle(el).position}));
   assert.deepEqual(sheet,{pos:'fixed',open:true,row:'static'},'disclosure contents open as a sheet while its row stays in place');
   await page.mouse.click(Math.round(width/2),8);
   // Every row inside a sheet has an opaque background (the castling note used to show the page through it).
   // Opening a sheet never moves anything behind it (no text pops in, nothing is pushed down).
   const layout=()=>page.evaluate(()=>[...document.querySelectorAll('#screen-play .screen-wrap *')].filter(e=>!e.closest('.sheet-body')&&e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return Math.round(r.x)+','+Math.round(r.y)+','+Math.round(r.width)+','+Math.round(r.height);}).join('|'));
   const beforeOpen=await layout();
   await page.locator('#play-board-settings>summary').click();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   assert.equal(await layout(),beforeOpen,`${width}x${height} opening board settings keeps the screen behind it still`);
   const body=page.locator('#play-board-settings > .sheet-body');
   assert.ok(!/rgba\(0, 0, 0, 0\)|transparent/.test(await body.evaluate(e=>getComputedStyle(e).backgroundColor)),`${width}x${height} sheet is opaque`);
   const sheetBox=await body.boundingBox();
   assert.ok(sheetBox.y+sheetBox.height<=height+1,`${width}x${height} sheet stays on screen`);
   await page.locator('#play-board-settings .play-chip').first().click();
   assert.equal(await page.locator('#play-board-settings').evaluate(el=>el.open),true,'changing a setting keeps the sheet open');
   await page.locator('#play-board-settings .sheet-close').click();
   assert.equal(await page.locator('#play-board-settings').evaluate(el=>el.open),false,'the close button closes the sheet');
   assert.equal(await page.locator('.play-variants').evaluate(el=>el.open),false,'backdrop closes the sheet');
   // Saved-game cards on top of the play setup still fit (the screen compacts itself instead of scrolling).
   await page.evaluate(async()=>{requestNewActivity('play',playStart);await new Promise(r=>setTimeout(r,150));playClick(6,4);playClick(4,4);await new Promise(r=>setTimeout(r,300));saveActiveSession();leaveActivity();
    window.__netCard=netSavedCardHTML;window.netSavedCardHTML=()=>'<button class="content-card choice-card net-saved-card"><span class="choice-icon" aria-hidden="true">📡</span><span class="choice-text"><strong>플레이어 1와 두던 대국 이어 두기</strong><span>0수째 · 친구 차례예요 · 🔎 친구 찾는 중</span></span></button>';});
   for(const mode of ['ai','friend','net']){
    await page.evaluate(mode=>{goPlay();playSetOption('mode',mode);},mode);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const over=await page.evaluate(()=>{const w=document.querySelector('.screen.active > .screen-wrap');return w.scrollHeight-w.clientHeight;});
    if(height>=600)assert.ok(over<=1,`${width}x${height} play setup with saved games (${mode}): ${over}px to scroll`);
   }
   await page.evaluate(()=>{window.netSavedCardHTML=window.__netCard;leaveActivity();});
   // Knight tour opened with its settings panel already open still gets a full-size board, and the settings open as a sheet.
   const fullKnight=await page.evaluate(()=>{goKnightTour(2,'tour');return document.querySelector('.screen.active .chess-board').getBoundingClientRect().width;});
   const openKnight=await page.evaluate(()=>{state.kt.settingsOpen=true;boardStageSizes.clear();boardStageMemo=null;renderKnightTour();return document.querySelector('.screen.active .chess-board').getBoundingClientRect().width;});
   assert.ok(Math.abs(fullKnight-openKnight)<1,`${width}x${height} knight board keeps its size with settings open first: ${fullKnight} -> ${openKnight}`);
   assert.equal(await page.locator('.kt-settings > .sheet-body').evaluate(el=>getComputedStyle(el).position),'fixed','knight settings open as a sheet');
   await page.evaluate(()=>{state.kt.settingsOpen=false;renderKnightTour();});
   // Sideways lists have big ◀ ▶ buttons that turn pages (children often miss a sideways swipe).
   await page.evaluate(()=>goWorkshop('skin'));await page.waitForTimeout(120);
   const nextBtn=page.locator('#screen-workshop .pager-next');
   assert.ok((await nextBtn.boundingBox()).height>=44,'page buttons are big enough to tap');
   if(await nextBtn.isEnabled()){await nextBtn.click();await page.waitForFunction(()=>!document.querySelector('#screen-workshop .pager-prev').disabled,null,{timeout:5000});assert.ok(await page.evaluate(()=>document.querySelector('#screen-workshop .workshop-grid').scrollLeft>10),'next page button turns the page');}
   // Records: an unlocked skin card changes the pieces in one tap.
   await page.evaluate(()=>goReward());
   const target=await page.evaluate(()=>SKIN_ORDER.find(n=>n!==currentSkin&&isSkinUnlocked(n)&&workshopSkinVisible(n)));
   await page.evaluate(n=>rewardPickSkin(n),target);
   assert.equal(await page.locator('#skin-detail-overlay .detail-piece').count(),12,'records card opens a large preview first');
   assert.notEqual(await page.evaluate(()=>currentSkin),target,'preview alone does not change the skin');
   const piece=await page.locator('#skin-detail-overlay .detail-piece').first().boundingBox();
   assert.ok(piece.width>=Math.min(70,width/6),`${width}x${height} preview pieces are large (${piece.width})`);
   await page.getByRole('button',{name:'이 말 입기',exact:true}).click();
   assert.equal(await page.evaluate(()=>[currentSkin,state.screen].join()),target+',reward','equip from the preview keeps the records screen');
   await page.evaluate(()=>{setSkin('royal');hideGameToast();});
   if(width===375)for(const [name,code] of [['home','showScreen("home");renderHome()'],['workshop','goWorkshop("skin")'],['play','playStart();state.play.mode="friend";renderPlay()']]){await page.evaluate(code);await page.waitForTimeout(150);await page.screenshot({path:`${output}/${name}-375.png`,animations:'disabled'});}
   await context.close();
  }
  assert.deepEqual(errors,[],'no browser errors');
  fs.writeFileSync(`${output}/results.json`,JSON.stringify({checks,errors},null,2));
  console.log(`Game shell QA passed: ${checks.length} screen checks at 6 sizes, home rows fixed, quiet continue, dialog widths, playground tiles, home piece showcase, turned pieces visible, sheets close, saved cards fit, knight board, skin preview, page buttons.`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
