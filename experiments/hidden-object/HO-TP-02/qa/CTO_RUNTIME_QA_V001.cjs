'use strict';
// Independent black-box QA. Only real mouse input changes the application.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/user/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'CTO_FINAL_EXPECTED_V001.json'),'utf8'));
const out=cfg.outputDir;
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const fileHashes=()=>Object.fromEntries(cfg.runnableFiles.map(r=>[r.path,sha(fs.readFileSync(r.path))]));

async function main(){
  fs.mkdirSync(out,{recursive:true});
  assert(!fs.existsSync(path.join(out,'CTO_TECH_QA_V001.json')),'Do not overwrite completed evidence');
  const before=fileHashes();
  for(const r of cfg.runnableFiles)assert.equal(before[r.path],r.sha256,r.path);
  const browser=await chromium.launch({headless:true,executablePath:'C:/Users/user/AppData/Local/ms-playwright/chromium-1208/chrome-win64/chrome.exe'});
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  const errors=[],external=[],checks=[],transitionChecks=[],endpointHashes=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});
  const snapshot=()=>page.evaluate(()=>window.HOTP02.snapshot());
  const stable=()=>page.waitForFunction(()=>window.HOTP02?.snapshot().artReady&&!window.HOTP02.snapshot().busy,null,{timeout:5000});
  async function frame(){
    return page.evaluate(async()=>{
      const c=document.querySelector('#scene'),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      const h=await crypto.subtle.digest('SHA-256',a);
      return {size:[c.width,c.height],sha256:Array.from(new Uint8Array(h)).map(x=>x.toString(16).padStart(2,'0')).join('')};
    });
  }
  async function exact(state){
    await stable();const s=await snapshot();assert.equal(s.state,state);
    const f=await frame(),key=s.detail?'detail':'full';
    assert.deepEqual(s.viewRect,s.detail?cfg.detailRect:[0,0,1672,941]);
    assert.equal(f.sha256,cfg.frames[s.comparison?'both':state][key],state+' '+key);
    return f;
  }
  async function point(x,y){
    const s=await snapshot(),b=await page.locator('#scene').boundingBox(),[vx,vy,vw,vh]=s.viewRect;
    const p={x:b.x+(x+.5-vx)*b.width/vw,y:b.y+(y+.5-vy)*b.height/vh};
    assert(p.x>=0&&p.x<1920&&p.y>=0&&p.y<1080);return p;
  }
  async function click(x,y){const p=await point(x,y);await page.mouse.click(p.x,p.y);}
  async function button(id){await page.locator('#'+id).click();}
  async function reset(){await button('reset');await exact('both');}
  async function unchangedClick(x,y){const s=await snapshot(),f=await frame();await click(x,y);await stable();assert.equal((await snapshot()).state,s.state);assert.equal((await frame()).sha256,f.sha256);}
  async function transition(x,y,from,to,name){
    await exact(from);
    await page.evaluate(()=>{const c=document.querySelector('#scene');window.__ctoSample={start:c.getContext('2d').getImageData(0,0,c.width,c.height).data.slice()}});
    await click(x,y);await page.waitForTimeout(75);
    const mid=await page.evaluate(()=>{
      const c=document.querySelector('#scene'),s=window.HOTP02.snapshot();
      window.__ctoSample.mid=c.getContext('2d').getImageData(0,0,c.width,c.height).data.slice();
      window.__ctoSample.progress=s.transition?.progress??null;
      return {busy:s.busy,progress:window.__ctoSample.progress,png:c.toDataURL('image/png')};
    });
    fs.writeFileSync(path.join(out,name+'-middle.png'),Buffer.from(mid.png.split(',')[1],'base64'));
    assert.equal(mid.busy,true,'Expected real intermediate frame '+name);assert(mid.progress>0&&mid.progress<1);
    const end=await exact(to);
    const result=await page.evaluate(({checkFA01})=>{
      const c=document.querySelector('#scene'),end=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      const {start,mid,progress}=window.__ctoSample;let outsideDelta=0,maxMixError=0,moving=0;
      for(let p=0;p<end.length;p+=4){let changed=false;for(let k=0;k<4;k++)if(start[p+k]!==end[p+k])changed=true;
        for(let k=0;k<4;k++){if(!changed&&mid[p+k]!==start[p+k])outsideDelta++;
          maxMixError=Math.max(maxMixError,Math.abs(mid[p+k]-Math.round(start[p+k]*(1-progress)+end[p+k]*progress)))}
        if(changed&&mid[p]!==start[p]&&mid[p]!==end[p])moving++;
      }
      let fa01ChangedChannels=null;
      if(checkFA01){fa01ChangedChannels=0;for(let y=644;y<651;y++)for(let x=834;x<836;x++)for(let k=0;k<4;k++){const i=(y*c.width+x)*4+k;if(mid[i]!==start[i]||end[i]!==start[i])fa01ChangedChannels++}}
      delete window.__ctoSample;return {progress,outsideDelta,maxMixError,moving,fa01ChangedChannels};
    },{checkFA01:from==='a_removed'&&to==='both_removed'});
    assert.equal(result.outsideDelta,0);assert(result.maxMixError<=1);assert(result.moving>0);
    if(result.fa01ChangedChannels!==null)assert.equal(result.fa01ChangedChannels,0,'FA-01 must stay fixed through actual second pickup');
    transitionChecks.push({name,from,to,...result,endSha256:end.sha256});
  }
  try{
    await page.goto(pathToFileURL(path.join(cfg.runtimeDir,'index.html')).href);
    await page.waitForFunction(()=>window.HOTP02?.snapshot().artReady,null,{timeout:15000});
    const initial=await snapshot();assert.equal(initial.artError,null);assert.equal(initial.artistManifest.sha256,cfg.artManifestSha256);
    assert.deepEqual(initial.availableStates,['both','a_removed','b_removed','both_removed']);await exact('both');
    await page.screenshot({path:path.join(out,'initial-full-1920x1080.png')});
    for(const p of [[844,656],[818,692],[883,641],[760,680],[900,675],[1400,600]])await unchangedClick(...p);
    checks.push('Source, four real assets, fixed rim/linen/neighbour/background exclusions');
    await transition(828,647,'both','a_removed','A-first');
    for(const p of [[837,648],[841,649],[844,656]])await unchangedClick(...p);
    const b1=await page.locator('#scene').boundingBox();await button('compare');assert.equal((await snapshot()).comparison,true);await exact('a_removed');await unchangedClick(828,647);await button('compare');await exact('a_removed');const b2=await page.locator('#scene').boundingBox();assert.deepEqual(b1,b2);
    checks.push('Source comparison is read-only and preserves working progress/scale');
    await transition(828,647,'a_removed','both_removed','B-after-A');endpointHashes.push((await frame()).sha256);
    await unchangedClick(803,638);await unchangedClick(841,649);await unchangedClick(828,647);
    checks.push('Initially occluded point removes A, same point then removes revealed B, no respawn');
    await reset();await transition(803,638,'both','b_removed','B-first');await unchangedClick(803,638);
    await transition(828,647,'b_removed','both_removed','A-after-B');endpointHashes.push((await frame()).sha256);assert.equal(endpointHashes[0],endpointHashes[1]);
    checks.push('Reverse mouse order reaches same independently expected final RGBA');
    await reset();const dp=await point(828,647);await page.mouse.dblclick(dp.x,dp.y,{delay:10});await exact('a_removed');await click(828,647);await exact('both_removed');checks.push('Rapid double click cannot pick through the active transition');
    for(const mode of ['detail-fit','detail-native','full-native']){
      await reset();const s=await snapshot();if(!s.detail)await button('detail');
      if(mode==='full-native')await button('detail');
      if(mode!=='detail-fit'&&!(await snapshot()).nativePixels)await button('native');
      if(mode==='detail-fit'&&(await snapshot()).nativePixels)await button('native');
      await exact('both');const ss=await snapshot(),bb=await page.locator('#scene').boundingBox();
      if(ss.nativePixels){assert.equal(bb.width,ss.viewRect[2]);assert.equal(bb.height,ss.viewRect[3])}
      await click(828,647);await exact('a_removed');await click(828,647);await exact('both_removed');checks.push(mode+' real newly revealed B pickup and exact canvas');
      if(mode==='detail-fit')await page.screenshot({path:path.join(out,'final-detail-1920x1080.png')});
    }
    await reset();await click(828,647);await page.waitForTimeout(35);const wasBusy=(await snapshot()).busy;assert(wasBusy);await button('reset');await page.waitForTimeout(260);await exact('both');checks.push('Reset cancels a real active transition without delayed respawn');
    assert.deepEqual(fileHashes(),before);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    const report={at:new Date().toISOString(),verdict:'TECHNICAL_RUNTIME_PASS_WITH_ART_OBSERVATIONS',scope:'Independent real mouse/runtime/pixel checks; no human artistic acceptance',runtimeDir:cfg.runtimeDir,artManifestSha256:cfg.artManifestSha256,checks,transitionChecks,endpointHashes,finalSnapshot:await snapshot(),inputs:before,errors,external};
    fs.writeFileSync(path.join(out,'CTO_TECH_QA_V001.json'),JSON.stringify(report,null,2));
    console.log(JSON.stringify({verdict:report.verdict,checks:checks.length,transitions:transitionChecks.length,endpointHashes,report:path.join(out,'CTO_TECH_QA_V001.json')}));
  }catch(error){fs.writeFileSync(path.join(out,'FAILURE.json'),JSON.stringify({at:new Date().toISOString(),error:error.stack,snapshot:await snapshot().catch(()=>null)},null,2));throw error}
  finally{await browser.close()}
}
main().catch(error=>{console.error(error.stack);process.exitCode=1});
