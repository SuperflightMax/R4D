class GranularStretchProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.channels = null;
    this.sourceBpm = 96;
    this.bpm = 96;
    this.position = 0;
    this.playing = false;
    this.grain = 4096;
    this.hop = 1024;
    this.search = 256;
    this.searchStep = 8;
    this.selectedStarts = [0];
    this.window = new Float32Array(this.grain);
    for (let i = 0; i < this.grain; i += 1) this.window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (this.grain - 1));
    this.port.onmessage = ({ data }) => {
      if (data.type === "load") { this.channels = data.channels; this.position = 0; this.selectedStarts = [0]; this.port.postMessage({ type:"loaded", frames:this.channels[0].length }); }
      if (data.type === "bpm") this.bpm = data.bpm;
      if (data.type === "play") this.playing = true;
      if (data.type === "pause") { this.playing = false; this.port.postMessage({ type:"paused", position:this.position }); }
      if (data.type === "stop") { this.playing = false; this.position = 0; this.selectedStarts = [0]; this.port.postMessage({ type:"stopped", position:0 }); }
    };
  }

  correlation(leftStart, rightStart, length) {
    let dot = 0, leftEnergy = 0, rightEnergy = 0;
    for (let index = 0; index < length; index += 1) {
      const left = .5 * (this.channels[0][leftStart + index] + this.channels[Math.min(1,this.channels.length-1)][leftStart + index]);
      const right = .5 * (this.channels[0][rightStart + index] + this.channels[Math.min(1,this.channels.length-1)][rightStart + index]);
      dot += left * right; leftEnergy += left * left; rightEnergy += right * right;
    }
    return dot / (Math.sqrt(leftEnergy * rightEnergy) + 1e-12);
  }

  ensureGrain(grainIndex) {
    while (this.selectedStarts.length <= grainIndex) {
      const previous = this.selectedStarts[this.selectedStarts.length - 1];
      const expected = previous + Math.round(this.hop * (this.bpm / this.sourceBpm));
      const reference = previous + this.hop;
      const overlap = this.grain - this.hop;
      let bestStart = Math.max(0, expected), bestScore = -Infinity;
      const maximum = this.channels[0].length - overlap - 1;
      for (let candidate = Math.max(0, expected-this.search); candidate <= Math.min(maximum,expected+this.search); candidate += this.searchStep) {
        const score = this.correlation(reference,candidate,overlap);
        if (score > bestScore) { bestScore=score; bestStart=candidate; }
      }
      this.selectedStarts.push(bestStart);
    }
  }

  sample(channel, outputIndex) {
    const rate = this.bpm / this.sourceBpm;
    let value = 0;
    let weight = 0;
    const firstGrain = Math.max(0, Math.floor((outputIndex - this.grain + 1) / this.hop));
    const lastGrain = Math.floor(outputIndex / this.hop);
    for (let grainIndex = firstGrain; grainIndex <= lastGrain; grainIndex += 1) {
      this.ensureGrain(grainIndex);
      const within = outputIndex - grainIndex * this.hop;
      if (within < 0 || within >= this.grain) continue;
      const sourceStart = this.selectedStarts[grainIndex];
      const sourceIndex = sourceStart + within;
      if (sourceIndex < 0 || sourceIndex >= this.channels[channel].length) continue;
      const w = this.window[within];
      value += this.channels[channel][sourceIndex] * w;
      weight += w;
    }
    return weight > 1e-8 ? value / weight : 0;
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!this.channels || !this.playing) return true;
    for (let frame = 0; frame < output[0].length; frame += 1) {
      const rate = this.bpm / this.sourceBpm;
      this.ensureGrain(Math.floor(this.position/this.hop)+1);
      if (this.selectedStarts[Math.floor(this.position/this.hop)] >= this.channels[0].length-this.grain) {
        this.playing = false;
        this.port.postMessage({ type:"ended", position:this.position });
        break;
      }
      output[0][frame] = this.sample(0, this.position);
      output[1][frame] = this.sample(Math.min(1, this.channels.length - 1), this.position);
      this.position += 1;
    }
    if (this.position % 4096 < 128) this.port.postMessage({ type:"position", position:this.position, bpm:this.bpm });
    return true;
  }
}

registerProcessor("granular-stretch", GranularStretchProcessor);
