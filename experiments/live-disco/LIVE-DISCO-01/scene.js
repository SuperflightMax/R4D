import {createLighting} from './lighting.js';
import {createStage} from './stage.js';
// All coordinates are in the unchanged source's 864 x 1536 space.
// The source bitmap is the visible art. The generated plate is exposed only
// inside the five cleared character silhouettes, underneath their moving sprites.
export const TAU = Math.PI * 2;
export const characters = [
  {id:'yellow', pivot:[182,491], box:[102,350,159,153], path:'M115 432 Q110 425 116 418 Q123 415 128 429 L133 413 Q130 396 141 382 L138 374 Q151 360 176 357 Q189 353 197 366 L203 378 Q218 380 224 392 L232 396 Q237 386 245 390 Q253 394 249 403 L245 410 Q242 417 234 423 Q241 444 227 463 L216 477 Q227 488 215 493 Q204 497 198 480 L178 482 Q177 498 164 499 Q153 498 156 489 L158 477 Q145 474 139 459 Q126 461 117 449 Q110 446 114 438 Z'},
  {id:'pink', pivot:[685,494], box:[613,350,146,153], path:'M632 421 Q623 410 622 401 Q620 394 626 391 Q632 389 638 396 L643 403 Q651 393 668 392 L673 373 Q680 353 689 361 L702 376 Q715 370 730 377 Q746 384 735 401 L727 415 Q737 428 735 443 L743 432 Q750 429 753 436 Q755 443 748 449 L736 460 Q734 476 719 482 L720 488 Q717 498 706 495 L696 487 L679 487 Q672 498 661 493 Q655 490 664 480 Q647 471 642 450 L633 439 Q626 432 632 421 Z'},
  {id:'blue', pivot:[100,1240], box:[14,1091,173,163], path:'M30 1154 Q35 1136 51 1123 L64 1112 Q73 1098 88 1103 L101 1115 Q121 1115 138 1130 L150 1137 L154 1125 Q160 1117 167 1122 Q173 1120 177 1128 L175 1144 Q172 1153 162 1156 L156 1168 Q164 1187 158 1203 L155 1223 Q149 1233 134 1237 L130 1245 L111 1245 L103 1235 L82 1234 L75 1246 L58 1243 L60 1232 Q44 1226 42 1213 L40 1202 L31 1199 Q22 1191 26 1180 Q17 1171 23 1161 Z'},
  {id:'green', pivot:[758,1240], box:[682,1084,157,170], path:'M696 1143 L690 1125 Q685 1119 691 1114 Q687 1105 695 1102 Q705 1097 712 1104 L719 1110 Q719 1116 712 1121 L717 1135 Q725 1121 741 1118 L729 1107 Q726 1096 736 1093 Q755 1091 771 1100 Q795 1089 814 1105 L826 1115 Q831 1125 819 1133 L813 1141 Q820 1157 813 1178 L817 1188 Q829 1187 833 1195 L830 1208 Q824 1215 815 1210 L805 1225 L799 1240 L785 1245 L774 1232 L748 1235 L744 1245 L728 1247 Q716 1243 725 1233 L725 1224 Q707 1216 705 1195 Q697 1174 702 1159 Z'},
  {id:'dj', pivot:[438,394], box:[358,286,176,116], path:'M371 377 Q361 372 366 352 L374 337 Q378 319 393 312 Q421 295 445 302 Q475 302 488 322 L496 329 L500 319 Q495 316 501 308 L505 304 L504 296 Q507 288 512 294 L514 306 Q521 302 524 310 Q529 313 525 320 L519 326 Q515 343 501 355 L490 364 Q489 382 476 392 L397 397 Q385 389 384 377 Q377 383 371 377 Z'}
];

export function createScene(api, source, plate, config, eqPlate) {
  const {createCanvas, Path2D} = api;
  const W=config.width,H=config.height;
  const bitmap=(w,h)=>createCanvas(w,h);
  const background=bitmap(W,H), b=background.getContext('2d');
  b.drawImage(source,0,0,W,H);
  const sprites=characters.map(c=>{
    const path=new Path2D(c.path);
    // A tiny expansion clears the old anti-aliased source edge as well.
    // A soft outward margin blends the reconstructed floor into unchanged art.
    const clear=bitmap(W,H),cl=clear.getContext('2d');
    cl.strokeStyle='#fff';cl.fillStyle='#fff';cl.lineWidth=28;cl.filter='blur(10px)';cl.stroke(path);cl.fill(path);
    cl.filter='none';cl.lineWidth=4;cl.stroke(path);cl.fill(path);
    cl.globalCompositeOperation='source-in';cl.drawImage(plate,0,0,W,H);
    b.drawImage(clear,0,0);
    const [x,y,w,h]=c.box, s=bitmap(w,h),sc=s.getContext('2d');
    sc.translate(-x,-y);sc.clip(path);sc.drawImage(source,0,0,W,H);
    return {...c,bitmap:s};
  });
  const stage=createStage({createCanvas,Path2D},source,eqPlate,config);
  stage.clearSpeakers(b);
  // DJ's deck remains a foreground occluder even while the DJ nods behind it.
  const desk=new Path2D('M332 388 Q433 376 541 391 L539 431 Q436 442 334 431 Z');
  const title=new Path2D('M246 67 Q288 37 438 39 Q546 39 614 91 L612 128 Q444 166 251 137 Z');
  const floor=new Path2D('M117 484 Q432 457 749 486 L828 1221 Q433 1284 37 1227 Z');
  const discPaths=[[221,725,69,36],[649,725,70,36]];
  const lighting=createLighting({createCanvas,Path2D},source,config,eqPlate);
  function glow(ctx,x,y,rx,ry,color,alpha=1){
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(.28,color);g.addColorStop(1,'transparent');
    ctx.globalAlpha=alpha;ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function line(ctx,points,color,width,alpha=1){
    ctx.save();ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.restore();
  }
  function ring(ctx,x,y,rx,ry,color,p){
    ctx.save();ctx.globalAlpha=p;ctx.strokeStyle=color;ctx.lineWidth=2.5;ctx.shadowColor=color;ctx.shadowBlur=9;
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.stroke();ctx.restore();
  }
  return function render(canvas,time){
    const ctx=canvas.getContext('2d');const t=((time%config.duration)+config.duration)%config.duration;
    const u=t/config.duration, beat=TAU*t*config.bpm/60;
    const pulse=Math.pow((1+Math.cos(beat))/2,7);
    ctx.clearRect(0,0,W,H);ctx.drawImage(background,0,0);
    lighting.floor(ctx,t);
    lighting.spotlights(ctx,t);
    lighting.equalizers(ctx,t,'wall');
    stage.speakers(ctx,t);
    // Source cutouts: five different phase/frequency cycles, no global image wobble.
    for(const c of sprites){
      const p=config.characters[c.id],a=TAU*p.cycles*u+p.phase;
      const x=c.pivot[0]+Math.sin(a)*p.sway,y=c.pivot[1]-p.bounce*(.5+.5*Math.sin(a*2));
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(a)*p.rotation);
      ctx.scale(1+p.squash*Math.cos(a*2),1-p.squash*Math.cos(a*2));
      ctx.drawImage(c.bitmap,c.box[0]-c.pivot[0],c.box[1]-c.pivot[1]);ctx.restore();
    }
    ctx.save();ctx.clip(desk);ctx.drawImage(source,0,0,W,H);ctx.restore();
    stage.vinyl(ctx,t);
    stage.accents(ctx,t);
    lighting.equalizers(ctx,t,'front');
    // All fixture rows are grouped in stage.accents; avoid duplicate emission.
  };
}
