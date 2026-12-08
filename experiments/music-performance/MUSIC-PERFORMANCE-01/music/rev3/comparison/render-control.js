const SAMPLE_RATE=44100, BPM=96, LENGTH_SECONDS=32.8, MASTER=.82, ACCOMP=.82;
const status=document.querySelector("#status"), downloads=document.querySelector("#downloads");
const json=async url=>{const response=await fetch(url);if(!response.ok)throw new Error(`${url}: ${response.status}`);return response.json();};
const nearest=(zones,midi)=>[...zones].sort((a,b)=>Math.abs(a.rootMidi-midi)-Math.abs(b.rootMidi-midi)||a.rootMidi-b.rootMidi)[0];
const assetUrl=zone=>`../assets/current-v002/${zone.assetPath.replace(/^assets\//,"")}`;

async function loadInputs(context){
  const [motifs,accompaniment,instruments]=await Promise.all([json("../data/control-motifs.json"),json("../data/control-accompaniment.json"),json("../data/instrument-map.json")]);
  const buffers=new Map();
  const decode=async zone=>{const url=assetUrl(zone);if(buffers.has(url))return buffers.get(url);const response=await fetch(url);const buffer=await context.decodeAudioData(await response.arrayBuffer());buffers.set(url,buffer);return buffer;};
  await Promise.all(Object.values(instruments.roles).flatMap(zones=>zones.map(decode)));
  return {motifs,accompaniment,instruments,buffers};
}

function scheduleEnd(source,gain,when,release){
  gain.gain.setValueAtTime(Math.max(gain.gain.value,.0001),when);
  gain.gain.exponentialRampToValueAtTime(.0001,when+release);
  source.stop(when+release+.02);
}

async function render(stem){
  const context=new OfflineAudioContext(2,Math.ceil(LENGTH_SECONDS*SAMPLE_RATE),SAMPLE_RATE);
  const input=await loadInputs(context);
  const master=new GainNode(context,{gain:MASTER}),accompanimentBus=new GainNode(context,{gain:ACCOMP}),soloBus=new GainNode(context,{gain:1});
  accompanimentBus.connect(master);soloBus.connect(master);master.connect(context.destination);
  const roleByTrack={pianoBass:"piano",pianoInner:"piano",celloSpiccato:"celloSpiccato",celloSustain:"celloSustain",timpani:"timpani"};
  if(stem!=="solo")for(const [track,events] of Object.entries(input.accompaniment.tracks)){
    const cfg=input.accompaniment.playback[track],zones=input.instruments.roles[roleByTrack[track]];
    for(const event of events){const zone=nearest(zones,event.midi),source=new AudioBufferSourceNode(context,{buffer:input.buffers.get(assetUrl(zone)),playbackRate:2**((event.midi-zone.rootMidi)/12)}),gain=new GainNode(context,{gain:event.velocity*cfg.gain}),panner=new StereoPannerNode(context,{pan:cfg.pan});source.connect(gain).connect(panner).connect(accompanimentBus);const attack=event.attackBeat*60/BPM,release=attack+event.durationBeats*60/BPM;source.start(attack);scheduleEnd(source,gain,release,cfg.releaseSeconds);}
  }
  if(stem!=="accompaniment")for(const action of input.motifs.actions)for(const note of action.notes){
    const role=note.articulation==="hold"?"soloHold":"soloShort",zone=nearest(input.instruments.roles[role],note.midi),source=new AudioBufferSourceNode(context,{buffer:input.buffers.get(assetUrl(zone)),playbackRate:2**((note.midi-zone.rootMidi)/12)}),gain=new GainNode(context,{gain:note.velocity});source.connect(gain).connect(soloBus);const attack=(action.expectedBeat+note.offsetBeats)*60/BPM,release=attack+note.durationBeats*60/BPM;source.start(attack);scheduleEnd(source,gain,release,role==="soloHold"?.42:.16);
  }
  return context.startRendering();
}

function wav(buffer){
  const bytes=44+buffer.length*buffer.numberOfChannels*4,array=new ArrayBuffer(bytes),view=new DataView(array);let offset=0;
  const text=value=>{for(const char of value)view.setUint8(offset++,char.charCodeAt(0));};
  const u16=value=>{view.setUint16(offset,value,true);offset+=2;},u32=value=>{view.setUint32(offset,value,true);offset+=4;};
  text("RIFF");u32(bytes-8);text("WAVE");text("fmt ");u32(16);u16(3);u16(2);u32(buffer.sampleRate);u32(buffer.sampleRate*8);u16(8);u16(32);text("data");u32(bytes-44);
  const channels=[buffer.getChannelData(0),buffer.getChannelData(1)];for(let i=0;i<buffer.length;i+=1)for(let channel=0;channel<2;channel+=1){view.setFloat32(offset,channels[channel][i],true);offset+=4;}
  return new Blob([array],{type:"audio/wav"});
}

async function renderAll(){
  downloads.replaceChildren();const result={};
  for(const stem of ["full","accompaniment","solo"]){status.textContent=`rendering ${stem}`;const buffer=await render(stem),blob=wav(buffer),url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=`control-${stem}.wav`;link.dataset.stem=stem;link.textContent=`download ${stem}`;downloads.append(link,document.createElement("br"));result[stem]={frames:buffer.length,sampleRate:buffer.sampleRate,bytes:blob.size};}
  status.textContent="ready";window.__controlRender=result;return result;
}
document.querySelector("#render").addEventListener("click",()=>renderAll().catch(error=>{status.textContent=`error: ${error.stack||error}`;}));
window.renderControl=renderAll;
