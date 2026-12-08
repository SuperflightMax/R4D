const $ = (selector) => document.querySelector(selector);
const ui = { path:$("#path-select"), bpm:$("#bpm"), bpmOutput:$("#bpm-output"), start:$("#start"), pause:$("#pause"), resume:$("#resume"), stop:$("#stop"), tap:$("#tap"), status:$("#status") };
const state = { context:null, output:null, soloOutput:null, soloAnalyser:null, silent:null, path:null, startedAt:0, paused:false, sources:new Set(), worklet:null, workletPosition:0, motifIndex:0, data:null, buffers:new Map(), resumeCount:0, lastTapPeak:0 };
window.__rev3TestState = state;

ui.bpm.addEventListener("input", () => {
  ui.bpmOutput.value = ui.bpm.value;
  if (state.worklet) state.worklet.port.postMessage({ type:"bpm", bpm:Number(ui.bpm.value) });
});
ui.start.addEventListener("click", start);
ui.pause.addEventListener("click", pause);
ui.resume.addEventListener("click", resume);
ui.stop.addEventListener("click", stop);
ui.tap.addEventListener("pointerdown", tapMotif);

async function loadJson(url) { const response = await fetch(url); if (!response.ok) throw new Error(`${url}: ${response.status}`); return response.json(); }
async function decode(url) {
  if (state.buffers.has(url)) return state.buffers.get(url);
  const response = await fetch(url); if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const buffer = await state.context.decodeAudioData(await response.arrayBuffer());
  state.buffers.set(url, buffer); return buffer;
}

async function prepare() {
  if (!state.context) state.context = new AudioContext({ latencyHint:"interactive" });
  if (!state.output) {
    state.output = new GainNode(state.context, { gain:1 });
    state.soloOutput = new GainNode(state.context, { gain:1 });
    state.soloAnalyser = new AnalyserNode(state.context, { fftSize:2048 });
    state.silent = new GainNode(state.context, { gain:0 });
    state.output.connect(state.context.destination);
    state.soloOutput.connect(state.output);
    state.soloOutput.connect(state.soloAnalyser).connect(state.silent).connect(state.context.destination);
  }
  if (!state.data) {
    const [solo, accompaniment, instruments] = await Promise.all([
      loadJson("../data/candidate-responsive-solo.json"), loadJson("../data/candidate-a-accompaniment.json"), loadJson("../data/instrument-map.json"),
    ]);
    state.data = { solo, accompaniment, instruments };
  }
  if (state.context.state !== "running") await state.context.resume();
  const requiredRoles = new Set([
    "soloShort", "soloHold",
    ...Object.values(state.data.accompaniment.playback).map(config => config.role),
  ]);
  await Promise.all([...requiredRoles].flatMap(role => state.data.instruments.roles[role].map(zone => decode(assetUrl(zone)))));
}

function nearest(role, midi) { return [...state.data.instruments.roles[role]].sort((a,b) => Math.abs(a.rootMidi-midi)-Math.abs(b.rootMidi-midi)||a.rootMidi-b.rootMidi)[0]; }
function rate(midi, root) { return 2 ** ((midi-root)/12); }
function assetUrl(zone) { return `../assets/current-v002/${zone.assetPath.replace(/^assets\//,"")}`; }

async function voice({ role, midi, when, duration, gain, pan=0, release=.2, destination=null }) {
  const zone = nearest(role, midi);
  const source = new AudioBufferSourceNode(state.context, { buffer:await decode(assetUrl(zone)), playbackRate:rate(midi,zone.rootMidi) });
  const amplitude = new GainNode(state.context, { gain });
  const panner = new StereoPannerNode(state.context, { pan });
  source.connect(amplitude).connect(panner).connect(destination ?? state.output);
  amplitude.gain.setValueAtTime(Math.max(gain,.0001), when+duration);
  amplitude.gain.exponentialRampToValueAtTime(.0001, when+duration+release);
  source.start(when); source.stop(when+duration+release+.03);
  state.sources.add(source); source.onended=()=>state.sources.delete(source);
}

async function start() {
  await stop(); await prepare(); state.path=ui.path.value; state.motifIndex=0; state.paused=false; state.startedAt=state.context.currentTime+.08;
  const bpm=Number(ui.bpm.value);
  state.startedAt=state.context.currentTime+.25;
  if (state.path === "a") await startA(bpm); else await startB(bpm);
  ui.pause.disabled=false; ui.resume.disabled=true; ui.stop.disabled=false; ui.tap.disabled=false; ui.status.textContent=`${state.path.toUpperCase()} играет при ${bpm} BPM`;
}

async function startA(bpm) {
  const promises=[];
  for (const [track,events] of Object.entries(state.data.accompaniment.tracks)) {
    const cfg=state.data.accompaniment.playback[track];
    for (const event of events) promises.push(voice({ role:cfg.role,midi:event.midi,when:state.startedAt+event.attackBeat*60/bpm,duration:event.durationBeats*60/bpm,gain:event.velocity*cfg.gain*.64,pan:cfg.pan,release:cfg.releaseSeconds }));
  }
  await Promise.all(promises);
}

async function startB(bpm) {
  await state.context.audioWorklet.addModule("granular-worklet.js").catch(error => { if (!String(error).includes("already")) throw error; });
  const prepared=await decode("b-prepared-accompaniment.mp3");
  const channels=[]; for(let channel=0;channel<prepared.numberOfChannels;channel+=1) channels.push(new Float32Array(prepared.getChannelData(channel)));
  state.worklet=new AudioWorkletNode(state.context,"granular-stretch",{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]});
  state.worklet.connect(state.output);
  state.worklet.port.onmessage=({data})=>{ if(data.position!==undefined){state.workletPosition=data.position;} if(data.type==="ended")ui.status.textContent="B accompaniment завершён"; };
  state.worklet.port.postMessage({type:"load",channels},channels.map(channel=>channel.buffer));
  state.worklet.port.postMessage({type:"bpm",bpm});
  state.worklet.port.postMessage({type:"play"});
}

async function tapMotif() {
  if (!state.context || state.paused || !state.data) return;
  const action=state.data.solo.actions[state.motifIndex%state.data.solo.actions.length]; state.motifIndex+=1;
  const bpm=Number(ui.bpm.value), now=state.context.currentTime+.012;
  await Promise.all(action.notes.map(note=>voice({role:note.sampleRole,midi:note.midi,when:now+note.offsetBeats*60/bpm,duration:note.durationBeats*60/bpm,gain:note.velocity*.72,pan:.04,release:note.releaseSeconds,destination:state.soloOutput})));
  measurePeak(1500);
  ui.status.textContent=`Responsive solo: ${action.id}, ${action.notes.length} note(s)`;
}

function measurePeak(milliseconds) {
  const samples=new Float32Array(state.soloAnalyser.fftSize),deadline=performance.now()+milliseconds;state.lastTapPeak=0;
  const read=()=>{state.soloAnalyser.getFloatTimeDomainData(samples);for(const value of samples)state.lastTapPeak=Math.max(state.lastTapPeak,Math.abs(value));if(performance.now()<deadline)requestAnimationFrame(read);};
  read();
}

async function pause() {
  if (!state.context || state.paused) return; state.paused=true;
  if(state.path==="a") await state.context.suspend(); else state.worklet?.port.postMessage({type:"pause"});
  ui.pause.disabled=true; ui.resume.disabled=false; ui.tap.disabled=true; ui.status.textContent="Пауза: позиция сохранена";
}
async function resume() {
  if (!state.context || !state.paused) return; state.paused=false; state.resumeCount+=1;
  if(state.path==="a") await state.context.resume(); else state.worklet?.port.postMessage({type:"play"});
  ui.pause.disabled=false; ui.resume.disabled=true; ui.tap.disabled=false; ui.status.textContent=`Resume #${state.resumeCount}`;
}
async function stop() {
  for(const source of state.sources){try{source.stop();}catch{}} state.sources.clear();
  if(state.worklet){state.worklet.port.postMessage({type:"stop"});state.worklet.disconnect();state.worklet=null;}
  if(state.context?.state==="suspended")await state.context.resume();
  state.paused=false; state.path=null; ui.pause.disabled=true;ui.resume.disabled=true;ui.stop.disabled=true;ui.tap.disabled=true;
}
