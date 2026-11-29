// Nothing already on a game screen moves when its state changes (select, move, hint, check, notice, fail, settings, undo).
// New rows may appear only in space kept for them; the header, notices, board and button rows stay exactly where they were.
const {chromium}=require(process.env.CHESS_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const SEL='.screen.active .screen-header, .screen.active .board-stage, .screen.active .chess-board, .screen.active .game-screen > :not(.board-stage):not(.game-below), .screen.active .game-below > :is(.mission-actions,.kt-actions,.lesson-actions,.finish-actions)';
const scenarios={
 'play-ai':['playStart();state.play.mode="ai";renderPlay()',[['select','playClick(6,4)'],['move','playClick(4,4)'],['hint','playHint()'],['check','state.game=ChessGame.fromFEN("4r2k/8/8/8/8/8/R7/4K3 w - - 0 1");renderPlay()'],['notice','state.play.notice="이 말을 옮기면 왕이 공격받아요. ".repeat(4);renderPlay()'],['captures','state.game.captured.b=Array(12).fill("wP");state.game.captured.w=Array(12).fill("bP");renderPlay()']]],
 'play-friend':['playStart();state.play.mode="friend";renderPlay()',[['select','playClick(6,4)'],['move','playClick(4,4)'],['check','state.game=ChessGame.fromFEN("4r2k/8/8/8/8/8/R7/4K3 w - - 0 1");renderPlay()'],['king','playClick(7,4)']]],
 'mission':['goMissionPlay("R",2)',[['notice','state.missionNotice="점이 있는 칸으로 움직여요. ".repeat(5);renderMissionBoard()'],['clear','state.missionNotice="";renderMissionBoard()'],['hint','showMissionHint()'],['fail','state.missionFailed=true;renderMissionBoard()']]],
 'puzzle':['goPuzzleLevel(4)',[['notice','state.puzzleNotice="점이 있는 칸 ".repeat(8);renderPuzzleBoard()'],['hint','puzzleHint()'],['solved','state.puzzleSolved=true;renderPuzzleBoard()']]],
 'collector':['goCollector(0)',[['hint','collectorHint()'],['fail','state.cl.failed=true;state.cl.failMsg="되돌려 봐요.";renderCollector()']]],
 'bomb':['goBomb(0)',[['hint','bombHint()'],['fail','state.bm.failed=true;renderBomb()']]],
 'defense':['goDefense(0)',[['hint','defenseHint()'],['fail','state.df.failed=true;renderDefense()']]],
 'survival':['goSurvival(0)',[['hint','survivalHint()']]],
 'knight':['goKnightTour(0,"tour")',[['path','knightTourHint("path")'],['close','knightTourHint()'],['move','knightTourClick(2,1)'],['settings','state.kt.settingsOpen=true;renderKnightTour()'],['settings-off','state.kt.settingsOpen=false;renderKnightTour()'],['undo','undoActivity()']]],
 'lesson':['openLesson(LESSONS[0].id)',[['hint','typeof lessonHint==="function"&&lessonHint()'],['rerender','renderLesson()']]],
 'course':['openCourseTopic(COURSE_TOPICS[0].id)',[['hint','typeof courseHint==="function"&&courseHint()'],['rerender','renderCourse()']]],
};
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHESS_BROWSER_EXECUTABLE?{executablePath:process.env.CHESS_BROWSER_EXECUTABLE}:{})});
 const problems=[],errors=[];let checks=0;
 try{
  for(const [w,h] of [[360,640],[375,667],[412,860],[768,1024]]){
   const page=await (await browser.newContext({viewport:{width:w,height:h},serviceWorkers:'block'})).newPage();
   page.on('pageerror',e=>errors.push(e.message));await page.route('https://fonts.googleapis.com/**',r=>r.abort());
   await page.goto(process.env.CHESS_TEST_URL||'http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
   await page.evaluate(()=>{writeData('preferences',{motion:false,voice:false});applyPreferences();});
   const snap=()=>page.evaluate(sel=>[...document.querySelectorAll(sel)].map(e=>{const r=e.getBoundingClientRect();return [e.className.split(' ').slice(0,2).join('.'),Math.round(r.y),Math.round(r.height)];}),SEL);
   for(const [name,[start,steps]] of Object.entries(scenarios)){
    await page.evaluate(start);await page.waitForTimeout(300);let base=await snap();
    for(const [label,code] of steps){
     await page.evaluate(code);await page.waitForTimeout(200);await page.waitForFunction(()=>!state.animating);
     const now=await snap();
     for(const [cls,y,hh] of base){const m=now.find(n=>n[0]===cls);if(m&&(Math.abs(m[1]-y)>1||Math.abs(m[2]-hh)>1))problems.push(`${w}x${h} ${name} ${label}: ${cls} y${y}->${m[1]} h${hh}->${m[2]}`);}
     base=now;checks++;
    }
   }
   await page.context().close();
  }
  assert.deepEqual(problems,[],'elements moved:\n'+problems.join('\n'));
  assert.deepEqual(errors,[]);
  console.log(`No-shift QA passed: ${checks} state changes on ${Object.keys(scenarios).length} game screens at 4 sizes.`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
