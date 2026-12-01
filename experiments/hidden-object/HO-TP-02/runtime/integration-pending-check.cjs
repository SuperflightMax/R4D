'use strict';
const {chromium}=require('C:/Users/user/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root='K:/Agents/R4D/Review/HO-TP-02/runtime';
async function check(){
 const output=path.join(root,'output/playwright');fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({executablePath:'C:/Users/user/AppData/Local/ms-playwright/chromium-1208/chrome-win64/chrome.exe',headless:true});
 const errors=[],external=[];
 try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  page.on('pageerror',error=>errors.push(error.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route(/^https?:\/\//,route=>{external.push(route.request().url());return route.abort();});
  await page.goto(pathToFileURL(path.join(root,'index.html')).href);
  await page.waitForFunction(()=>window.HOTP02?.snapshot().loaded&&!window.HOTP02.snapshot().artLoading);
  const initial=await page.evaluate(()=>window.HOTP02.snapshot());
  assert.equal(initial.artReady,false,'This check is for the pre-handoff code checkpoint only.');
  assert.equal(initial.artError,null);assert.equal(initial.inputBlockedBy,'ART_PENDING');assert.equal(initial.artistManifest,null);
  assert.equal(initial.readyForPickup,false);assert.deepEqual(initial.availableStates,['both']);assert.equal(initial.busy,false);assert.equal(initial.transition,null);
  async function compareSource(){return page.evaluate(async()=>{
   const image=new Image();image.src=window.HOTP02_SOURCE.dataUrl;await image.decode();
   const reference=new OffscreenCanvas(1672,941),ctx=reference.getContext('2d');ctx.drawImage(image,0,0);
   const canvas=document.querySelector('#scene'),rect=window.HOTP02.snapshot().viewRect;
   const expected=ctx.getImageData(...rect).data,actual=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
   let differentChannels=0;for(let i=0;i<expected.length;i++)if(expected[i]!==actual[i])differentChannels++;
   return{rect,differentChannels};
  });}
  const full=await compareSource();assert.equal(full.differentChannels,0);
  const bounds=await page.locator('#scene').boundingBox();
  for(const[x,y]of[[841,649],[803,638],[829,650]])await page.mouse.click(bounds.x+x*bounds.width/1672,bounds.y+y*bounds.height/941);
  const afterClicks=await page.evaluate(()=>window.HOTP02.snapshot());
  assert.equal(afterClicks.state,'both');assert.equal(afterClicks.busy,false);assert.equal(afterClicks.run,initial.run);
  assert.equal(afterClicks.events.filter(e=>e.type==='pickup').length,0);
  assert.equal(afterClicks.events.filter(e=>e.type==='click_ignored'&&e.reason==='ART_PENDING').length,3);
  assert.equal(await page.evaluate(()=>window.HOTP02.hitTest(841,649)),null);
  assert.equal(await page.evaluate(()=>window.HOTP02.maskAt('a_removed','B',803,638)),false);
  await page.locator('#detail').click();const detail=await compareSource();assert.equal(detail.differentChannels,0);
  await page.locator('#compare').click();const sourceDetail=await compareSource();assert.equal(sourceDetail.differentChannels,0);
  const runBefore=(await page.evaluate(()=>window.HOTP02.snapshot())).run;
  await page.evaluate(()=>{const copy=window.HOTP02.snapshot();copy.state='both_removed';copy.availableStates.push('both_removed');if(copy.events[0])copy.events[0].state='both_removed';});
  assert.equal((await page.evaluate(()=>window.HOTP02.snapshot())).state,'both');
  assert.deepEqual((await page.evaluate(()=>window.HOTP02.snapshot())).availableStates,['both']);
  await page.locator('#reset').click();const reset=await page.evaluate(()=>window.HOTP02.snapshot());
  assert.equal(reset.state,'both');assert.equal(reset.run,runBefore+1);assert.equal(reset.busy,false);assert.equal(reset.transition,null);assert.equal(reset.comparison,false);
  await page.screenshot({path:path.join(output,'integration-code-pending-v002-1920x1080.png')});
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const result={checkpoint:'CODE_READY_FOR_ART_ART_PENDING',checkedUtc:new Date().toISOString(),browser:browser.version(),actualArtTested:false,initial,afterClicks,reset,full,detail,sourceDetail,checks:{newInputHandlerRejectsPendingClicks:true,noFakeMasksOrStates:true,readOnlyInspection:true,newWorkingBufferPreservesSource:true,resetCancelsPendingState:true},consoleErrors:errors,externalRequests:external,notChecked:['loading exact complete art binding','four real raster states','state-dependent A/B masks and newly visible B','both pickup orders and fast clicks with real art','200ms transitions and already opened background consistency','final RGBA identity','independent QA and human art acceptance']};
  fs.writeFileSync(path.join(output,'integration-code-pending-v002.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
}
check().catch(error=>{console.error(error);process.exitCode=1;});
