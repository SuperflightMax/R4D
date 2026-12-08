import {createCanvas,loadImage,Path2D} from '@napi-rs/canvas';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createScene} from './scene.js';
const root=dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2),arg=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const config=JSON.parse(await readFile(resolve(root,arg('--config','config.json')),'utf8'));
const assets=resolve(root,config.assetRoot||'assets');
const source=await loadImage(resolve(assets,'source.webp')),plate=await loadImage(resolve(assets,'clean-plate.png')),eqPlate=await loadImage(resolve(assets,'eq-clean-plate.png'));
const render=createScene({createCanvas,Path2D},source,plate,config,eqPlate),canvas=createCanvas(config.width,config.height);
const out=resolve(root,arg('--out',`exports/${config.version}.mp4`));await mkdir(dirname(out),{recursive:true});
if(args.includes('--still')){
  render(canvas,Number(arg('--still',0)));await writeFile(out,canvas.toBuffer('image/png'));console.log(out);process.exit(0);
}
const ffmpeg=arg('--ffmpeg',process.env.FFMPEG_PATH||execFileSync('python',['-c','import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'],{encoding:'utf8'}).trim());
const fps=Number(arg('--fps',config.fps)),seconds=Number(arg('--seconds',config.duration)),count=Math.round(fps*seconds);
const child=spawn(ffmpeg,['-hide_banner','-loglevel','warning','-y','-f','rawvideo','-pixel_format','rgba','-video_size',`${config.width}x${config.height}`,'-framerate',String(fps),'-i','pipe:0','-i',resolve(root,config.audioPath),'-map','0:v:0','-map','1:a:0','-c:a','aac','-b:a','192k','-ar','48000','-t',String(count/fps),'-metadata','comment=Disco Medusae - Kevin MacLeod (incompetech.com), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ ; selected excerpt, loop edit and level adjusted. Internal LIVE-DISCO-01 rev2.','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',out],{stdio:['pipe','inherit','inherit']});
const completion=new Promise((yes,no)=>{child.once('error',no);child.once('exit',code=>code===0?yes():no(Error(`FFmpeg exited ${code}`)));});
child.stdin.on('error',e=>console.error('Encoder input:',e.message));
for(let f=0;f<count;f++){
  render(canvas,f/fps);const data=canvas.getContext('2d').getImageData(0,0,config.width,config.height).data;
  if(!child.stdin.write(Buffer.from(data.buffer,data.byteOffset,data.byteLength)))await once(child.stdin,'drain');
  if(f%fps===0)console.log(`frame ${f}/${count}`);
}
child.stdin.end();await completion;console.log(`EXPORTED ${out} (${count} frames / ${fps} fps)`);
