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
   const sheet=await page.locator('.play-variants').evaluate(el=>({pos:getComputedStyle(el).position,open:el.open}));
   assert.deepEqual(sheet,{pos:'fixed',open:true},'disclosure opens as a sheet');
   await page.mouse.click(Math.round(width/2),8);
   assert.equal(await page.locator('.play-variants').evaluate(el=>el.open),false,'backdrop closes the sheet');
   if(width===375)for(const [name,code] of [['home','showScreen("home");renderHome()'],['workshop','goWorkshop("skin")'],['play','playStart();state.play.mode="friend";renderPlay()']]){await page.evaluate(code);await page.waitForTimeout(150);await page.screenshot({path:`${output}/${name}-375.png`,animations:'disabled'});}
   await context.close();
  }
  assert.deepEqual(errors,[],'no browser errors');
  fs.writeFileSync(`${output}/results.json`,JSON.stringify({checks,errors},null,2));
  console.log(`Game shell QA passed: ${checks.length} screen checks at 6 sizes, turned pieces visible, sheets close.`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
