'use strict';
const{chromium}=require('C:/Users/user/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const{pathToFileURL}=require('node:url');
const root='K:/Agents/R4D/Review/HO-TP-02/runtime',output=path.join(root,'output/playwright/update-v004-art-v003');
async function check(){
 fs.mkdirSync(output,{recursive:true});const errors=[],external=[];
 const browser=await chromium.launch({executablePath:'C:/Users/user/AppData/Local/ms-playwright/chromium-1208/chrome-win64/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('requestfailed',r=>errors.push(r.url()+': '+r.failure()?.errorText));
  await page.route(/^https?:\/\//,route=>{external.push(route.request().url());return route.abort();});
  await page.goto(pathToFileURL(path.join(root,'index.html')).href);await page.waitForFunction(()=>window.HOTP02?.snapshot().loaded&&!window.HOTP02.snapshot().artLoading);
  const snapshot=()=>page.evaluate(()=>window.HOTP02.snapshot());const initial=await snapshot();
  assert.equal(initial.artError,null);assert.equal(initial.artReady,true);assert.equal(initial.artistManifest.sha256,'1de6fd607f0df50415dd42692c0b0dde55d295b58ec5dc7a4733ae6257837797');
  assert.equal(await page.evaluate(()=>window.HOTP02_ART.frames.both_removed.sha256),'a7f84121950c00db50f6fc9d77dfab0424f822500176667fe4d3d1ba68a081c0');
  assert.equal(initial.diagnostics.newlyVisibleBCount,20);assert.deepEqual(Object.values(initial.diagnostics.edges).map(e=>e.changedPixels),[370,970,1088,370]);
  const neutral=await page.locator('#limits').innerText();assert.equal(neutral,'Исследовательский кандидат · ART PARTIAL. Оговорки A-01/B-01; художественное принятие — Макс.');
  await page.clock.install({time:new Date('2026-12-01T18:30:00Z')});await page.clock.pauseAt(new Date('2026-12-01T18:30:01Z'));
  async function button(id){const r=await page.locator('#'+id).boundingBox();await page.mouse.click(r.x+r.width/2,r.y+r.height/2);}
  async function detail(on){if((await snapshot()).detail!==on)await button('detail');}
  async function click(x,y){const r=await page.locator('#scene').boundingBox(),[vx,vy,vw,vh]=(await snapshot()).viewRect;await page.mouse.click(r.x+(x+.5-vx)*r.width/vw,r.y+(y+.5-vy)*r.height/vh);}
  await page.evaluate(async()=>{
   window.__update={frames:{},supports:{}};
   async function decode(entry){const im=new Image();im.src=entry.dataUrl;await im.decode();const c=new OffscreenCanvas(1672,941),ctx=c.getContext('2d');ctx.drawImage(im,0,0);return ctx.getImageData(0,0,1672,941).data;}
   window.__update.frames.both=await decode(window.HOTP02_SOURCE);
   for(const[name,entry]of Object.entries(window.HOTP02_ART.frames))window.__update.frames[name]=await decode(entry);
   for(const[key,entry]of Object.entries(window.HOTP02_ART.transitions))window.__update.supports[key]=await decode(entry.mask);
  });
  async function measure(target,edge=null,progress=1,faGuard=false){
   const restore=(await snapshot()).detail;if(restore)await detail(false);
   const m=await page.evaluate(async({target,edge,progress})=>{
    const actual=document.querySelector('#scene').getContext('2d').getImageData(0,0,1672,941).data,refs=window.__update,from=edge?refs.frames[edge.split('>')[0]]:null,to=refs.frames[target],source=refs.frames.both,support=edge?refs.supports[edge]:null,donor=refs.frames.a_removed;
    let differentChannels=0,outsideRoi=0,outsideSupport=0,fa01DifferentChannels=0,fa01MaxDelta=0;
    for(let y=0;y<941;y++)for(let x=0;x<1672;x++){
     const i=(y*1672+x)*4;let sourceDiff=false,fromDiff=false;
     for(let c=0;c<4;c++){
      const expected=from&&c<3?Math.round(from[i+c]+progress*(to[i+c]-from[i+c])):to[i+c];
      if(actual[i+c]!==expected)differentChannels++;if(actual[i+c]!==source[i+c])sourceDiff=true;if(from&&actual[i+c]!==from[i+c])fromDiff=true;
      if(x>=834&&x<836&&y>=644&&y<651&&c<3&&actual[i+c]!==donor[i+c]){fa01DifferentChannels++;fa01MaxDelta=Math.max(fa01MaxDelta,Math.abs(actual[i+c]-donor[i+c]));}
     }
     if(sourceDiff&&(x<650||x>=980||y<560||y>=815))outsideRoi++;
     if(fromDiff&&support[i]===0)outsideSupport++;
    }
    const hash=await crypto.subtle.digest('SHA-256',actual);return{pixelSha256:[...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join(''),differentChannels,outsideRoi,outsideSupport,fa01DifferentChannels,fa01MaxDelta};
   },{target,edge,progress});
   if(restore)await detail(true);assert.equal(m.differentChannels,0);assert.equal(m.outsideRoi,0);assert.equal(m.outsideSupport,0);if(faGuard){assert.equal(m.fa01DifferentChannels,0);assert.equal(m.fa01MaxDelta,0);}return m;
  }
  async function save(name,crop=false){
   const restore=(await snapshot()).detail;if(!crop&&restore)await detail(false);
   const url=await page.evaluate(crop=>{const source=document.querySelector('#scene'),view=window.HOTP02.snapshot().viewRect;if(!crop||view[0]===760)return source.toDataURL('image/png');const c=document.createElement('canvas');c.width=170;c.height=100;c.getContext('2d').drawImage(source,760,610,170,100,0,0,170,100);return c.toDataURL('image/png');},crop);
   fs.writeFileSync(path.join(output,name),Buffer.from(url.split(',')[1],'base64'));if(!crop&&restore)await detail(true);
  }
  const source=await measure('both');await detail(true);
  assert.equal(await page.evaluate(()=>window.HOTP02.hitTest(828,647)),'A');await click(828,647);await page.clock.runFor(224);assert.equal((await snapshot()).state,'a_removed');const aRemoved=await measure('a_removed',null,1,true);
  assert.equal(await page.evaluate(()=>window.HOTP02.hitTest(828,647)),'B');await click(828,647);assert.equal((await snapshot()).transition.progress,0);
  const start=await measure('both_removed','a_removed>both_removed',0,true);assert.equal(start.pixelSha256,aRemoved.pixelSha256);await save('B-second-start.png',true);
  await page.clock.runFor(96);const midProgress=(await snapshot()).transition.progress;assert.ok(midProgress>.3&&midProgress<.7);
  const middle=await measure('both_removed','a_removed>both_removed',midProgress,true);await save('B-second-middle.png',true);
  await page.clock.runFor(128);assert.equal((await snapshot()).busy,false);const end=await measure('both_removed','a_removed>both_removed',1,true);await save('B-second-end.png',true);await save('new-final-from-A-B.png');
  await detail(false);await page.screenshot({path:path.join(output,'new-final-full-1920x1080.png')});
  await button('reset');assert.equal((await measure('both')).pixelSha256,source.pixelSha256);await click(803,638);await page.clock.runFor(224);assert.equal((await snapshot()).state,'b_removed');await measure('b_removed');
  await click(841,649);await page.clock.runFor(224);assert.equal((await snapshot()).state,'both_removed');const reverse=await measure('both_removed','b_removed>both_removed',1,true);assert.equal(reverse.pixelSha256,end.pixelSha256);
  const realEvents=(await snapshot()).events.filter(e=>e.type==='pickup');assert.deepEqual(realEvents.map(e=>e.item),['A','B','B','A']);
  const finalSnapshot=await snapshot();assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const result={updateScope:'FA-01 only; no repeated old full regression',checkedUtc:new Date().toISOString(),browser:browser.version(),artistManifest:initial.artistManifest,neutralUi:neutral,diagnostics:initial.diagnostics,source,aRemoved,secondB:{durationMs:200,start,middleProgress:midProgress,middle,end},reverseFinal:reverse,realEvents,checks:{bothRealMouseOrders:true,newB828647:true,newPngExactEndpoint:true,fa01UnchangedStartMiddleEnd:true,allExactSupportsVerifiedOnLoad:true,outsideRoiZero:true,neutralCandidateUi:true},consoleErrors:errors,externalRequests:external,artStatus:finalSnapshot.artStatus};
  fs.writeFileSync(path.join(output,'UPDATE_CHECK.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({checkedUtc:result.checkedUtc,checks:result.checks,secondB:result.secondB,reverseFinal:reverse,diagnostics:initial.diagnostics.backgroundConsistency},null,2));
 }finally{await browser.close();}
}
check().catch(error=>{console.error(error);process.exitCode=1;});
