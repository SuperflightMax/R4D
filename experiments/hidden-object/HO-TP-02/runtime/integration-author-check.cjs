'use strict';
const{chromium}=require('C:/Users/user/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const{pathToFileURL}=require('node:url');
const root='K:/Agents/R4D/Review/HO-TP-02/runtime',output=path.join(root,'output/playwright/integration-v003-art-v002');
const MANIFEST='06b4faf7516a2f38d09697a19bbee9265e489903ee3e8b2bebfee81fad8c018d';
async function check(){
 fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({executablePath:'C:/Users/user/AppData/Local/ms-playwright/chromium-1208/chrome-win64/chrome.exe',headless:true});
 const errors=[],external=[];
 try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('requestfailed',r=>errors.push(r.url()+': '+r.failure()?.errorText));
  await page.route(/^https?:\/\//,route=>{external.push(route.request().url());return route.abort();});
  await page.goto(pathToFileURL(path.join(root,'index.html')).href);
  await page.waitForFunction(()=>window.HOTP02?.snapshot().loaded&&!window.HOTP02.snapshot().artLoading);
  const snapshot=()=>page.evaluate(()=>window.HOTP02.snapshot());
  const initial=await snapshot();assert.equal(initial.artError,null);assert.equal(initial.artReady,true,JSON.stringify(initial));assert.equal(initial.readyForPickup,true);assert.equal(initial.artistManifest.sha256,MANIFEST);
  assert.deepEqual(initial.availableStates,['both','a_removed','b_removed','both_removed']);
  assert.deepEqual(initial.diagnostics.hitCounts,{both:{A:263,B:698},a_removed:{B:718},b_removed:{A:263},both_removed:{}});assert.equal(initial.diagnostics.newlyVisibleBCount,20);
  await page.clock.install({time:new Date('2026-12-01T18:00:00Z')});await page.clock.pauseAt(new Date('2026-12-01T18:00:01Z'));
  const tick=ms=>page.clock.runFor(ms);
  async function button(id){const r=await page.locator('#'+id).boundingBox();await page.mouse.click(r.x+r.width/2,r.y+r.height/2);}
  async function setDetail(value){if((await snapshot()).detail!==value)await button('detail');}
  async function setNative(value){if((await snapshot()).nativePixels!==value)await button('native');}
  async function clickPoint(x,y){const s=await snapshot(),r=await page.locator('#scene').boundingBox(),[vx,vy,vw,vh]=s.viewRect;await page.mouse.click(r.x+(x+.5-vx)*r.width/vw,r.y+(y+.5-vy)*r.height/vh);}
  await page.evaluate(async()=>{
   const art=window.HOTP02_ART;window.__tp02Refs={frames:{},hits:{},supports:{}};
   async function decode(entry){const im=new Image();im.src=entry.dataUrl;await im.decode();const c=new OffscreenCanvas(1672,941),ctx=c.getContext('2d');ctx.drawImage(im,0,0);return ctx.getImageData(0,0,1672,941).data;}
   window.__tp02Refs.frames.both=await decode(window.HOTP02_SOURCE);
   for(const[state,entry]of Object.entries(art.frames))window.__tp02Refs.frames[state]=await decode(entry);
   for(const[state,items]of Object.entries(art.hits)){window.__tp02Refs.hits[state]={};for(const[item,entry]of Object.entries(items))window.__tp02Refs.hits[state][item]=await decode(entry);}
   for(const[key,entry]of Object.entries(art.transitions))window.__tp02Refs.supports[key]=await decode(entry.mask);
  });
  const maskCheck=await page.evaluate(()=>{
   const counts={};let mismatch=0,nonL=0,opaquePixels=0;
   for(const[state,items]of Object.entries(window.__tp02Refs.hits)){counts[state]={};for(const[item,data]of Object.entries(items)){
    let count=0;for(let i=0;i<1672*941;i++){const j=i*4,expected=data[j]>=128;if(expected)count++;if(data[j+3]===255)opaquePixels++;if(data[j]!==data[j+1]||data[j]!==data[j+2]||(data[j]!==0&&data[j]!==255))nonL++;if(window.HOTP02.maskAt(state,item,i%1672,Math.floor(i/1672))!==expected)mismatch++;}counts[state][item]=count;
   }}return{counts,mismatch,nonL,opaquePixels};
  });
  assert.equal(maskCheck.mismatch,0);assert.equal(maskCheck.nonL,0);assert.equal(maskCheck.opaquePixels,1672*941*4);
  async function measure(expected,edge=null,progress=1){
   const restore=(await snapshot()).detail;if(restore)await setDetail(false);
   const result=await page.evaluate(async({expected,edge,progress})=>{
    const actual=document.querySelector('#scene').getContext('2d').getImageData(0,0,1672,941).data,refs=window.__tp02Refs,source=refs.frames.both,target=refs.frames[expected];
    const from=edge?refs.frames[edge.split('>')[0]]:null,support=edge?refs.supports[edge]:null;
    let changed=0,outsideRoi=0,protectedChanged=0,differentChannels=0,maxError=0,outsideSupportChanged=0;
    for(let y=0;y<941;y++)for(let x=0;x<1672;x++){
     const i=(y*1672+x)*4;let diff=false,fromDiff=false;
     for(let c=0;c<4;c++){
      if(actual[i+c]!==source[i+c])diff=true;if(from&&actual[i+c]!==from[i+c])fromDiff=true;
      const value=from&&c<3?Math.round(from[i+c]+progress*(target[i+c]-from[i+c])):target[i+c];
      if(actual[i+c]!==value){differentChannels++;maxError=Math.max(maxError,Math.abs(actual[i+c]-value));}
     }
     if(diff){changed++;if(x<650||x>=980||y<560||y>=815)outsideRoi++;
      if((x>=780&&x<925&&y>=654&&y<670)||(x>=755&&x<930&&y>=670&&y<785))protectedChanged++;
     }
     if(fromDiff&&support[i]===0)outsideSupportChanged++;
    }
    const hash=await crypto.subtle.digest('SHA-256',actual);
    return{pixelSha256:[...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join(''),changedPixels:changed,outsideRoi,protectedChanged,differentChannels,maxError,outsideSupportChanged};
   },{expected,edge,progress});
   if(restore)await setDetail(true);
   assert.equal(result.outsideRoi,0);assert.equal(result.protectedChanged,0);assert.equal(result.differentChannels,0);assert.equal(result.outsideSupportChanged,0);
   return result;
  }
  async function saveCanvas(name,detailCrop=false){
   const restore=(await snapshot()).detail;if(!detailCrop&&restore)await setDetail(false);
   const url=await page.evaluate(detailCrop=>{
    const source=document.querySelector('#scene'),view=window.HOTP02.snapshot().viewRect;
    if(!detailCrop||view[0]===760)return source.toDataURL('image/png');
    const c=document.createElement('canvas');c.width=170;c.height=100;c.getContext('2d').drawImage(source,760,610,170,100,0,0,170,100);return c.toDataURL('image/png');
   },detailCrop);
   fs.writeFileSync(path.join(output,name),Buffer.from(url.split(',')[1],'base64'));if(!detailCrop&&restore)await setDetail(true);
  }
  const initialFrame=await measure('both');assert.equal(initialFrame.changedPixels,0);
  await page.screenshot({path:path.join(output,'initial-full-1920x1080.png')});
  const negatives=[[844,656],[818,692],[883,641],[760,680],[900,675],[1400,600]];
  for(const[x,y]of negatives){assert.equal(await page.evaluate(([x,y])=>window.HOTP02.hitTest(x,y),[x,y]),null);await clickPoint(x,y);assert.equal((await snapshot()).state,'both');}
  const transitionResults=[];
  async function pickup(x,y,item,to,tag,repeat=true){
   const before=await snapshot(),from=before.state,beforeFrame=await measure(from);
   await clickPoint(x,y);let s=await snapshot();assert.equal(s.state,to);assert.equal(s.busy,true);assert.equal(s.transition.item,item);assert.equal(s.transition.progress,0);
   const start=await measure(to,from+'>'+to,0);assert.equal(start.pixelSha256,beforeFrame.pixelSha256);
   if(tag)await saveCanvas(tag+'-start.png',true);
   if(repeat){await clickPoint(x,y);assert.equal((await snapshot()).state,to);assert.equal((await snapshot()).events.at(-1).reason,'TRANSITION');}
   await tick(96);s=await snapshot();assert.ok(s.transition.progress>.3&&s.transition.progress<.7);const middle=await measure(to,from+'>'+to,s.transition.progress);
   if(tag)await saveCanvas(tag+'-middle.png',true);
   const midProgress=s.transition.progress;await tick(128);s=await snapshot();assert.equal(s.busy,false);assert.equal(s.state,to);const end=await measure(to,from+'>'+to,1);
   if(tag)await saveCanvas(tag+'-end.png',true);
   const result={from,to,item,point:[x,y],start,middleProgress:midProgress,middle,end};transitionResults.push(result);return result;
  }
  await setDetail(true);
  assert.equal(await page.evaluate(()=>window.HOTP02.contourAt(828,647)),'A');
  assert.equal(await page.evaluate(()=>window.HOTP02.maskAt('both','B',828,647)),false);
  const aFirst=await pickup(828,647,'A','a_removed','A-first');
  assert.equal(await page.evaluate(()=>window.HOTP02.contourAt(828,647)),'B');
  assert.equal(await page.evaluate(()=>window.HOTP02.hitTest(837,648)),null);
  await clickPoint(837,648);await clickPoint(841,649);assert.equal((await snapshot()).state,'a_removed');
  await button('compare');assert.equal((await snapshot()).state,'a_removed');assert.equal((await measure('both')).pixelSha256,initialFrame.pixelSha256);
  await clickPoint(803,638);assert.equal((await snapshot()).state,'a_removed');
  await setNative(true);assert.equal((await page.locator('#scene').boundingBox()).width,170);await setDetail(false);
  assert.equal((await page.locator('#scene').boundingBox()).width,1672);assert.equal((await snapshot()).state,'a_removed');
  await button('compare');assert.equal((await measure('a_removed')).pixelSha256,aFirst.end.pixelSha256);
  const bSecond=await pickup(828,647,'B','both_removed','B-after-A');
  const finalA=bSecond.end;assert.equal(finalA.changedPixels,1340);assert.equal((await snapshot()).readyForPickup,false);
  await setNative(false);await setDetail(false);await saveCanvas('both-removed-from-real-A-B.png');await page.screenshot({path:path.join(output,'both-removed-full-1920x1080.png')});
  await clickPoint(841,649);await clickPoint(803,638);assert.equal((await snapshot()).state,'both_removed');assert.equal((await measure('both_removed')).pixelSha256,finalA.pixelSha256);
  await button('reset');assert.equal((await snapshot()).state,'both');assert.equal((await measure('both')).pixelSha256,initialFrame.pixelSha256);
  const bFirst=await pickup(803,638,'B','b_removed','B-first');
  assert.equal(await page.evaluate(()=>window.HOTP02.hitTest(803,638)),null);await clickPoint(803,638);assert.equal((await snapshot()).state,'b_removed');
  await setDetail(true);const aSecond=await pickup(841,649,'A','both_removed','A-after-B');const finalB=aSecond.end;assert.equal(finalB.pixelSha256,finalA.pixelSha256);
  const orderEvents=(await snapshot()).events;
  // Reset from initial, each single removal, final, and an interrupted transition.
  for(const items of[[],['A'],['B'],['A','B']]){
   await button('reset');for(const item of items){await clickPoint(...(item==='A'?[841,649]:[803,638]));await tick(224);}
   await button('reset');await tick(240);assert.equal((await snapshot()).state,'both');assert.equal((await snapshot()).busy,false);assert.equal((await measure('both')).pixelSha256,initialFrame.pixelSha256);
  }
  await clickPoint(841,649);await tick(96);await button('reset');await tick(300);assert.equal((await snapshot()).state,'both');assert.equal((await measure('both')).pixelSha256,initialFrame.pixelSha256);
  // Comparison and camera changes during a real transition do not reset it.
  await clickPoint(803,638);await button('compare');await tick(96);assert.equal((await snapshot()).busy,true);await measure('both');
  await setNative(true);await setNative(false);await tick(128);assert.equal((await snapshot()).state,'b_removed');assert.equal((await snapshot()).busy,false);
  await button('compare');assert.equal((await measure('b_removed')).pixelSha256,bFirst.end.pixelSha256);await button('reset');
  const finalSnapshot=await snapshot();assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const result={authorCheckOnly:true,checkedUtc:new Date().toISOString(),browser:browser.version(),viewport:{width:1920,height:1080},artistManifest:initial.artistManifest,artStatus:initial.artStatus,diagnostics:initial.diagnostics,maskCheck,negativePoints:negatives,initialFrame,transitionResults,finalOrderA:finalA,finalOrderB:finalB,realOrderEvents:orderEvents,finalSnapshot,checks:{realMouseBothOrders:true,sameNewlyVisibleBPoint828647:true,exactLumaLookup:true,exactEndpointPixels:true,exactTransitionSupports:true,transitionDurationMs:200,noChangeOutsideRoi:true,fixedRimAndLinenPreserved:true,rapidClickRejectedWhileBusy:true,noRespawnOnRepeatViewOrComparison:true,resetAllStatesAndMidTransition:true,sourceComparisonDuringTransition:true,nativeAndDetailInput:true},consoleErrors:errors,externalRequests:external,openObservations:['ART PARTIAL; A-01/B-01','132 mixed junction pixels remain for independent temporal/art review, not classified as shadow','independent Technical/Visual QA and human acceptance not performed by Builder']};
  fs.writeFileSync(path.join(output,'AUTHOR_CHECK.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
}
check().catch(error=>{console.error(error);process.exitCode=1;});
