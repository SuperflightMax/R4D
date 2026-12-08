// Editable object groups for rev2. Original character motion lives in scene.js.
const TAU=Math.PI*2, clamp=x=>Math.max(0,Math.min(1,x));
export const speakerShapes=[
 {path:'M29 279 L88 264 Q101 261 104 277 L116 474 L40 495 Q30 494 29 481 Z',box:[23,258,99,244],pivot:[71,492],side:1},
 {path:'M763 279 L818 264 Q834 261 838 277 L844 480 Q842 493 831 495 L754 474 Z',box:[749,258,101,244],pivot:[798,492],side:-1}
];
export function createStage({createCanvas,Path2D},source,plate,config){
 const W=config.width,H=config.height,S=config.speakers;
 function poly(ctx,pts){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();}
 function bloom(ctx,x,y,rx,ry,color,a){ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);ctx.globalAlpha=clamp(a);const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(.2,color);g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();}
 function line(ctx,path,color,width,a=1,dash){ctx.save();ctx.globalAlpha=clamp(a);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.shadowColor=color;ctx.shadowBlur=8;if(dash){ctx.setLineDash(dash[0]);ctx.lineDashOffset=dash[1];}ctx.stroke(path);ctx.restore();}
 function ellipse(ctx,x,y,rx,ry,color,a,w=2.4){const p=new Path2D();p.ellipse(x,y,rx,ry,0,0,TAU);line(ctx,p,color,w,a);}
 function rhythm(t){const beat=t/config.duration*32,phase=beat%1;const kick=Math.max(0,1-phase/S.decayFraction)**2;return{beat,kick,bar:Math.floor(beat/4),accent:Math.floor(beat)%8===0?kick:0,u:t/config.duration};}
 function gate(beat,phase,period=4){const x=((beat+phase)%period+period)%period;return x<1.7?Math.sin(Math.PI*x/1.7)**.6:0;}
 const cabs=speakerShapes.map(s=>{const p=new Path2D(s.path),[x,y,w,h]=s.box,c=createCanvas(w,h),cx=c.getContext('2d');cx.translate(-x,-y);cx.clip(p);cx.drawImage(source,0,0,W,H);return{...s,bitmap:c,pathObject:p};});
 function clearSpeakers(ctx){for(const c of cabs){const mask=createCanvas(W,H),m=mask.getContext('2d');m.fillStyle='#fff';m.strokeStyle='#fff';m.lineWidth=8;m.filter='blur(3px)';m.stroke(c.pathObject);m.fill(c.pathObject);m.filter='none';m.fill(c.pathObject);m.globalCompositeOperation='source-in';m.drawImage(plate,0,0,W,H);ctx.drawImage(mask,0,0);}}
 function speakers(ctx,t){const {kick}=rhythm(t),s=1+(S.peakScale-1)*kick;
  for(const c of cabs){ctx.save();ctx.translate(c.pivot[0]+c.side*S.inwardTravel*(s-1),c.pivot[1]-S.jump*kick);ctx.scale(s,s);ctx.translate(-c.pivot[0],-c.pivot[1]);ctx.drawImage(c.bitmap,c.box[0],c.box[1]);
   // The cone displacement and rim light are children of the moving cabinet.
   for(const [y,rx,ry] of [[417,34,43],[320,18,26]]){const x=c.pivot[0],z=1+.17*kick;ctx.save();ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.clip();ctx.drawImage(source,x-rx,y-ry,rx*2,ry*2,x-rx*z,y-ry*z,rx*2*z,ry*2*z);ctx.restore();ctx.save();ctx.globalCompositeOperation='screen';ellipse(ctx,x,y,rx+1,ry+1,c.side===1?'#fb47ed':'#39dfff',.15+.85*kick,2.8);bloom(ctx,x,y,rx*1.5,ry*1.3,c.side===1?'#ff37d9':'#38dfff',.3*kick);ctx.restore();}
   ctx.restore();
  }
 }
 const records=[[221,725,68,36],[649,725,69,36]].map(([x,y,rx,ry])=>{const c=createCanvas(256,256),a=c.getContext('2d');a.beginPath();a.arc(128,128,128,0,TAU);a.clip();a.drawImage(source,x-rx,y-ry,2*rx,2*ry,0,0,256,256);return{x,y,rx,ry,bitmap:c};});
 function vinyl(ctx,t){const {u,kick}=rhythm(t);for(const [i,r] of records.entries()){ctx.save();ctx.translate(r.x,r.y);ctx.scale(1,r.ry/r.rx);ctx.rotate(TAU*u*(i?12:-12));ctx.drawImage(r.bitmap,-r.rx,-r.rx,r.rx*2,r.rx*2);ctx.restore();ctx.save();ctx.globalCompositeOperation='screen';ellipse(ctx,r.x,r.y,r.rx+6,r.ry+5,i?'#ff68e8':'#af7bff',.3+.65*kick);ctx.restore();}}
 const lamps=[];
 function row(cx,cy,rx,ry,n,phase,color){for(let i=0;i<n;i++){const a=Math.PI*(.08+i*.84/(n-1));lamps.push({x:cx+rx*Math.cos(a),y:cy+ry*Math.sin(a),color:i%3===0?'#59eaff':color,phase:phase+i*.35,rx:4,ry:4});}}
 row(434,434,143,29,9,0,'#ffe05c');row(182,496,70,24,7,1,'#bb78ff');row(687,496,70,24,7,2,'#ff65e8');
 row(221,739,76,42,7,3,'#ffa9f2');row(649,739,76,42,7,4,'#ff91e4');row(434,1080,78,36,7,1.5,'#62f6ff');
 for(let i=0;i<14;i++){lamps.push({x:59+i*57.3,y:1361+19*Math.sin(i/13*Math.PI),color:i%3?'#ffd565':'#70ebff',phase:i*.4,rx:4,ry:5});lamps.push({x:55+i*58,y:1495+27*Math.sin(i/13*Math.PI),color:'#ffda69',phase:i*.4+2,rx:4,ry:4});}
 [[354,821],[522,822],[485,887],[383,888],[435,789],[268,541],[119,623],[602,541],[746,623]].forEach(([x,y],i)=>lamps.push({x,y,color:i%2?'#ffe77f':'#ff8deb',phase:i*.6,rx:5,ry:4}));
 const star=new Path2D('M435 789 L458 823 L520 825 L484 857 L491 889 L438 871 L382 889 L386 855 L350 827 L411 820 Z');
 const innerStar=new Path2D('M435 798 L453 827 L491 831 L462 851 L477 875 L436 861 L400 876 L406 849 L380 832 L421 827 Z');
 const goldNote=new Path2D('M414 575 L502 553 L498 617 Q503 636 488 643 Q469 652 451 645 L452 606 L426 614 L425 642 Q423 659 408 665 Q381 678 373 657 Q366 637 389 626 L406 623 Z');
 const title=new Path2D('M246 67 Q288 37 438 39 Q546 39 614 91 L612 128 Q444 166 251 137 Z');
 const crown=new Path2D('M395 37 L395 20 L416 30 L434 8 L452 30 L475 19 L467 55 L402 54 Z');
 const bumperPaths=[new Path2D('M113 623 Q123 565 267 541'),new Path2D('M601 542 Q725 566 746 623')];
 const arrows=[new Path2D('M164 561 L181 564 L176 577 M187 550 L204 553 L198 565 M125 589 L131 600 L145 596'),new Path2D('M689 561 L674 564 L680 576 M666 550 L652 553 L657 566 M735 589 L729 600 L716 596')];
 const perimeter=new Path2D('M432 13 C185 4 4 203 13 452 L7 1020 L44 1203 L17 1253 L11 1412 Q4 1493 432 1520 Q861 1493 853 1412 L847 1253 L820 1203 L857 1020 L851 452 C860 203 680 4 432 13');
 function materialLight(ctx,path,color,p,off=.32){ctx.save();ctx.clip(path);ctx.globalAlpha=off*(1-p);ctx.fillStyle='#67477b';ctx.fillRect(0,0,W,H);ctx.globalCompositeOperation='screen';ctx.globalAlpha=.48*p;ctx.fillStyle=color;ctx.fillRect(0,0,W,H);ctx.restore();}
 function accents(ctx,t){const {beat,kick,bar,accent,u}=rhythm(t);
  // Local object emission; deliberately no full-frame exposure/strobe.
  materialLight(ctx,goldNote,'#ffd74d',.08+.92*gate(beat,.2,4),.58);
  materialLight(ctx,innerStar,'#ffe75e',.08+.92*gate(beat,1,4),.33);
  materialLight(ctx,title,'#ffcf83',.25+.75*gate(beat,0,8),.12);
  materialLight(ctx,crown,'#ffe56e',.1+.9*gate(beat,2,4),.18);
  ctx.save();ctx.globalCompositeOperation='screen';
  line(ctx,star,'#ff5ce5',4,.15+.8*gate(beat,2,4),[[20,35],-u*1100]);
  line(ctx,innerStar,'#fff29a',2.8,.1+.8*gate(beat,1,4));
  for(const [i,x,y] of [[0,205,109],[1,660,109],[2,156,1446],[3,706,1443]])bloom(ctx,x,y,i<2?38:43,i<2?36:37,'#ffce65',.05+.6*gate(beat,i*1.3,4));
  // Distinct heads on every plane, with visible gated cones and moving targets.
  for(const [i,x,y,col,depth] of [[0,23,35,'#ff45e3',600],[1,837,34,'#34dfff',600],[2,136,224,'#ff57df',760],[3,224,197,'#40eaff',700],[4,641,199,'#ffe27b',700],[5,720,221,'#ef65ff',760],[6,31,1213,'#ffbe67',-490],[7,833,1212,'#4adfff',-490]]){
   const power=gate(beat,i*.65,8),target=432+Math.sin(TAU*u*2+i*1.2)*290,yy=y+depth;
   const g=ctx.createLinearGradient(x,y,target,yy);g.addColorStop(0,col);g.addColorStop(1,'transparent');ctx.globalAlpha=.03+.25*power;ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x-6,y);ctx.lineTo(target-90,yy);ctx.quadraticCurveTo(target,yy+Math.sign(depth)*40,target+90,yy);ctx.lineTo(x+6,y);ctx.closePath();ctx.fill();bloom(ctx,x,y,31,31,col,.1+.7*power);bloom(ctx,target,yy,93,34,col,power*.22);
  }
  // Disco ball: moving facets plus a slow rotating fan of separate rays.
  ctx.save();ctx.beginPath();ctx.ellipse(434,201,74,66,0,0,TAU);ctx.clip();
  for(let j=0;j<9;j++)bloom(ctx,373+(j*27+u*225)%135,165+(j*21)%72,8,24,['#e4ffff','#79ddff','#ffb8fb'][j%3],.15+.7*gate(beat,j*.4,4));ctx.restore();
  for(let j=0;j<12;j++){const a=TAU*(j/12+u*.5),r=125+35*Math.sin(beat*.4+j);bloom(ctx,434+Math.cos(a)*r,201+Math.sin(a)*r*.5,18,5,j%2?'#d3abff':'#8cddff',.12+.2*kick);}
  bumperPaths.forEach((p,i)=>{line(ctx,p,i?'#ff7ce9':'#5beaff',4,.7,[[22,30],(i?1:-1)*(bar%2?-1:1)*u*1250]);line(ctx,arrows[i],i?'#e5c9ff':'#c7ffff',3,.12+.88*gate(beat,i*1.4,4));});
  // Drum note, rim and face are independently phased.
  const drum=new Path2D('M410 1052 L410 1034 L475 1048 L475 1071 Q472 1085 457 1081 Q445 1075 459 1067 L463 1067 L463 1057 L422 1048 L422 1070 Q418 1082 406 1080 Q391 1074 403 1065 L410 1064 Z');
  materialLight(ctx,drum,'#c4ffff',.12+.88*gate(beat,2.2,4),.5);
  ellipse(ctx,434,1068,80,49,'#28dfff',.2+.8*gate(beat,.3,4),3.5);bloom(ctx,434,1068,70,40,'#28bfff',.05+.22*kick);
  // Five separate coloured bowls; waves are clipped inside each opening.
  for(let i=0;i<5;i++){const x=119+i*158,col=['#ff45c8','#30dfff','#ffdb45','#65fa34','#b46bff'][i],p=Math.max(accent,.06+.94*gate(beat,i*.85,8));ctx.save();ctx.beginPath();ctx.ellipse(x,1303,59,30,0,0,TAU);ctx.clip();bloom(ctx,x,1312,66,33,col,.2+.8*p);for(let j=0;j<3;j++){const r=((u*6+j/3)%1);ellipse(ctx,x,1317-r*21,16+52*r,6+18*r,col,p*(1-r)*.8,2);}ctx.restore();ellipse(ctx,x,1304,68,39,col,.18+.75*p);bloom(ctx,x,1342,53,10,col,p*.45);}
  for(const lamp of lamps){const phase=bar%2? -lamp.phase:lamp.phase,p=Math.max(accent,gate(beat,phase,4));ctx.save();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=.45*(1-p);ctx.fillStyle=lamp.color;ctx.beginPath();ctx.ellipse(lamp.x,lamp.y,lamp.rx,lamp.ry,0,0,TAU);ctx.fill();ctx.restore();bloom(ctx,lamp.x,lamp.y+4,26,19,lamp.color,.52*p*config.lighting.lampSpill);bloom(ctx,lamp.x,lamp.y,lamp.rx*2,lamp.ry*2,p>.85?'#fff8e4':lamp.color,.88*p);}
  // Travelling highlights cover the arch, both rails and lower fascia perimeter.
  line(ctx,perimeter,'#5ee7ff',3,.55,[[30,72],-u*2900]);line(ctx,perimeter,'#ff5de5',3,.5,[[45,105],u*2900+90]);
  for(const [i,x,y,rx,ry,col] of [[0,182,500,75,27,'#b38aff'],[1,687,500,75,27,'#ff67e3'],[2,434,440,151,32,'#ffce65'],[3,221,747,80,43,'#e291ff'],[4,649,747,80,43,'#ff7bdf']]){ellipse(ctx,x,y,rx,ry,col,.2+.55*gate(beat,i,4),2.5);bloom(ctx,x,y+ry,rx*.9,18,col,.28*gate(beat,i,4));}
  // Both free-standing pink floor notes are separate from the gold note/drum.
  bloom(ctx,85,834,37,43,'#ff54e0',.03+.5*gate(beat,1.4,4));bloom(ctx,780,865,34,43,'#ff66ea',.03+.5*gate(beat,3.2,4));
  ctx.restore();
 }
 return{clearSpeakers,speakers,vinyl,accents};
}
