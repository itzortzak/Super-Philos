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
const answer=async right=>{
 await visible('questionLayer');
 const i=await page.evaluate(wanted=>state.current.choices.findIndex(c=>(c===state.current.answer)===wanted),right);
 assert.ok(i>=0);
 await page.locator('#qOptions button').nth(i).click();
 await visible('nextBtn');
};
try{
 await page.goto(url);await visible('startLayer');
 assert.equal(await page.locator('#countSel').inputValue(),'16');
 await select('chapterSel','first');await select('countSel','12');await select('controlModeSel','practice');
 await click('startBtn');await visible('questionLayer');
 const count=await page.evaluate(()=>state.questions.length);assert.equal(count,12);
 await answer(false);await click('nextBtn');
 for(let i=1;i<count;i++){await answer(true);await click('nextBtn');}
 await visible('endLayer');assert.equal(await page.locator('#resCorrect').textContent(),'11/12');
 await click('retryMistakesBtn');await visible('questionLayer');
 assert.equal(await page.evaluate(()=>state.questions.length),1);
 await answer(true);await click('nextBtn');await visible('endLayer');
 assert.equal(await page.locator('#resCorrect').textContent(),'1/1');
 assert.equal(await page.locator('#retryMistakesBtn').isVisible(),false);
 // Complete-course checkpoint saved after answering, before pressing Continue.
 await click('endMenuBtn');await select('countSel','all');await select('controlModeSel','practice');
 await click('startBtn');await answer(true);
 await page.reload();await visible('resumeSavedBtn');await click('resumeSavedBtn');await visible('questionLayer');
 assert.equal(await page.evaluate(()=>state.qid),1);
 assert.equal(await page.evaluate(()=>state.history.length),1);
 assert.equal(await page.evaluate(()=>state.right),1);
 assert.match(await page.locator('#qType').textContent(),/ΠΥΛΗ 2 ΑΠΟ/);
 await click('questionMenuBtn');await visible('startLayer');
 // Manual and automatic mode smoke checks.
 await select('countSel','12');await select('controlModeSel','manual');await click('startBtn');
 await page.keyboard.down('ArrowRight');await page.waitForTimeout(500);await page.keyboard.up('ArrowRight');
 assert.ok(await page.evaluate(()=>state.hero.x)>65,'manual movement');
 await click('restartBtn');await visible('startLayer');
 await select('controlModeSel','auto');await click('startBtn');await visible('questionLayer');
 await answer(true);await click('nextBtn');
 assert.equal(await page.evaluate(()=>state.qid),1);
 assert.equal(await page.evaluate(()=>state.lives),7);
 assert.deepEqual(errors,[]);
 console.log('PASS: mobile viewport, direct practice, retry, checkpoint reload, manual movement, automatic movement.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
