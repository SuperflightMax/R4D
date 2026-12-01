'use strict';
const {chromium}=require('C:/Users/user/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root='K:/Agents/R4D/Review/HO-TP-02/runtime';
const output=path.join(root,'output/playwright');

async function check(){
  fs.mkdirSync(output,{recursive:true});
  const errors=[],external=[];
  const browser=await chromium.launch({executablePath:'C:/Users/user/AppData/Local/ms-playwright/chromium-1208/chrome-win64/chrome.exe',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    page.on('requestfailed',request=>errors.push(request.url()+': '+request.failure()?.errorText));
    await page.route(/^https?:\/\//,route=>{external.push(route.request().url());return route.abort();});
    await page.goto(pathToFileURL(path.join(root,'index.html')).href);
    await page.waitForFunction(()=>window.HOTP02?.snapshot().loaded);
    const state=()=>page.evaluate(()=>window.HOTP02.snapshot());
    const initial=await state();
    assert.equal(initial.checkpoint,'ART_PENDING');assert.equal(initial.readyForPickup,false);
    assert.deepEqual(initial.availableStates,['both']);assert.equal(initial.artistManifest,null);
    await page.evaluate(async()=>{
      const image=new Image();image.src=window.HOTP02_SOURCE.dataUrl;await image.decode();
      const reference=new OffscreenCanvas(1672,941),ctx=reference.getContext('2d');
      ctx.drawImage(image,0,0);window.__tp02Reference=reference;
    });
    async function inspect(){
      return page.evaluate(async()=>{
        const canvas=document.querySelector('#scene'),r=canvas.getBoundingClientRect(),view=window.HOTP02.snapshot().viewRect;
        const bytes=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        const expected=window.__tp02Reference.getContext('2d').getImageData(...view).data;
        let differences=0;for(let i=0;i<bytes.length;i++)if(bytes[i]!==expected[i])differences++;
        const digest=await crypto.subtle.digest('SHA-256',bytes);
        const viewport=document.querySelector('#viewport'),clip=viewport.getBoundingClientRect();
        const visible={left:Math.max(r.left,clip.left),right:Math.min(r.right,clip.right),top:Math.max(r.top,clip.top),bottom:Math.min(r.bottom,clip.bottom)};
        const controlsOutside=[...document.querySelectorAll('button,figcaption,#status,footer')].every(e=>{
          const b=e.getBoundingClientRect();return b.bottom<=visible.top||b.top>=visible.bottom||b.right<=visible.left||b.left>=visible.right;
        });
        return {sourceDifferences:differences,pixelSha256:[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join(''),viewRect:view,canvasSize:[canvas.width,canvas.height],bounds:{x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom},documentHeight:document.documentElement.scrollHeight,frameHeight:viewport.clientHeight,frameScrollHeight:viewport.scrollHeight,controlsOutside};
      });
    }
    function assertFit(display){
      assert.equal(display.sourceDifferences,0);assert.ok(display.bounds.x>=0&&display.bounds.y>=0&&display.bounds.right<=1920&&display.bounds.bottom<=1080);
      assert.equal(display.documentHeight,1080);assert.ok(display.frameScrollHeight<=display.frameHeight+1);assert.equal(display.controlsOutside,true);
      assert.ok(Math.abs(display.bounds.width/display.bounds.height-display.viewRect[2]/display.viewRect[3])<.001);
    }
    async function button(id){await page.locator('#'+id).click();}
    async function pendingClick([x,y]){
      const before=await state(),rect=await page.locator('#scene').boundingBox();
      const [vx,vy,vw,vh]=before.viewRect;
      await page.mouse.click(rect.x+(x-vx)*rect.width/vw,rect.y+(y-vy)*rect.height/vh);
      const after=await state();assert.equal(after.run,before.run);assert.equal(after.state,'both');assert.equal(after.readyForPickup,false);
    }
    const projectedPoints=[];
    async function checkProjection(point){
      const view=(await state()).viewRect,bounds=await page.locator('#scene').boundingBox();
      await page.mouse.move(bounds.x+(point[0]-view[0])*bounds.width/view[2],bounds.y+(point[1]-view[1])*bounds.height/view[3]);
      const observed=(await state()).lastSourcePoint;
      assert.ok(observed&&Math.abs(observed[0]-point[0])<1.5&&Math.abs(observed[1]-point[1])<1.5);
      projectedPoints.push({viewRect:view,native:(await state()).nativePixels,expected:point,observed});
    }
    const full=await inspect();assertFit(full);assert.ok(full.bounds.width>1400);
    await checkProjection([841,649]);await checkProjection([803,638]);
    for(const point of [[841,649],[803,638],[829,650],[841,667],[818,692],[1400,600]])await pendingClick(point);
    await page.screenshot({path:path.join(output,'source-only-full-v001-1920x1080.png')});
    await button('compare');const sourceFull=await inspect();assert.deepEqual(sourceFull,full);assert.equal((await state()).run,initial.run);
    await button('compare');await button('detail');const detail=await inspect();assertFit(detail);assert.deepEqual(detail.viewRect,[760,610,170,100]);
    await checkProjection([841,649]);await checkProjection([803,638]);
    for(const point of [[841,649],[803,638],[829,650],[841,667]])await pendingClick(point);
    await page.screenshot({path:path.join(output,'source-only-detail-v001-1920x1080.png')});
    await button('compare');const sourceDetail=await inspect();assert.deepEqual(sourceDetail,detail);assert.equal((await state()).run,initial.run);
    await button('native');const detailNative=await inspect();assert.equal(detailNative.bounds.width,170);assert.equal(detailNative.bounds.height,100);assert.equal(detailNative.sourceDifferences,0);
    await checkProjection([841,649]);await checkProjection([803,638]);
    await button('reset');const resetState=await state();assert.equal(resetState.run,initial.run+1);assert.equal(resetState.comparison,false);assert.equal(resetState.detail,true);assert.equal(resetState.nativePixels,true);assert.equal((await inspect()).sourceDifferences,0);
    await button('detail');const fullNative=await inspect();assert.equal(fullNative.bounds.width,1672);assert.equal(fullNative.bounds.height,941);assert.equal(fullNative.sourceDifferences,0);
    assert.equal(fullNative.controlsOutside,true);await checkProjection([841,649]);await checkProjection([803,638]);
    await button('native');const returned=await inspect();assertFit(returned);assert.deepEqual(returned.bounds,full.bounds);assert.equal(returned.pixelSha256,full.pixelSha256);
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    const result={checkpoint:'ART_PENDING',authorCheckOnly:true,checkedUtc:new Date().toISOString(),browser:browser.version(),viewport:{width:1920,height:1080},initial,full,detail,detailNative,fullNative,returned,projectedPoints,checks:{exactFullSourcePixels:true,exactDetailCropPixels:true,fullFitWithoutVerticalScroll:true,sameSourceWorkingScale:true,detailAndNativeViews:true,sourceCoordinateProjection:true,resetKeepsView:true,viewChangesKeepRun:true,noFakePickup:true,controlsOutsideArt:true},consoleErrors:errors,externalRequests:external,notChecked:['art-restored states','state-dependent A/B hit masks','both pickup orders','B revealed after A','local transitions and contact shadows','independent QA','human art acceptance']};
    fs.writeFileSync(path.join(output,'source-only-author-check-v001.json'),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify(result,null,2));
  }finally{await browser.close();}
}
check().catch(error=>{console.error(error);process.exitCode=1;});
