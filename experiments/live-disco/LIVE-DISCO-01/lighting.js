// v006 lighting only. All masks are derived in memory from the unchanged art.
// No sprite geometry, pivot, character parameter, or motion is defined here.
const TAU=Math.PI*2;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a));return v*v*(3-2*v);};
const gate=(position,phase,period=8,hold=2)=>{
  const a=((position+phase)%period+period)%period;
  return smooth(0,.18,a)*(1-smooth(hold-.25,hold,a));
};
export const panels=[
  {id:'wall',quad:[[118,290],[747,290],[747,388],[118,388]],cols:33,rows:9,phase:0},
  {id:'dj',quad:[[374,406],[494,405],[494,435],[374,435]],cols:12,rows:4,phase:1.4},
  {id:'bottom',quad:[[231,1415],[638,1415],[639,1489],[231,1489]],cols:11,rows:7,phase:2.7},
  {id:'left',quad:[[115,914],[250,999],[245,1041],[106,991]],cols:5,rows:6,phase:4.1},
  {id:'right',quad:[[615,997],[755,914],[765,991],[616,1044]],cols:5,rows:6,phase:5.6}
];
export function createLighting({createCanvas,Path2D},source,config){
  const W=config.width,H=config.height,L=config.lighting;
  const canvas=()=>createCanvas(W,H);
  function polygon(ctx,pts){ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();}
  function quad(q,u,v){return [q[0][0]*(1-u)*(1-v)+q[1][0]*u*(1-v)+q[2][0]*u*v+q[3][0]*(1-u)*v,q[0][1]*(1-u)*(1-v)+q[1][1]*u*(1-v)+q[2][1]*u*v+q[3][1]*(1-u)*v];}
  function bloom(ctx,x,y,rx,ry,color,power){
    if(power<=0)return;
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);ctx.globalAlpha=clamp(power);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(.15,color);g.addColorStop(1,'transparent');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  const floorMask=canvas(),fm=floorMask.getContext('2d');
  fm.fillStyle='#fff';fm.fill(new Path2D('M117 486 Q432 460 749 486 L825 1236 Q432 1283 35 1236 Z'));
  fm.globalCompositeOperation='destination-out';fm.filter='blur(6px)';
  const protectedShapes=[
    'M88 540 Q200 491 301 536 L303 591 Q222 640 87 678 Z',
    'M568 539 Q676 495 777 545 L779 681 Q665 646 568 593 Z',
    'M385 550 L512 541 L513 658 L373 686 L361 635 Z',
    'M88 880 L286 992 L282 1075 L84 1014 Z',
    'M591 991 L776 881 L783 1017 L593 1076 Z',
    'M337 1007 L532 1007 L536 1147 L336 1147 Z',
    'M15 1084 L185 1084 L185 1253 L15 1253 Z',
    'M676 1080 L841 1080 L841 1253 L676 1253 Z'
  ];
  for(const path of protectedShapes)fm.fill(new Path2D(path));
  for(const [x,y,rx,ry] of [[221,744,90,69],[648,744,90,69],[434,856,112,84],[85,835,53,58],[777,860,52,59]]){fm.beginPath();fm.ellipse(x,y,rx,ry,0,0,TAU);fm.fill();}
  fm.filter='none';
  const mask=fm.getImageData(0,0,W,H).data;
  const sample=canvas(),sx=sample.getContext('2d');sx.drawImage(source,0,0,W,H);
  const original=sx.getImageData(0,0,W,H);
  const darkFloor=canvas(),df=darkFloor.getContext('2d'),d=df.createImageData(W,H);
  const emission=canvas(),ec=emission.getContext('2d'),e=ec.createImageData(W,H);
  for(let i=0;i<original.data.length;i+=4){
    const r=original.data[i],g=original.data[i+1],b=original.data[i+2],v=Math.max(r,g,b);
    const chroma=Math.max(Math.min(g,b)-r*.65,Math.min(r,b)-g*.65);
    const amount=smooth(75,160,chroma)*smooth(145,215,v)*mask[i+3]/255;
    const lum=.2126*r+.7152*g+.0722*b;
    d.data[i]=45+lum*.65;d.data[i+1]=42+lum*.50;d.data[i+2]=80+lum*.65;d.data[i+3]=255*amount;
    e.data[i]=r;e.data[i+1]=g;e.data[i+2]=b;e.data[i+3]=255*amount;
  }
  const seedMask=new Uint8Array(W*H);for(let k=0;k<W*H;k++)seedMask[k]=e.data[k*4+3];
  ec.putImageData(e,0,0);
  const wide=canvas(),wx=wide.getContext('2d');wx.filter='blur(8px)';wx.drawImage(emission,0,0);
  const widened=wx.getImageData(0,0,W,H).data;
  for(let i=3;i<e.data.length;i+=4){const alpha=Math.min(255,Math.max(e.data[i],widened[i]*2.5))*mask[i]/255;e.data[i]=alpha;d.data[i]=alpha;}
  df.putImageData(d,0,0);ec.putImageData(e,0,0);
  // Group actual baked reflections, rather than cutting them with an invented grid.
  // Each crop retains the source's tile shape/perspective and soft light boundary.
  const tiles=[],seen=new Uint8Array(W*H);
  for(let seed=0;seed<W*H;seed++){
    if(seen[seed]||seedMask[seed]<150)continue;
    const queue=[seed];seen[seed]=1;let at=0,minX=W,maxX=0,minY=H,maxY=0,count=0;
    while(at<queue.length){const k=queue[at++],x=k%W,y=Math.floor(k/W);count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      for(const n of [k-1,k+1,k-W,k+W])if(n>=0&&n<W*H&&!seen[n]&&seedMask[n]>=150){seen[n]=1;queue.push(n);}
    }
    if(count<70||maxX-minX<5||maxY-minY<5)continue;
    const x=Math.max(0,minX-18),y=Math.max(0,minY-18),w=Math.min(W-x,maxX-minX+37),h=Math.min(H-y,maxY-minY+37);
    tiles.push({x,y,w,h,cx:x+w/2,cy:y+h/2,phase:(tiles.length*2.37)%8});
  }
  const eqData=new Map();
  // Extract the actual illuminated LED cells. Their native shapes, colours and
  // perspective remain source pixels; only emission is switched, not the panel.
  for(const panel of panels){
    const p=panel.quad,minX=Math.floor(Math.min(...p.map(a=>a[0]))),maxX=Math.ceil(Math.max(...p.map(a=>a[0])));
    const minY=Math.floor(Math.min(...p.map(a=>a[1]))),maxY=Math.ceil(Math.max(...p.map(a=>a[1])));
    const area=canvas(),ax=area.getContext('2d');polygon(ax,p);ax.fillStyle='#fff';ax.fill();
    const inside=ax.getImageData(0,0,W,H).data,selected=new Uint8Array(W*H),visited=new Uint8Array(W*H);
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
      const k=y*W+x,i=k*4,r=original.data[i],g=original.data[i+1],b=original.data[i+2];
      const dj=panel.id==='dj';if(inside[i+3]>200&&((g>(dj?160:205)&&b>(dj?195:225)&&g-r>50)||(r>(dj?190:235)&&b>(dj?170:205)&&r-g>70)))selected[k]=1;
    }
    const off=canvas(),ox=off.getContext('2d'),columns=Array.from({length:panel.cols},()=>[]);
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
      const seed=y*W+x;if(!selected[seed]||visited[seed])continue;
      const queue=[seed];visited[seed]=1;let at=0,x0=W,x1=0,y0=H,y1=0;
      while(at<queue.length){const k=queue[at++],xx=k%W,yy=Math.floor(k/W);x0=Math.min(x0,xx);x1=Math.max(x1,xx);y0=Math.min(y0,yy);y1=Math.max(y1,yy);
        for(const n of [k-1,k+1,k-W,k+W])if(n>=0&&n<W*H&&selected[n]&&!visited[n]){visited[n]=1;queue.push(n);}
      }
      if(queue.length<3||x1-x0>(maxX-minX)/panel.cols*1.7||y1-y0>(maxY-minY)*.4)continue;
      const cx=(x0+x1)/2,cy=(y0+y1)/2;
      let u=.5,v=.5;
      for(let n=0;n<7;n++){
        const q=quad(p,u,v),du=[(p[1][0]-p[0][0])*(1-v)+(p[2][0]-p[3][0])*v,(p[1][1]-p[0][1])*(1-v)+(p[2][1]-p[3][1])*v],dv=[(p[3][0]-p[0][0])*(1-u)+(p[2][0]-p[1][0])*u,(p[3][1]-p[0][1])*(1-u)+(p[2][1]-p[1][1])*u];
        const det=du[0]*dv[1]-du[1]*dv[0],ex=cx-q[0],ey=cy-q[1];u+=(ex*dv[1]-ey*dv[0])/det;v+=(du[0]*ey-du[1]*ex)/det;
      }
      columns[Math.min(panel.cols-1,Math.max(0,Math.floor(u*panel.cols)))].push({points:queue,v});
    }
    for(let col=0;col<columns.length;col++){
      const pieces=columns[col].sort((a,b)=>b.v-a.v),groups=[];
      for(const piece of pieces){const last=groups.at(-1);if(last&&Math.abs(last.v-piece.v)<.52/panel.rows)last.points.push(...piece.points);else groups.push({v:piece.v,points:[...piece.points]});}
      columns[col]=groups.map(group=>{
        let u0=1,u1=0,v0=1,v1=0,x0=W,x1=0,y0=H,y1=0;
        for(const k of group.points){const xx=k%W,yy=Math.floor(k/W);x0=Math.min(x0,xx);x1=Math.max(x1,xx);y0=Math.min(y0,yy);y1=Math.max(y1,yy);
          let u=.5,v=.5;for(let n=0;n<6;n++){const q=quad(p,u,v),du=[(p[1][0]-p[0][0])*(1-v)+(p[2][0]-p[3][0])*v,(p[1][1]-p[0][1])*(1-v)+(p[2][1]-p[3][1])*v],dv=[(p[3][0]-p[0][0])*(1-u)+(p[2][0]-p[1][0])*u,(p[3][1]-p[0][1])*(1-u)+(p[2][1]-p[1][1])*u],det=du[0]*dv[1]-du[1]*dv[0],ex=xx-q[0],ey=yy-q[1];u+=(ex*dv[1]-ey*dv[0])/det;v+=(du[0]*ey-du[1]*ex)/det;}
          u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);
        }
        // A complete real LED face includes its white specular centre as well.
        const du=.6/(maxX-minX),dv=.6/(maxY-minY);u0-=du;u1+=du;v0-=dv;v1+=dv;
        const pts=[quad(p,u0,v0),quad(p,u1,v0),quad(p,u1,v1),quad(p,u0,v1)];
        const xx=Math.floor(Math.min(...pts.map(q=>q[0])))-3,yy=Math.floor(Math.min(...pts.map(q=>q[1])))-3,w=Math.ceil(Math.max(...pts.map(q=>q[0])))-xx+4,h=Math.ceil(Math.max(...pts.map(q=>q[1])))-yy+4;
        const soft=createCanvas(w,h),sc=soft.getContext('2d');sc.translate(-xx,-yy);sc.fillStyle='#fff';sc.filter='blur(.6px)';polygon(sc,pts);sc.fill();sc.filter='none';sc.fill();
        let rr=0,gg=0,bb=0,nn=0;
        for(let sy=y0-4;sy<=y1+4;sy++)for(let sx=x0-4;sx<=x1+4;sx++){
          if(sx<0||sx>=W||sy<0||sy>=H)continue;const i=(sy*W+sx)*4,r=original.data[i],g=original.data[i+1],b=original.data[i+2];
          if(Math.max(r,g,b)<115){rr+=r;gg+=g;bb+=b;nn++;}
        }
        const unlit=createCanvas(w,h),uc=unlit.getContext('2d');uc.drawImage(soft,0,0);uc.globalCompositeOperation='source-in';uc.fillStyle=nn?`rgb(${rr/nn},${gg/nn},${bb/nn})`:'#3a1d52';uc.fillRect(0,0,w,h);ox.drawImage(unlit,xx,yy);
        const lit=createCanvas(w,h),lc=lit.getContext('2d');lc.drawImage(soft,0,0);lc.globalCompositeOperation='source-in';lc.drawImage(source,-xx,-yy,W,H);
        return {bitmap:lit,x:xx,y:yy,v:group.v};
      });
    }
    eqData.set(panel.id,{off,columns});
  }
  if(typeof process!=='undefined'&&process.env.DISCO_LIGHT_DIAGNOSTICS)console.log('Native EQ cells',Object.fromEntries([...eqData].map(([id,p])=>[id,p.columns.map(c=>c.length)])));
  const fixtures=[];
  function addLamp(x,y,color,phase,rx=5,ry=5,spread=36){fixtures.push({x,y,color,phase,rx,ry,spread});}
  for(const [i,x,y] of [[0,296,433],[1,337,452],[2,383,460],[3,434,463],[4,485,460],[5,537,451],[6,574,432]])addLamp(x,y,'#ffd55b',i*.37,5,4,43);
  for(const [cx,phase,color] of [[182,1.2,'#a978ff'],[687,3.4,'#ff60dc']]){
    for(let i=0;i<5;i++){const a=Math.PI*(.12+i*.19);addLamp(cx+70*Math.cos(a),499+28*Math.sin(a),i%2?'#58dcff':color,phase+i*.65,4,5,38);}
  }
  for(const [cx,phase] of [[221,2.8],[649,4.3]])for(let i=0;i<5;i++){const a=Math.PI*(.12+i*.19);addLamp(cx+70*Math.cos(a),738+42*Math.sin(a),i%2?'#ff5edf':'#c58bff',phase+i*.54,4,5,34);}
  for(let i=0;i<14;i++)addLamp(59+i*57.3,1361+19*Math.sin(i/13*Math.PI),i%3===0?'#42e4ff':'#ffce58',i*.52,4.5,5,42);
  for(const [i,x,y] of [[0,354,821],[1,522,822],[2,485,887],[3,383,888]])addLamp(x,y,'#ffe889',i*.7+1.4,4,3,29);
  function floor(ctx,t){
    ctx.save();ctx.globalAlpha=L.floorContrast;ctx.drawImage(darkFloor,0,0);ctx.restore();
    const beat=t*config.bpm/60;
    for(const tile of tiles){
      const on=gate(beat,tile.phase,8,2.25);
      ctx.save();ctx.globalAlpha=.025+.975*on;ctx.drawImage(emission,tile.x,tile.y,tile.w,tile.h,tile.x,tile.y,tile.w,tile.h);ctx.restore();
      if(on>.05){ctx.save();ctx.globalCompositeOperation='screen';ctx.clip(new Path2D('M117 486 Q432 460 749 486 L825 1236 Q432 1283 35 1236 Z'));
        bloom(ctx,tile.cx,tile.cy,tile.w*.7,tile.h*.7,Math.floor(tile.phase)%2?'#ff26d4':'#08d9ff',on*L.floorSpill*.16);ctx.restore();}
    }
  }
  function spotlights(ctx,t){
    const beat=TAU*t*config.bpm/60,u=t/config.duration;
    ctx.save();ctx.globalCompositeOperation='screen';
    for(const [i,x,y,color] of [[0,136,224,'#ff26da'],[1,224,197,'#16dfff'],[2,641,199,'#ffe183'],[3,720,221,'#df55ff']]){
      const power=.15+.55*Math.sin(beat/4+i*.8)**2,target=432+Math.sin(TAU*u*(i%2+1)+i*1.7)*270;
      const g=ctx.createLinearGradient(x,y,target,820);g.addColorStop(0,color);g.addColorStop(1,'transparent');
      ctx.globalAlpha=L.spotlights*power*.25;ctx.fillStyle=g;
      ctx.beginPath();ctx.moveTo(x-7,y);ctx.lineTo(target-83,850);ctx.quadraticCurveTo(target,900,target+83,850);ctx.lineTo(x+7,y);ctx.closePath();ctx.fill();
      bloom(ctx,target,810,100,35,color,.16*power);
    }ctx.restore();
  }
  function equalizers(ctx,t,group){
    const beat=t*config.bpm/60;
    for(const p of panels.filter(p=>group==='wall'?p.id==='wall':p.id!=='wall')){
      const data=eqData.get(p.id);ctx.save();polygon(ctx,p.quad);ctx.clip();ctx.drawImage(data.off,0,0);
      data.columns.forEach((column,col)=>{
        const energy=clamp(.48+.31*Math.sin(TAU*t*.5+col*1.73+p.phase)+.2*Math.sin(TAU*t+col*.87+p.phase)+.12*Math.max(0,Math.cos(TAU*beat-col*.36)));
        const level=Math.min(column.length,Math.floor(energy*(column.length+1)));
        column.forEach((cell,row)=>{if(row>=level)return;ctx.globalAlpha=L.eqIntensity;ctx.drawImage(cell.bitmap,cell.x,cell.y);});
      });ctx.restore();
    }
  }
  function fixturesPass(ctx,t){
    const beat=t*config.bpm/60;
    for(const lamp of fixtures){
      const power=.025+.975*gate(beat,lamp.phase,4,1.55);
      ctx.save();ctx.globalAlpha=.65*(1-power);ctx.fillStyle=lamp.color;ctx.beginPath();ctx.ellipse(lamp.x,lamp.y,lamp.rx*.9,lamp.ry*.9,0,0,TAU);ctx.fill();ctx.restore();
      ctx.save();ctx.globalCompositeOperation='screen';
      bloom(ctx,lamp.x,lamp.y+4,lamp.spread,lamp.spread*.65,lamp.color,power*L.lampSpill*.56);
      bloom(ctx,lamp.x,lamp.y,lamp.rx*2,lamp.ry*2,lamp.color,power*.9);
      ctx.globalAlpha=power*.85;ctx.fillStyle=power>.8?'#fff8d7':lamp.color;
      ctx.beginPath();ctx.ellipse(lamp.x,lamp.y,lamp.rx*.7,lamp.ry*.7,0,0,TAU);ctx.fill();ctx.restore();
    }
    // Pedestal material and star remain stationary while their own light breathes.
    for(const [i,cx,cy,rx,ry,color] of [[0,182,494,70,14,'#ab6dff'],[1,687,494,70,14,'#ff45d8'],[2,434,436,146,27,'#ffc24f']]){
      const power=.12+.88*gate(beat,i*1.2,4,2);
      ctx.save();ctx.beginPath();ctx.ellipse(cx,cy,rx+2,ry+2,0,0,TAU);ctx.ellipse(cx,cy,rx-5,ry-4,0,0,TAU);ctx.clip('evenodd');
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha=.22*(1-power);ctx.fillStyle='#ab73cf';ctx.fillRect(cx-rx-4,cy-ry-4,rx*2+8,ry*2+8);ctx.restore();
      ctx.save();ctx.globalCompositeOperation='screen';bloom(ctx,cx,cy+ry,rx*.9,26,color,power*.42);ctx.restore();
    }
    const star=[[435,789],[458,823],[520,825],[484,857],[491,889],[438,871],[382,889],[386,855],[350,827],[411,820]];
    const accent=.1+.9*gate(beat,1.15,4,1.6);
    ctx.save();polygon(ctx,star);ctx.clip();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=.18*(1-accent);ctx.fillStyle='#b57938';ctx.fillRect(340,780,190,125);ctx.restore();
    ctx.save();ctx.globalCompositeOperation='screen';bloom(ctx,435,848,104,68,'#ff52dc',accent*.48);bloom(ctx,435,845,49,39,'#ffe168',accent*.38);ctx.restore();
  }
  return {floor,spotlights,equalizers,fixtures:fixturesPass};
}
