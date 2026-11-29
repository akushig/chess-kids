// A captured piece flies from its square to the exact slot where it is stacked in the captured row (not to the other end).
const {chromium}=require(process.env.CHESS_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHESS_BROWSER_EXECUTABLE?{executablePath:process.env.CHESS_BROWSER_EXECUTABLE}:{})});
 const errors=[];let checks=0;
 try{
  for(const [width,height] of [[390,844],[1280,800]])for(const [mode,face,mover] of [['ai',false,'w'],['friend',true,'w'],['friend',true,'b']]){
   const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block'}),page=await context.newPage();
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://fonts.googleapis.com/**',r=>r.abort());
   await page.goto(process.env.CHESS_TEST_URL||'http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
   await page.evaluate(()=>{writeData('preferences',{motion:true,voice:false});applyPreferences();});
   const r=await page.evaluate(async({mode,face,mover})=>{
    playStart({mode,face});state.play.mode=mode;state.play.face=face;
    const g=state.game;g.captured.w=['bN','bP'];g.captured.b=['wP','wB'];
    if(mover==='w'){g.board[4][4]='wP';g.board[6][4]=null;g.board[3][3]='bP';g.board[1][3]=null;g.turn='w';}
    else{g.board[3][3]='bP';g.board[1][3]=null;g.board[4][4]='wP';g.board[6][4]=null;g.turn='b';}
    renderPlay();await new Promise(r=>setTimeout(r,150));
    if(mover==='w'){playClick(4,4);playClick(3,3);}else{playClick(3,3);playClick(4,4);}
    let ghost=null;for(let i=0;i<80&&!ghost;i++){await new Promise(r=>setTimeout(r,10));const el=document.querySelector('.capture-anim');if(el&&el.style.transform)ghost=el;}
    if(!ghost)return {missing:true};
    const m=new DOMMatrix(ghost.style.transform),x=parseFloat(ghost.style.left)+m.e,y=parseFloat(ghost.style.top)+m.f,size=parseFloat(ghost.style.width)*m.a;
    const list=document.getElementById(mover==='w'?'captured-bottom':'captured-top'),slot=list.lastElementChild.getBoundingClientRect(),first=list.firstElementChild.getBoundingClientRect();
    const hiddenWhileFlying=getComputedStyle(list.lastElementChild).visibility==='hidden';
    await new Promise(r=>setTimeout(r,800));
    return {cx:x+size/2,cy:y+size/2,slot:{cx:slot.left+slot.width/2,cy:slot.top+slot.height/2},firstCx:first.left+first.width/2,count:list.childElementCount,hiddenWhileFlying,shownAfter:getComputedStyle(list.lastElementChild).visibility==='visible',ghostGone:!document.querySelector('.capture-anim')};
   },{mode,face,mover});
   const label=`${width}x${height} ${mode}${face?' face':''} ${mover} captures`;
   assert.ok(!r.missing,`${label}: capture animation runs`);
   assert.equal(r.count,3,`${label}: piece is stacked`);
   assert.ok(Math.abs(r.cx-r.slot.cx)<=4&&Math.abs(r.cy-r.slot.cy)<=4,`${label}: flies to its slot (${Math.round(r.cx)},${Math.round(r.cy)} vs ${Math.round(r.slot.cx)},${Math.round(r.slot.cy)})`);
   assert.ok(r.hiddenWhileFlying&&r.shownAfter&&r.ghostGone,`${label}: slot waits for the flying piece, then shows it`);
   checks++;await context.close();
  }
  assert.deepEqual(errors,[],'no browser errors');
  console.log(`Capture flight QA passed: ${checks} captures land on their own slot in the captured row.`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
