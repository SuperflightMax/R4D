'use strict';

const SOURCE_SHA256 = 'f6f96897290470778067ae15cba408418673f7578c38195736bee60fb822a65e';
const FULL = [0,0,1672,941];
const DETAIL = [760,610,170,100]; // Display crop only, within admitted ROI; never a hit mask.
const ROI = [650,560,330,255];
const canvas = document.querySelector('#scene');
const context = canvas.getContext('2d');
const viewport = document.querySelector('#viewport');
const caption = document.querySelector('#caption');
const statusLine = document.querySelector('#status');
const compareButton = document.querySelector('#compare');
const detailButton = document.querySelector('#detail');
const nativeButton = document.querySelector('#native');
const resetButton = document.querySelector('#reset');
let sourceImage;
let loaded = false;
let comparison = false;
let detail = false;
let nativePixels = false;
let run = 1;
let lastSourcePoint = null;

function rectangle() { return detail ? DETAIL : FULL; }

function sourcePoint(clientX,clientY) {
  const bounds=canvas.getBoundingClientRect(),[x,y,width,height]=rectangle();
  if(clientX<bounds.left||clientY<bounds.top||clientX>=bounds.right||clientY>=bounds.bottom)return null;
  return [x+(clientX-bounds.left)*width/bounds.width,y+(clientY-bounds.top)*height/bounds.height];
}
// Coordinate inspection only; no hit areas or pickup handler exist before art.
canvas.addEventListener('pointermove',event=>{lastSourcePoint=sourcePoint(event.clientX,event.clientY);});

function fit() {
  const [, , width, height] = rectangle();
  const scale = nativePixels ? 1 : Math.min(viewport.clientWidth / width, (viewport.clientHeight-caption.offsetHeight) / height);
  canvas.style.width = (width * Math.max(0,scale)) + 'px';
  canvas.style.height = (height * Math.max(0,scale)) + 'px';
}

function render() {
  if (!loaded) return;
  const [x,y,width,height] = rectangle();
  canvas.width = width;
  canvas.height = height;
  // Only the genuine initial working state is available at this checkpoint.
  // There are no replacement rasters or hidden pickup areas in the scaffold.
  context.drawImage(sourceImage,x,y,width,height,0,0,width,height);
  canvas.style.imageRendering=detail?'pixelated':'auto';
  compareButton.setAttribute('aria-pressed',String(comparison));
  compareButton.textContent = comparison ? 'Вернуться к рабочему кадру' : 'Показать исходник';
  detailButton.setAttribute('aria-pressed',String(detail));
  detailButton.textContent = detail ? 'Вернуться к полному кадру' : 'Крупно: стык A/B';
  nativeButton.setAttribute('aria-pressed',String(nativePixels));
  nativeButton.textContent = nativePixels ? 'Вписать в окно' : 'Исходные пиксели 1:1';
  caption.textContent = (comparison ? 'Исходник C2' : 'Рабочий кадр · только начальное состояние')
    + (detail ? ' · стык A/B [760,610,170,100]' : ' · полный 1672×941');
  canvas.setAttribute('aria-label',(comparison ? 'Исходный' : 'Рабочий') + (detail ? ' увеличенный стык A/B' : ' полный кадр') + '; подбор пока недоступен');
  fit();
}

compareButton.addEventListener('click',()=>{comparison=!comparison;render();});
detailButton.addEventListener('click',()=>{detail=!detail;render();});
nativeButton.addEventListener('click',()=>{nativePixels=!nativePixels;render();});
resetButton.addEventListener('click',()=>{run++;comparison=false;render();});
new ResizeObserver(fit).observe(viewport);

window.HOTP02 = Object.freeze({
  snapshot: ()=>({
    checkpoint:'ART_PENDING',loaded,readyForPickup:false,
    state:loaded?'both':null,availableStates:loaded?['both']:[],
    run,comparison,detail,nativePixels,viewRect:rectangle().slice(),
    sourceSize:[1672,941],roi:ROI.slice(),sourceSha256:SOURCE_SHA256,
    artistManifest:null,
    lastSourcePoint:lastSourcePoint?.slice()??null,
  }),
  sourcePoint,
});

async function start() {
  const input=window.HOTP02_SOURCE;
  if (!input || input.sha256!==SOURCE_SHA256) throw new Error('Нет exact C2. Выполните pack.ps1 для HO-TP-02; другой исходник не подставляется.');
  sourceImage=new Image();sourceImage.src=input.dataUrl;await sourceImage.decode();
  if(sourceImage.naturalWidth!==1672 || sourceImage.naturalHeight!==941) throw new Error('Размер C2 отличается от1672×941.');
  loaded=true;
  render();
  for(const button of [compareButton,detailButton,nativeButton,resetButton])button.disabled=false;
  statusLine.textContent='ART_PENDING · точный C2 загружен. Ожидаются состояния A/B и зависящие от них видимые маски; подбор выключен.';
}
start().catch(error=>{statusLine.textContent=error.message;statusLine.classList.add('error');});
