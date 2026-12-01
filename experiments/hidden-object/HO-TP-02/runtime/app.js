'use strict';
const SOURCE_SHA256='f6f96897290470778067ae15cba408418673f7578c38195736bee60fb822a65e';
const FULL=[0,0,1672,941],DETAIL=[760,610,170,100],ROI=[650,560,330,255];
const STATES=['both','a_removed','b_removed','both_removed'];
const ITEMS={both:['A','B'],a_removed:['B'],b_removed:['A'],both_removed:[]};
const NEXT={both:{A:'a_removed',B:'b_removed'},a_removed:{B:'both_removed'},b_removed:{A:'both_removed'}};
const LABEL={both:'Обе булочки на месте',a_removed:'A снята; B остаётся',b_removed:'B снята; A остаётся',both_removed:'Обе булочки сняты'};
const DURATION=200,PIXELS=1672*941;
const canvas=document.querySelector('#scene'),context=canvas.getContext('2d');
const viewport=document.querySelector('#viewport'),caption=document.querySelector('#caption'),statusLine=document.querySelector('#status');
const compareButton=document.querySelector('#compare'),detailButton=document.querySelector('#detail'),nativeButton=document.querySelector('#native'),resetButton=document.querySelector('#reset');
const working=new OffscreenCanvas(1672,941),workingContext=working.getContext('2d');
const frames={},masks={},edges={},events=[];
let sourceImage,workImageData,loaded=false,artReady=false,artError=null,artLoading=false;
let comparison=false,detail=false,nativePixels=false,run=1,state='both',lastSourcePoint=null;
let transition=null,animationFrame=0,diagnostics=null;
function rectangle(){return detail?DETAIL:FULL;}
function reason(){return artLoading?'ART_LOADING':artError?'ART_INVALID':!artReady?'ART_PENDING':comparison?'SOURCE_COMPARISON':transition?'TRANSITION':state==='both_removed'?'ALL_REMOVED':null;}
function sourcePoint(clientX,clientY){
  const b=canvas.getBoundingClientRect(),[x,y,w,h]=rectangle();
  if(clientX<b.left||clientY<b.top||clientX>=b.right||clientY>=b.bottom)return null;
  return[x+(clientX-b.left)*w/b.width,y+(clientY-b.top)*h/b.height];
}
function maskAt(maskState,item,x,y){
  if(!artReady||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=1672||y>=941)return false;
  return (masks[maskState]?.[item]?.[Math.floor(y)*1672+Math.floor(x)]??0)>=128;
}
function contourAt(x,y){for(const item of ITEMS[state])if(maskAt(state,item,x,y))return item;return null;}
function hitTest(x,y){return reason()?null:contourAt(x,y);}
function note(type,extra={}){events.push({type,run,state,...extra});if(events.length>64)events.shift();}
function fit(){
  const[,,w,h]=rectangle(),scale=nativePixels?1:Math.min(viewport.clientWidth/w,(viewport.clientHeight-caption.offsetHeight)/h);
  canvas.style.width=(w*Math.max(0,scale))+'px';canvas.style.height=(h*Math.max(0,scale))+'px';
}
function draw(){
  if(!loaded)return;
  const[x,y,w,h]=rectangle();if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  context.drawImage(comparison?sourceImage:working,x,y,w,h,0,0,w,h);
  canvas.style.imageRendering=detail?'pixelated':'auto';
}
function render(){
  draw();compareButton.setAttribute('aria-pressed',String(comparison));
  compareButton.textContent=comparison?'Вернуться к рабочему кадру':'Показать исходник';
  detailButton.setAttribute('aria-pressed',String(detail));detailButton.textContent=detail?'Вернуться к полному кадру':'Крупно: стык A/B';
  nativeButton.setAttribute('aria-pressed',String(nativePixels));nativeButton.textContent=nativePixels?'Вписать в окно':'Исходные пиксели 1:1';
  caption.textContent=(comparison?'Исходник C2':artReady?'Рабочий кадр · '+LABEL[state]:'Рабочий кадр · ART_PENDING')+(detail?' · стык A/B [760,610,170,100]':' · полный 1672×941');
  statusLine.textContent=artError?'ART_INVALID · '+artError:!artReady?'ART_PENDING · ожидается точный полный manifest: четыре растра и state-dependent видимые маски. Подбор выключен.':comparison?'Исходное сравнение · прогон сохранён, подбор выключен.':transition?'Локальный переход · ввод временно выключен.':LABEL[state]+(state==='both_removed'?'. Reset начинает новый прогон.':'. Нажмите видимую A или B.');
  canvas.setAttribute('aria-label',comparison?'Исходник; подбор выключен':artReady?LABEL[state]:'Рабочий кадр; подбор ожидает полный арт-пакет');
  document.querySelector('#limits').textContent=artReady?'Исследовательский кандидат · ART PARTIAL. Оговорки A-01/B-01; художественное принятие — Макс.':'ART_PENDING: код четырёх состояний подготовлен; реальный пакет ещё не подключён, подбор недоступен.';
  canvas.style.cursor='default';fit();
}
function commitWork(){workingContext.putImageData(workImageData,0,0);}
function animate(now){
  animationFrame=0;if(!transition)return;
  const t=transition;t.progress=Math.max(0,Math.min(1,(now-t.startedAt)/DURATION));
  const from=frames[t.from],to=frames[t.to],data=workImageData.data;
  for(const index of edges[t.from+'>'+t.to].indices){const offset=index*4;for(let c=0;c<3;c++)data[offset+c]=Math.round(from[offset+c]+t.progress*(to[offset+c]-from[offset+c]));}
  if(t.progress===1){data.set(to);transition=null;note('transition_end',{from:t.from,to:t.to,item:t.item});}
  commitWork();draw();if(transition)animationFrame=requestAnimationFrame(animate);else render();
}
canvas.addEventListener('pointermove',event=>{lastSourcePoint=sourcePoint(event.clientX,event.clientY);canvas.style.cursor=lastSourcePoint&&hitTest(...lastSourcePoint)?'pointer':'default';});
canvas.addEventListener('pointerleave',()=>{canvas.style.cursor='default';});
canvas.addEventListener('click',event=>{
  const point=sourcePoint(event.clientX,event.clientY);if(!point)return;
  const item=hitTest(...point);if(!item){note('click_ignored',{sourcePoint:point,reason:reason()??'NO_VISIBLE_OBJECT'});return;}
  const from=state,to=NEXT[from][item];state=to;
  transition={from,to,item,progress:0,durationMs:DURATION,startedAt:performance.now()};
  note('pickup',{item,from,to,sourcePoint:point});render();animationFrame=requestAnimationFrame(animate);
});
compareButton.addEventListener('click',()=>{comparison=!comparison;render();});
detailButton.addEventListener('click',()=>{detail=!detail;render();});
nativeButton.addEventListener('click',()=>{nativePixels=!nativePixels;render();});
resetButton.addEventListener('click',()=>{
  cancelAnimationFrame(animationFrame);animationFrame=0;transition=null;state='both';run++;comparison=false;
  workImageData.data.set(frames.both);commitWork();note('reset');render();
});
new ResizeObserver(fit).observe(viewport);
window.HOTP02=Object.freeze({
  snapshot:()=>({checkpoint:artReady?'TECHNICAL_CANDIDATE_ART_PARTIAL':'ART_PENDING',loaded,artReady,artLoading,readyForPickup:loaded&&!reason(),inputBlockedBy:reason(),artError,state:loaded?state:null,availableStates:artReady?STATES.slice():loaded?['both']:[],run,comparison,detail,nativePixels,viewRect:rectangle().slice(),sourceSize:[1672,941],roi:ROI.slice(),sourceSha256:SOURCE_SHA256,artistManifest:window.HOTP02_ART?.identity?{...window.HOTP02_ART.identity}:null,artStatus:artReady?window.HOTP02_ART.artStatus:'ART_PENDING',lastSourcePoint:lastSourcePoint?.slice()??null,busy:!!transition,transition:transition?{...transition}:null,events:events.map(e=>({...e,sourcePoint:e.sourcePoint?.slice()})),diagnostics:diagnostics?JSON.parse(JSON.stringify(diagnostics)):null}),
  sourcePoint,contourAt,hitTest,maskAt,
});
async function image(entry){const img=new Image();img.src=entry.dataUrl;await img.decode();if(img.naturalWidth!==1672||img.naturalHeight!==941)throw new Error('Размер входа отличается от1672×941: '+entry.path);return img;}
async function pixels(entry){const img=await image(entry),surface=new OffscreenCanvas(1672,941),ctx=surface.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,1672,941).data;}
async function binary(entry,label){
  const rgba=await pixels(entry),luma=new Uint8Array(PIXELS);
  for(let index=0;index<PIXELS;index++){
    const offset=index*4,value=rgba[offset];
    if((value!==0&&value!==255)||rgba[offset+1]!==value||rgba[offset+2]!==value||rgba[offset+3]!==255)throw new Error('Binary L0/255 expected: '+label);
    luma[index]=value;
  }
  return luma;
}
function delta(from,to){
  const indices=[],bbox=[1672,941,-1,-1];
  for(let index=0;index<PIXELS;index++){const offset=index*4;if(from[offset]===to[offset]&&from[offset+1]===to[offset+1]&&from[offset+2]===to[offset+2])continue;indices.push(index);const x=index%1672,y=Math.floor(index/1672);bbox[0]=Math.min(bbox[0],x);bbox[1]=Math.min(bbox[1],y);bbox[2]=Math.max(bbox[2],x);bbox[3]=Math.max(bbox[3],y);}
  return{indices,bbox:indices.length?bbox:null};
}
async function loadArt(art){
  if(art.sourceSha256!==SOURCE_SHA256||!art.identity?.sha256||!art.identity?.path)throw new Error('Нет exact manifest identity/source в привязке.');
  for(const name of STATES.slice(1)){
    if(!art.frames?.[name])throw new Error('Нет полного состояния '+name);
    frames[name]=await pixels(art.frames[name]);
    for(let index=0;index<PIXELS;index++){
      const offset=index*4,x=index%1672,y=Math.floor(index/1672);
      if(frames[name][offset+3]!==255)throw new Error('Полное состояние имеет прозрачность: '+name);
      if((x<650||x>=980||y<560||y>=815)&&(frames[name][offset]!==frames.both[offset]||frames[name][offset+1]!==frames.both[offset+1]||frames[name][offset+2]!==frames.both[offset+2]))throw new Error('Изменение вне ROI: '+name+' ('+x+','+y+')');
    }
    if(!delta(frames.both,frames[name]).indices.length)throw new Error('Снятое состояние совпало с исходником: '+name);
  }
  const hitCounts={};
  for(const name of STATES){masks[name]={};hitCounts[name]={};for(const item of ITEMS[name]){
    const entry=art.hits?.[name]?.[item];if(!entry)throw new Error('Нет видимой hit mask '+name+'/'+item);
    const luma=await binary(entry,name+'/'+item);let count=0;
    for(let index=0;index<PIXELS;index++){
      if(luma[index]>=128){count++;const x=index%1672,y=Math.floor(index/1672);if(x<650||x>=980||y<560||y>=815)throw new Error('Hit вне ROI: '+name+'/'+item);}
    }
    if(!count)throw new Error('Пустая hit mask '+name+'/'+item);masks[name][item]=luma;hitCounts[name][item]=count;
  }}
  const newlyVisibleB=[];
  for(let index=0;index<PIXELS;index++){
    if(masks.both.A[index]&&masks.both.B[index])throw new Error('Исходные видимые A/B перекрываются в hit masks.');
    if(masks.both.A[index]!==masks.b_removed.A[index])throw new Error('Видимая A изменилась после B: ('+(index%1672)+','+Math.floor(index/1672)+')');
    if(masks.both.B[index]&&!masks.a_removed.B[index])throw new Error('Потеря исходно видимой B после A.');
    if(masks.a_removed.B[index]&&!masks.both.B[index])newlyVisibleB.push(index);
  }
  if(!newlyVisibleB.length)throw new Error('B после A не получила реальной новой видимой области.');
  const edgeSummary={};
  for(const[from,item,to]of [['both','A','a_removed'],['both','B','b_removed'],['a_removed','B','both_removed'],['b_removed','A','both_removed']]){
    const key=from+'>'+to,d=delta(frames[from],frames[to]);if(!d.indices.length)throw new Error('Пустой реальный переход '+key);
    const declared=art.transitions?.[key];
    if(!declared||declared.from!==from||declared.to!==to||declared.item!==item||declared.durationMs!==DURATION||declared.destinationSha256!==art.frames[to].sha256)throw new Error('Exact transition identity mismatch: '+key);
    const support=await binary(declared.mask,key),fromPixels=frames[from],toPixels=frames[to];
    for(let index=0;index<PIXELS;index++){
      const offset=index*4,diff=fromPixels[offset]!==toPixels[offset]||fromPixels[offset+1]!==toPixels[offset+1]||fromPixels[offset+2]!==toPixels[offset+2];
      if((support[index]>=128)!==diff)throw new Error('Transition support differs from actual delta: '+key+' ('+(index%1672)+','+Math.floor(index/1672)+')');
    }
    if(d.indices.length!==declared.changedPixels)throw new Error('Transition count mismatch: '+key);
    edges[key]=d;
    const outsideVisible=d.indices.filter(index=>!masks[from][item][index]);
    edgeSummary[key]={item,changedPixels:d.indices.length,bbox:d.bbox,supportSha256:declared.mask.sha256,exactSupportVerified:true,outsideBinaryHit:outsideVisible.length,outsideBinaryHitExamples:outsideVisible.slice(0,12).map(i=>[i%1672,Math.floor(i/1672)])};
  }
  // These are observations, not a claim that all delta pixels outside a binary
  // hit are defects: antialias/contact changes require inspection of real art.
  const backgroundConsistency={};
  for(const[first,second,item]of [['a_removed','a_removed>both_removed','B'],['b_removed','b_removed>both_removed','A']]){
    const changedFirst=new Set(delta(frames.both,frames[first]).indices);
    const shared=edges[second].indices.filter(index=>changedFirst.has(index)&&!masks[first][item][index]);
    backgroundConsistency[second]={alreadyChangedAgain:edges[second].indices.filter(i=>changedFirst.has(i)).length,alreadyChangedAgainOutsideVisible:shared.length,examples:shared.slice(0,20).map(i=>[i%1672,Math.floor(i/1672)])};
  }
  diagnostics={hitCounts,newlyVisibleBCount:newlyVisibleB.length,newlyVisibleBExamples:newlyVisibleB.slice(0,20).map(i=>[i%1672,Math.floor(i/1672)]),edges:edgeSummary,backgroundConsistency};
  artReady=true;
}
async function start(){
  const input=window.HOTP02_SOURCE;if(!input||input.sha256!==SOURCE_SHA256)throw new Error('Нет exact C2; выполните pack.ps1.');
  sourceImage=await image(input);workingContext.drawImage(sourceImage,0,0);workImageData=workingContext.getImageData(0,0,1672,941);frames.both=workImageData.data.slice();loaded=true;
  for(const button of[compareButton,detailButton,nativeButton,resetButton])button.disabled=false;
  if(window.HOTP02_ART){artLoading=true;try{await loadArt(window.HOTP02_ART);}catch(error){artError=error.message;artReady=false;statusLine.classList.add('error');}finally{artLoading=false;}}
  render();
}
start().catch(error=>{statusLine.textContent=error.message;statusLine.classList.add('error');});
