import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const html=readFileSync('index.html');
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch();
const url='http://127.0.0.1:'+server.address().port;
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const visible=async id=>{await page.locator('#'+id).waitFor({state:'visible'});};
const select=async(id,value)=>page.locator('#'+id).selectOption(value);
const click=async id=>page.locator('#'+id).click();
const assertFocus=async id=>assert.equal(await page.evaluate(()=>document.activeElement.id),id);
const assertNoHorizontalOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'document must not overflow horizontally');
const assertModal=async id=>{
 assert.equal(await page.locator('#'+id+' .dialog').getAttribute('role'),'dialog');
 assert.equal(await page.locator('#'+id+' .dialog').getAttribute('aria-modal'),'true');
 assert.equal(await page.locator('.shell').evaluate(el=>el.inert),true);
 assert.ok(await page.locator('#'+id).evaluate(el=>el.contains(document.activeElement)));
};
const answer=async right=>{
 await visible('questionLayer');
 const i=await page.evaluate(wanted=>state.current.choices.findIndex(c=>(c===state.current.answer)===wanted),right);
 assert.ok(i>=0);
 await page.locator('#qOptions button').nth(i).click();
 await visible('nextBtn');
};
try{
 await page.goto(url);await visible('startLayer');
 await page.waitForFunction(()=>document.activeElement.id==='startTitle');
 await assertModal('startLayer');
 await assertNoHorizontalOverflow();
 assert.equal(await page.locator('.mode-explain article').count(),3);
 // Dialog focus loop, including keyboard navigation and nested table.
 await page.keyboard.press('Shift+Tab');
 assert.ok(await page.locator('#startLayer').evaluate(el=>el.contains(document.activeElement)));
 await page.keyboard.press('Tab');
 assert.equal(await page.evaluate(()=>document.activeElement.tagName),'SUMMARY');
 await click('paradigmBtn');await visible('paradigmLayer');await assertModal('paradigmLayer');
 assert.equal(await page.locator('#startLayer').evaluate(el=>el.inert),true);
 await assertFocus('paradigmTitle');
 assert.equal(await page.locator('label[for="tabVerb"]').count(),1);
 await page.keyboard.press('Escape');
 await assertFocus('paradigmBtn');
 assert.equal(await page.locator('#startLayer').evaluate(el=>el.inert),false);
 // Narrow portrait, then short landscape viewport; the dialog scrolls within the viewport.
 for(const viewport of [{width:320,height:568},{width:667,height:375},{width:1024,height:768}]){
  await page.setViewportSize(viewport);
  await assertNoHorizontalOverflow();
  const box=await page.locator('#startLayer .dialog').boundingBox();
  assert.ok(box.width<=viewport.width+1&&box.height<=viewport.height+1);
 }
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.locator('#countSel').inputValue(),'16');
 assert.equal(await page.locator('#adaptiveMenuBtn').isDisabled(),true);
 await click('learningBtn');await assertModal('learningLayer');await assertFocus('learningTitle');assert.match(await page.locator('#learningRows').textContent(),/Δεν υπάρχουν/);await page.keyboard.press('Escape');await assertFocus('learningBtn');
 await select('chapterSel','first');await select('countSel','12');await select('controlModeSel','practice');
 await click('startBtn');await visible('questionLayer');await assertModal('questionLayer');await assertFocus('qTitle');
 const count=await page.evaluate(()=>state.questions.length);assert.equal(count,12);
 assert.equal(await page.locator('#qProgress').getAttribute('aria-valuenow'),'0');
 assert.ok(['eimi','lyo'].includes(await page.locator('#questionLayer .dialog').getAttribute('data-verb')));
 const missedId=await page.evaluate(()=>state.current.x._id);
 await answer(false);await assertFocus('nextBtn');assert.match(await page.locator('#qSessionStats').textContent(),/Απαντημένες: 1\/12/);assert.match(await page.locator('#qOptions .wrong').textContent(),/Η επιλογή σου/);assert.equal(await page.locator('.progresswrap').getAttribute('aria-valuenow'),'8');assert.equal(await page.locator('#qProgress').getAttribute('aria-valuenow'),'8');assert.equal(await page.locator('#qFeedback').getAttribute('data-result'),'wrong');await click('nextBtn');await assertFocus('qTitle');
 for(let i=1;i<count;i++){await answer(true);assert.equal(await page.locator('#qFeedback').getAttribute('data-result'),'correct');if(i===2)assert.match(await page.locator('#qStreak').textContent(),/Σειρά σωστών απαντήσεων: 2/);await click('nextBtn');}
 await visible('endLayer');await assertModal('endLayer');await assertFocus('endTitle');assert.equal(await page.locator('#resCorrect').textContent(),'11/12');
 assert.equal(await page.locator('#achievementSection').isVisible(),true);
 assert.equal(await page.locator('#achievementGrid [data-earned="true"]').count(),6);
 assert.match(await page.locator('#achievementSummary').textContent(),/Μεγαλύτερη σειρά σωστών απαντήσεων: 11/);
 assert.match(await page.locator('#sessionAnalysis').textContent(),/11/);
 assert.equal(await page.locator('#adaptiveEndBtn').isVisible(),true);
 assert.deepEqual(await page.evaluate(()=>adaptiveQuiz(state.cfg).map(q=>q.x._id)),[missedId]);
 await click('retryMistakesBtn');await visible('questionLayer');
 assert.equal(await page.evaluate(()=>state.questions.length),1);
 await answer(true);await click('nextBtn');await visible('endLayer');
 assert.equal(await page.locator('#resCorrect').textContent(),'1/1');
 assert.equal(await page.locator('#achievementGrid [data-earned="true"]').count(),2);
 assert.equal(await page.locator('#retryMistakesBtn').isVisible(),false);
 // A correct retry counts as one new attempt; the recent error remains eligible.
 assert.deepEqual(await page.evaluate(()=>learningTotalsFor(cumulativeEntries())),{attempts:13,correct:12});
 await click('endMenuBtn');await click('learningBtn');await assertModal('learningLayer');
 for(const field of ['verb','tense','mood','voice','kind']){await select('learningGroup',field);assert.ok(await page.locator('#learningRows tbody tr').count()>0);}
 await click('learningClose');await assertFocus('learningBtn');
 await select('chapterSel','supplement');assert.equal(await page.locator('#adaptiveMenuBtn').isDisabled(),true);
 await select('chapterSel','first');assert.equal(await page.locator('#adaptiveMenuBtn').isDisabled(),false);
 await click('adaptiveMenuBtn');await visible('questionLayer');assert.equal(await page.evaluate(()=>state.cfg.adaptive),true);assert.equal(await page.evaluate(()=>state.cfg.controlMode),'practice');assert.deepEqual(await page.evaluate(()=>state.questions.map(q=>q.x._id)),[missedId]);
 await answer(true);await click('nextBtn');await visible('endLayer');
 assert.deepEqual(await page.evaluate(()=>learningTotalsFor(cumulativeEntries())),{attempts:14,correct:13});
 // Complete-course checkpoint saved after answering, before pressing Continue.
 await click('endMenuBtn');await select('countSel','all');await select('controlModeSel','practice');
 await click('startBtn');await answer(true);
 await page.reload();await visible('resumeSavedBtn');await click('resumeSavedBtn');await visible('questionLayer');
 assert.equal(await page.evaluate(()=>state.qid),1);
 assert.equal(await page.evaluate(()=>state.history.length),1);
 assert.equal(await page.evaluate(()=>state.right),1);
 assert.deepEqual(await page.evaluate(()=>learningTotalsFor(cumulativeEntries())),{attempts:15,correct:14});
 assert.match(await page.locator('#qType').textContent(),/ΕΡΩΤΗΣΗ 2 ΑΠΟ/);
 await click('questionMenuBtn');await visible('startLayer');
 // Manual and automatic mode smoke checks.
 await select('countSel','12');await select('controlModeSel','manual');await click('startBtn');await assertFocus('game');assert.equal(await page.locator('.shell').evaluate(el=>el.inert),false);
 await page.keyboard.press('Escape');await visible('pauseLayer');await assertModal('pauseLayer');await assertFocus('pauseTitle');await page.keyboard.press('Escape');await assertFocus('game');
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
 await page.keyboard.down('ArrowRight');await page.waitForTimeout(500);await page.keyboard.up('ArrowRight');
 assert.ok(await page.evaluate(()=>state.hero.x)>65,'manual movement');
 await click('restartBtn');await visible('startLayer');
 await select('controlModeSel','auto');await click('startBtn');await visible('questionLayer');
 await answer(true);await click('nextBtn');
 assert.equal(await page.evaluate(()=>state.qid),1);
 assert.equal(await page.evaluate(()=>state.lives),7);
 await page.once('dialog',d=>d.accept());await click('questionMenuBtn');await visible('startLayer');
 await click('learningBtn');await assertModal('learningLayer');
 assert.deepEqual(await page.evaluate(()=>learningTotalsFor(cumulativeEntries())),{attempts:16,correct:15});
 await page.once('dialog',d=>d.accept());await click('learningClear');assert.match(await page.locator('#learningRows').textContent(),/Δεν υπάρχουν/);
 await page.reload();await visible('startLayer');assert.equal(await page.evaluate(()=>Object.keys(learningItems).length),0);
 // Teacher scenarios: feedback-free assessment, equal weights, local-history separation.
 await click('teacherBtn');await assertModal('teacherLayer');await assertFocus('teacherTitle');
 assert.equal(await page.locator('#teacherScenario option').count(),9);
 await page.keyboard.press('Escape');await assertFocus('teacherBtn');
 await click('teacherBtn');await select('teacherScenario','first');await select('teacherMode','assessment');await select('teacherCount','8');await select('teacherTask','form');
 assert.match(await page.locator('#teacherAvailability').textContent(),/8 από 8/);
 const savedBefore=await page.evaluate(()=>localStorage.getItem(SAVE_KEY));
 await click('teacherStart');await assertModal('questionLayer');assert.equal(await page.evaluate(()=>state.cfg.teacher&&state.cfg.assessment),true);
 assert.equal(await page.locator('.shell').isVisible(),false);
 assert.equal(await page.locator('#qSessionStats').textContent(),'Απαντημένες: 0/8');
 assert.equal(await page.locator('#qStreak').isVisible(),false);
 const questionIds=await page.evaluate(()=>state.questions.map(q=>q.x._id));assert.equal(new Set(questionIds).size,8);
 for(let i=0;i<8;i++){
  await answer(i!==0);
  assert.equal(await page.locator('#qOptions .correct,#qOptions .wrong').count(),0);
  assert.equal(await page.locator('#qOptions .selected').count(),1);
  assert.match(await page.locator('#qFeedback').textContent(),/καταγράφηκε/);
  assert.equal(await page.locator('#qFeedback').getAttribute('data-result'),'neutral');
  assert.equal(await page.locator('#qProgress').getAttribute('aria-valuenow'),String(Math.round((i+1)/8*100)));
  assert.doesNotMatch(await page.locator('#qSessionStats').textContent(),/Σωστές/);
  await click('nextBtn');
 }
 await visible('endLayer');await assertModal('endLayer');
 assert.equal(await page.locator('#achievementSection').isVisible(),false);
 assert.equal(await page.locator('#teacherReport').isVisible(),true);assert.match(await page.locator('#teacherReportScore').textContent(),/7\/8 σωστές · 17,5\/20/);
 assert.equal(await page.locator('#retryMistakesBtn').isVisible(),false);assert.equal(await page.locator('#adaptiveEndBtn').isVisible(),false);assert.equal(await page.locator('#againBtn').isVisible(),false);
 assert.equal(await page.locator('#resLives').isVisible(),false);
 assert.deepEqual(await page.evaluate(()=>learningTotalsFor(cumulativeEntries())),{attempts:0,correct:0});
 assert.equal(await page.evaluate(()=>localStorage.getItem(SAVE_KEY)),savedBefore);
 const dlPromise=page.waitForEvent('download');await click('csvBtn');const dl=await dlPromise;
 assert.equal(dl.suggestedFilename(),'super-filologos-didaktiki-synedria.csv');
 const csv=readFileSync(await dl.path(),'utf8');assert.match(csv,/17,5/);assert.match(csv,/Σωστή απάντηση/);assert.doesNotMatch(csv,/Ζωές/);
 await page.evaluate(()=>{window.print=()=>{window.printChecked=document.body.classList.contains('teacher-print')&&!document.getElementById('reviewSection').hidden;};});
 await click('teacherPrint');assert.equal(await page.evaluate(()=>window.printChecked),true);
 // Guided mode returns feedback immediately and still does not update the personal history.
 await click('endMenuBtn');await click('teacherBtn');await select('teacherMode','guided');await click('teacherStart');await answer(false);
 assert.match(await page.locator('#qFeedback').textContent(),/Σωστή απάντηση/);
 assert.equal(await page.locator('#qOptions .wrong').count(),1);
 assert.deepEqual(await page.evaluate(()=>learningTotalsFor(cumulativeEntries())),{attempts:0,correct:0});
 await page.once('dialog',d=>d.accept());await click('questionMenuBtn');await visible('startLayer');
 assert.deepEqual(errors,[]);
 console.log('PASS: mobile viewport, direct practice, retry, checkpoint reload, manual movement, automatic movement, learning analytics, adaptive filters, local history and deletion, teacher scenarios, assessment scoring, privacy, CSV and print preparation, visual progress, reduced motion and achievement criteria.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
