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

export function createScene(api, source, plate, config) {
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
  // DJ's deck remains a foreground occluder even while the DJ nods behind it.
  const desk=new Path2D('M332 388 Q433 376 541 391 L539 431 Q436 442 334 431 Z');
  const title=new Path2D('M246 67 Q288 37 438 39 Q546 39 614 91 L612 128 Q444 166 251 137 Z');
  const floor=new Path2D('M117 484 Q432 457 749 486 L828 1221 Q433 1284 37 1227 Z');
  const discPaths=[[221,725,69,36],[649,725,70,36]];
  const ledCache=new Map();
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
    // Light is spatially layered. It never transforms the board/camera.
    ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=config.lightIntensity;
    ctx.save();ctx.clip(floor);
    for(let i=0;i<6;i++){
      const a=TAU*(u*(i%2+1)+i/6);
      glow(ctx,432+Math.sin(a)*245,670+Math.cos(TAU*u+i)*225,95,38,['#04cfff','#fa20d6','#bc74ff'][i%3],.17+.1*pulse);
    }
    for(let i=0;i<18;i++){
      const a=TAU*u+i*2.399;
      const y=500+(i*103%680),x=432+Math.sin(a)*((y-400)*.45);
      glow(ctx,x,y,8+(y-450)*.015,4+(y-450)*.008,['#42e8ff','#ff86ec','#fff6ac'][i%3],.45);
    }
    ctx.restore();
    // Moving spotlights pivot at the existing fixtures.
    for (const [i,x,y,c] of [[0,136,224,'#ff26da'],[1,224,197,'#16dfff'],[2,641,199,'#ffe183'],[3,720,221,'#df55ff']]){
      const target=432+Math.sin(TAU*u*(i%2+1)+i*1.7)*270;
      const g=ctx.createLinearGradient(x,y,target,790);g.addColorStop(0,c);g.addColorStop(1,'transparent');
      ctx.fillStyle=g;ctx.globalAlpha=config.lightIntensity*(.09+.06*Math.sin(beat/4+i)**2);
      ctx.beginPath();ctx.moveTo(x-7,y);ctx.lineTo(target-83,850);ctx.quadraticCurveTo(target,900,target+83,850);ctx.lineTo(x+7,y);ctx.closePath();ctx.fill();
    }
    ctx.restore();
    // Source cutouts: five different phase/frequency cycles, no global image wobble.
    for(const c of sprites){
      const p=config.characters[c.id],a=TAU*p.cycles*u+p.phase;
      const x=c.pivot[0]+Math.sin(a)*p.sway,y=c.pivot[1]-p.bounce*(.5+.5*Math.sin(a*2));
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(a)*p.rotation);
      ctx.scale(1+p.squash*Math.cos(a*2),1-p.squash*Math.cos(a*2));
      ctx.drawImage(c.bitmap,c.box[0]-c.pivot[0],c.box[1]-c.pivot[1]);ctx.restore();
    }
    ctx.save();ctx.clip(desk);ctx.drawImage(source,0,0,W,H);ctx.restore();
    // Each membrane moves inside its static cabinet, with bass-lit rings.
    for(const [x,y,rx,ry,c] of [[71,417,36,43,'#ff4ff2'],[798,417,34,43,'#40d9ff'],[67,320,19,27,'#6dcfff'],[797,320,19,27,'#f470ff']]){
      const s=1+.055*pulse;
      ctx.save();ctx.beginPath();ctx.ellipse(x,y,rx+2,ry+2,0,0,TAU);ctx.clip();
      ctx.drawImage(source,x-rx,y-ry,rx*2,ry*2,x-rx*s,y-ry*s,rx*2*s,ry*2*s);ctx.restore();
      ctx.save();ctx.globalCompositeOperation='screen';ring(ctx,x,y,rx+1,ry+1,c,.25+.55*pulse);glow(ctx,x,y,rx*.65,ry*.65,c,.06+.15*pulse);ctx.restore();
    }
    ctx.save();ctx.globalCompositeOperation='screen';
    // Rotating specular arcs on both vinyls, preserving their bodies.
    discPaths.forEach(([x,y,rx,ry],i)=>{
      const a=TAU*u*(i?8:-8);ctx.save();ctx.translate(x,y);ctx.scale(1,ry/rx);
      ctx.rotate(a);const g=ctx.createLinearGradient(-rx,0,rx,0);g.addColorStop(0,'transparent');g.addColorStop(.48,'transparent');g.addColorStop(.55,'#bbeeff');g.addColorStop(.65,'transparent');g.addColorStop(1,'transparent');
      ctx.globalAlpha=.27;ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,rx-8,0,TAU);ctx.fill();ctx.restore();
      ring(ctx,x,y,rx+7,ry+5,i?'#ff53ea':'#d26bff',.2+.35*(1+Math.sin(beat+i))/2);
    });
    // Disco-ball facets shimmer in vertical bands. A gentle bright point travels.
    ctx.save();ctx.beginPath();ctx.ellipse(434,201,74,66,0,0,TAU);ctx.clip();
    for(let j=0;j<7;j++)glow(ctx,377+(j*29+u*170)%135,174+(j*23)%65,9,26,['#efffff','#aef3ff','#ffbbff'][j%3],.35);
    ctx.restore();
    // Title illumination uses the real lettering; highlights add, rather than repaint.
    ctx.save();ctx.clip(title);ctx.globalAlpha=config.titleBrightness*(.08+.14*(.5+.5*Math.sin(TAU*u*4)));
    ctx.drawImage(source,0,0,W,H);ctx.restore();
    for(const [x,y,c] of [[433,33,'#ffdf40'],[205,109,'#ffda55'],[660,109,'#ffda55']])glow(ctx,x,y,28,23,c,.14+.25*Math.max(0,Math.cos(beat/4+x)));
    // A glint runs around the star's existing neon outline.
    const star=[[435,789],[458,823],[520,825],[484,857],[491,889],[438,871],[382,889],[386,855],[350,827],[411,820],[435,789]];
    line(ctx,star,'#ff60eb',3,.16+.35*(.5+.5*Math.sin(beat/2)));
    const si=u*star.length*4%10,sk=Math.floor(si),sf=si-sk;
    glow(ctx,star[sk][0]*(1-sf)+star[sk+1][0]*sf,star[sk][1]*(1-sf)+star[sk+1][1]*sf,13,10,'#fff7b2',.8);
    // Notes and arrows receive alternating accents, independently of dancers.
    for(const [i,x,y,rx,ry,c] of [[0,435,622,52,34,'#ffe76d'],[1,85,834,35,43,'#ff47ed'],[2,780,865,33,43,'#ff73f4'],[3,430,1070,64,35,'#31e8ff'],[4,178,582,56,29,'#28eaff'],[5,689,581,58,29,'#ff77ef']]){
      glow(ctx,x,y,rx,ry,c,.08+.22*Math.max(0,Math.sin(beat/2-i))**4);
    }
    // Separate phased ripples along both arch rails and the five lower rims.
    for(let i=0;i<26;i++){
      const a=Math.PI+(i/25)*Math.PI;
      glow(ctx,432+421*Math.cos(a),455+440*Math.sin(a),14,12,i%2?'#60e8ff':'#ff65dd',.14+.33*(.5+.5*Math.sin(TAU*u*4-i*.7)));
    }
    for(let side=0;side<2;side++)for(let i=0;i<12;i++){
      const y=500+(i*65+u*780)%780,x=14+21*((y-800)/500)**2;
      glow(ctx,side?W-x:x,y,10,32,i%2?'#58e5ff':'#ff4ee0',.18+.28*Math.sin(beat/4+i)**2);
    }
    for(let i=0;i<5;i++){
      const x=119+i*158,c=['#ff4acb','#30d9ff','#ffe458','#61fb32','#b95cff'][i];
      ring(ctx,x,1304,68,39,c,.15+.45*Math.max(0,Math.sin(beat/2-i*.8)));
      glow(ctx,x,1343,51,8,c,.18+.18*pulse);
    }
    for(let i=0;i<14;i++)glow(ctx,59+i*57.3,1361+19*Math.sin(i/13*Math.PI),10,9,i%3===0?'#65efff':'#ffd35e',.12+.45*Math.max(0,Math.sin(beat/2-i*.6)));
    ctx.restore();
    // Musical indicators are re-drawn within their original panel surfaces.
    function bars(points,n,height,phase){
      ctx.save();ctx.clip(new Path2D(points));
      const bounds=phase===10?[370,404,124,30]:phase===20?[230,1411,407,78]:phase===30?[112,930,128,89]:phase===40?[626,931,128,83]:[117,290,630,98];
      const [x,y,w,h]=bounds;
      if(!ledCache.has(phase)){
        const leds=bitmap(w,h),lc=leds.getContext('2d');lc.drawImage(source,x,y,w,h,0,0,w,h);
        const pixels=lc.getImageData(0,0,w,h),d=pixels.data;
        for(let z=0;z<d.length;z+=4){const hi=Math.max(d[z],d[z+1],d[z+2]),lo=Math.min(d[z],d[z+1],d[z+2]);d[z+3]=hi>205&&hi-lo>100?Math.min(255,(hi-205)*7):0;}
        lc.putImageData(pixels,0,0);
        const dark=bitmap(w,h),dc=dark.getContext('2d');dc.drawImage(leds,0,0);dc.globalCompositeOperation='source-in';dc.fillStyle='#120c25';dc.fillRect(0,0,w,h);
        ledCache.set(phase,{leds,dark});
      }
      const {leds,dark}=ledCache.get(phase);
      for(let k=0;k<n;k++){
        const power=.15+.75*(.5+.5*Math.sin(beat/2+k*1.9+phase))*(.65+.35*Math.sin(beat/4+k*.55)**2);
        const xx=k*w/n;
        ctx.globalCompositeOperation='source-over';ctx.globalAlpha=.5*(1-power);
        ctx.drawImage(dark,xx,0,w/n,h,x+xx,y,w/n,h);
        ctx.globalAlpha=.08+.55*power;ctx.globalCompositeOperation='screen';
        ctx.drawImage(leds,xx,0,w/n,h,x+xx,y,w/n,h);
      }ctx.restore();
    }
    bars('M118 290 L747 290 L747 388 L118 388 Z',32,96,0);
    // Restore DJ above the wall display; the wall rectangle is behind him.
    for(const c of sprites.filter(c=>['yellow','pink','dj'].includes(c.id))){
      const p=config.characters[c.id],a=TAU*p.cycles*u+p.phase;
      ctx.save();ctx.translate(c.pivot[0]+Math.sin(a)*p.sway,c.pivot[1]-p.bounce*(.5+.5*Math.sin(a*2)));ctx.rotate(Math.sin(a)*p.rotation);ctx.scale(1+p.squash*Math.cos(a*2),1-p.squash*Math.cos(a*2));ctx.drawImage(c.bitmap,c.box[0]-c.pivot[0],c.box[1]-c.pivot[1]);ctx.restore();
    }
    ctx.save();ctx.clip(desk);ctx.drawImage(source,0,0,W,H);ctx.restore();
    bars('M373 406 L494 405 L494 434 L373 434 Z',14,29,10);
    bars('M231 1416 L639 1417 L639 1488 L231 1488 Z',29,75,20);
    bars('M115 934 L240 1009 L240 1020 L115 980 Z',11,78,30);
    bars('M625 991 L754 930 L754 981 L625 1038 Z',11,75,40);
  };
}
