import { selectPackageOptions, validateMusicPackage } from "../core/music-package.js";

const MASTER_HEADROOM_GAIN = 0.82;
const ACCOMPANIMENT_BUS_GAIN = 0.82;
const SOLO_DRY_BUS_GAIN = 1;

export class WebAudioMusicEngine {
  #contextFactory;
  #fetch;
  #crypto;
  #diagnostics;
  #context = null;
  #graph = null;
  #prepared = null;
  #voices = new Map();
  #releaseTails = new Set();
  #accompaniment = null;
  #voiceCounter = 0;
  #interruptionHandler = null;
  #spatialFx = false;

  constructor({
    contextFactory = () => new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(),
    fetchImpl = globalThis.fetch.bind(globalThis),
    cryptoImpl = globalThis.crypto,
    diagnostics = null,
  } = {}) {
    this.#contextFactory = contextFactory;
    this.#fetch = fetchImpl;
    this.#crypto = cryptoImpl;
    this.#diagnostics = diagnostics;
  }

  get preparedManifest() {
    return this.#prepared?.manifest ?? null;
  }

  get preparedOptions() {
    return this.#prepared?.options ?? null;
  }

  setInterruptionHandler(handler) {
    if (typeof handler !== "function") throw new TypeError("interruption handler must be a function");
    this.#interruptionHandler = handler;
  }

  configure({ spatialFx }) {
    this.#spatialFx = Boolean(spatialFx);
    if (this.#graph) setSpatialMix(this.#graph, this.#spatialFx, this.#context.currentTime);
  }

  now() {
    if (!this.#context) throw new Error("AudioContext has not been activated");
    return this.#context.currentTime;
  }

  activate() {
    if (!this.#context) {
      this.#context = this.#contextFactory();
      if (!this.#context) throw new Error("Web Audio API is unavailable");
      this.#graph = createOutputGraph(this.#context, this.#spatialFx);
      this.#diagnostics?.attachAudioClock(() => this.now(), "ctx-1");
      this.#context.addEventListener("statechange", () => {
        this.#diagnostics?.record("audio_context_state", { state: this.#context.state, reason: "statechange" });
        if (this.#context.state === "suspended" || this.#context.state === "interrupted") {
          this.#interruptionHandler?.(this.#context.state);
        }
      });
    }
    this.#diagnostics?.record("audio_context_state", { state: this.#context.state, reason: "activate" });
    return this.#context.state === "running" ? Promise.resolve() : this.#context.resume();
  }

  suspend() {
    if (!this.#context || this.#context.state !== "running") return Promise.resolve();
    return this.#context.suspend();
  }

  sampleOutputTimestamp() {
    if (!this.#context) return;
    if (typeof this.#context.getOutputTimestamp !== "function") {
      this.#diagnostics?.record("output_timestamp", { available: false });
      return;
    }
    const timestamp = this.#context.getOutputTimestamp();
    this.#diagnostics?.record("output_timestamp", {
      available: true,
      context_time_s: timestamp.contextTime,
      performance_time_ms: timestamp.performanceTime,
    });
  }

  async preparePackage(catalogEntry, selection) {
    if (!this.#context) throw new Error("activate AudioContext before preparing a package");
    const preparedKey = `${catalogEntry.id}:${selection.tempoId}:${selection.timbreId}:${selection.releaseId}`;
    if (this.#prepared?.key === preparedKey) return this.#prepared.manifest;

    this.stopAll(this.#context.currentTime, "song_change");
    const manifestUrl = this.#sameOriginUrl(catalogEntry.manifest, globalThis.location?.href);
    const manifestBytes = await this.#fetchBytes(manifestUrl, catalogEntry.manifestSha256, "manifest");
    const manifest = validateMusicPackage(JSON.parse(new TextDecoder().decode(manifestBytes)));
    if (manifest.id !== catalogEntry.id) {
      throw new Error(`catalog id ${catalogEntry.id} does not match manifest id ${manifest.id}`);
    }
    const options = selectPackageOptions(manifest, selection);
    assertCatalogMatchesManifest(catalogEntry, options);

    const accompanimentUrl = this.#sameOriginUrl(options.tempo.accompaniment.url, manifestUrl);
    const accompanimentBytes = await this.#fetchBytes(
      accompanimentUrl,
      options.tempo.accompaniment.sha256,
      "accompaniment",
    );
    const accompanimentBuffer = await this.#decode(accompanimentBytes, `accompaniment:${options.tempo.id}`);

    const sampleBuffers = new Map();
    for (const sample of options.timbre.samples) {
      const sampleUrl = this.#sameOriginUrl(sample.url, manifestUrl);
      const sampleBytes = await this.#fetchBytes(sampleUrl, sample.sha256, "solo-sample");
      sampleBuffers.set(sample.id, await this.#decode(sampleBytes, `sample:${options.timbre.id}:${sample.id}`));
    }
    const releaseBuffers = new Map();
    for (const sample of options.release.samples) {
      const sampleUrl = this.#sameOriginUrl(sample.url, manifestUrl);
      const sampleBytes = await this.#fetchBytes(sampleUrl, sample.sha256, "solo-release-sample");
      releaseBuffers.set(sample.id, await this.#decode(sampleBytes, `release:${options.timbre.id}:${sample.id}`));
    }

    this.#prepared = Object.freeze({
      key: preparedKey,
      entry: catalogEntry,
      manifest,
      options,
      accompanimentBuffer,
      sampleBuffers,
      releaseBuffers,
    });
    return manifest;
  }

  startAccompaniment(when) {
    this.#assertPrepared();
    this.#stopAccompaniment(this.#context.currentTime, "restart");
    const { accompaniment } = this.#prepared.options.tempo;
    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#prepared.accompanimentBuffer;
    gain.gain.value = accompaniment.gain;
    source.connect(gain).connect(this.#graph.accompanimentBus);
    const startAt = Math.max(when, this.#context.currentTime);
    source.start(startAt);
    this.#accompaniment = { source, gain };
    this.#diagnostics?.record("resource_ready", {
      resource_id: `accompaniment:${this.#prepared.options.tempo.id}`,
      kind: "accompaniment",
      decoded: true,
    });
    source.onended = () => {
      if (this.#accompaniment?.source === source) this.#accompaniment = null;
    };
  }

  noteOn(event, pointerId, when = this.#context.currentTime) {
    this.#assertPrepared();
    const sample = selectSample(this.#prepared.options.timbre.samples, event.midi, event.kind);
    if (!sample) throw new Error(`no prepared sample for MIDI ${event.midi}`);
    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#prepared.sampleBuffers.get(sample.id);
    source.playbackRate.value = 2 ** ((event.midi - sample.rootMidi) / 12);
    gain.gain.value = sample.gain * (event.gain ?? 1);
    if (sample.loopStartSeconds !== undefined) {
      source.loop = true;
      source.loopStart = sample.loopStartSeconds;
      source.loopEnd = sample.loopEndSeconds;
    }
    source.connect(gain);
    gain.connect(this.#graph.soloDryBus);
    gain.connect(this.#graph.wetSend);

    const voiceId = `${event.id}:${pointerId}:${this.#voiceCounter++}`;
    const startAt = Math.max(when, this.#context.currentTime);
    this.#voices.set(voiceId, {
      source,
      gain,
      released: false,
      midi: event.midi,
      pointerId,
      noteId: event.id,
      actionId: event.actionId ?? event.id,
    });
    source.onended = () => this.#voices.delete(voiceId);
    this.#diagnostics?.record("voice_start_request", {
      voice_id: voiceId,
      pointer_id: pointerId,
      note_id: event.id,
      action_id: event.actionId ?? event.id,
      midi: event.midi,
      scheduled_audio_s: startAt,
      method: "AudioBufferSourceNode.start",
    });
    source.start(startAt);
    return voiceId;
  }

  noteOff(voiceId, when = this.#context.currentTime, reason = "pointerup") {
    const voice = this.#voices.get(voiceId);
    if (!voice || voice.released) return;
    const releaseAt = Math.max(when, this.#context.currentTime);
    this.#diagnostics?.record("voice_release_request", {
      voice_id: voiceId,
      pointer_id: voice.pointerId,
      note_id: voice.noteId,
      action_id: voice.actionId,
      reason,
      release_audio_s: releaseAt,
    });
    releaseVoice(voice, releaseAt, this.#prepared.options.release.gainRampSeconds);
    this.#startReleaseTail(voice.midi, releaseAt);
  }

  stopAll(when = this.#context?.currentTime ?? 0, reason = "stop") {
    if (!this.#context) return;
    const stopAt = Math.max(when, this.#context.currentTime);
    this.#stopAccompaniment(stopAt, reason);
    const activeVoiceIds = [...this.#voices.keys()];
    for (const [voiceId, voice] of this.#voices) {
      this.#diagnostics?.record("voice_release_request", {
        voice_id: voiceId,
        pointer_id: voice.pointerId,
        note_id: voice.noteId,
        action_id: voice.actionId,
        reason,
        release_audio_s: stopAt,
      });
      releaseVoice(voice, stopAt, 0.04);
    }
    this.#voices.clear();
    for (const tail of this.#releaseTails) stopTail(tail, stopAt);
    this.#releaseTails.clear();
    this.#diagnostics?.record("voices_all_stopped", { active_voice_ids: activeVoiceIds, reason });
  }

  async #fetchBytes(url, expectedSha256, kind) {
    this.#diagnostics?.record("resource_request_start", { resource_id: url, kind });
    const response = await this.#fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`failed to load ${url}: HTTP ${response.status}`);
    const bytes = await response.arrayBuffer();
    const actualSha256 = await sha256Hex(bytes, this.#crypto);
    if (actualSha256 !== expectedSha256) {
      throw new Error(`SHA-256 mismatch for ${url}: expected ${expectedSha256}, got ${actualSha256}`);
    }
    return bytes;
  }

  async #decode(bytes, resourceId) {
    this.#diagnostics?.record("decode_start", { resource_id: resourceId });
    const buffer = await this.#context.decodeAudioData(bytes.slice(0));
    this.#diagnostics?.record("decode_end", { resource_id: resourceId });
    this.#diagnostics?.record("resource_ready", { resource_id: resourceId, kind: "audio-buffer", decoded: true });
    return buffer;
  }

  #sameOriginUrl(relativeUrl, baseUrl) {
    const url = new URL(relativeUrl, baseUrl);
    if (globalThis.location && url.origin !== globalThis.location.origin) {
      throw new Error(`audio package asset must stay on runtime origin: ${url.href}`);
    }
    return url.href;
  }

  #stopAccompaniment(when, reason) {
    if (!this.#accompaniment) return;
    const { source, gain } = this.#accompaniment;
    const stopAt = Math.max(when, this.#context.currentTime);
    gain.gain.cancelScheduledValues(stopAt);
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), stopAt);
    gain.gain.exponentialRampToValueAtTime(0.0001, stopAt + 0.04);
    try {
      source.stop(stopAt + 0.05);
    } catch {
      // Already-ended sources have no remaining audio to stop.
    }
    this.#accompaniment = null;
  }

  #assertPrepared() {
    if (!this.#prepared) throw new Error("music package is not prepared");
  }

  #startReleaseTail(midi, when) {
    const profile = this.#prepared.options.release;
    const sample = selectReleaseSample(profile.samples, midi);
    if (!sample) return;
    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#prepared.releaseBuffers.get(sample.id);
    source.playbackRate.value = 2 ** ((midi - sample.rootMidi) / 12);
    gain.gain.value = sample.gain * profile.releaseSampleGain;
    source.connect(gain);
    gain.connect(this.#graph.soloDryBus);
    gain.connect(this.#graph.wetSend);
    const tail = { source, gain };
    this.#releaseTails.add(tail);
    source.onended = () => this.#releaseTails.delete(tail);
    source.start(when);
  }
}

function createOutputGraph(context, spatialFx) {
  const master = context.createGain();
  const accompanimentBus = context.createGain();
  const soloDryBus = context.createGain();
  const wetSend = context.createGain();
  const wetReturn = context.createGain();
  const reflectionA = createReflection(context, { delaySeconds: 0.023, cutoffHz: 5800, q: 0.45, pan: -0.35, gain: 0.1 });
  const reflectionB = createReflection(context, { delaySeconds: 0.041, cutoffHz: 4600, q: 0.5, pan: 0.3, gain: 0.07 });

  master.gain.value = MASTER_HEADROOM_GAIN;
  accompanimentBus.gain.value = ACCOMPANIMENT_BUS_GAIN;
  soloDryBus.gain.value = SOLO_DRY_BUS_GAIN;
  wetSend.gain.value = 1;

  accompanimentBus.connect(master);
  soloDryBus.connect(master);
  wetSend.connect(reflectionA.input);
  wetSend.connect(reflectionB.input);
  reflectionA.output.connect(wetReturn);
  reflectionB.output.connect(wetReturn);
  wetReturn.connect(master);
  master.connect(context.destination);
  const graph = { master, accompanimentBus, soloDryBus, wetSend, wetReturn };
  setSpatialMix(graph, spatialFx, context.currentTime);
  return graph;
}

function createReflection(context, { delaySeconds, cutoffHz, q, pan, gain }) {
  const filter = context.createBiquadFilter();
  const delay = context.createDelay(0.1);
  const panner = context.createStereoPanner();
  const output = context.createGain();
  filter.type = "lowpass";
  filter.frequency.value = cutoffHz;
  filter.Q.value = q;
  delay.delayTime.value = delaySeconds;
  panner.pan.value = pan;
  output.gain.value = gain;
  filter.connect(delay).connect(panner).connect(output);
  return { input: filter, output };
}

function setSpatialMix(graph, enabled, when) {
  setLinearGain(graph.soloDryBus.gain, enabled ? SOLO_DRY_BUS_GAIN * 0.9 : SOLO_DRY_BUS_GAIN, when);
  setLinearGain(graph.wetReturn.gain, enabled ? 0.92 : 0, when);
}

function setLinearGain(parameter, value, when) {
  parameter.cancelScheduledValues(when);
  parameter.setValueAtTime(parameter.value, when);
  parameter.linearRampToValueAtTime(value, when + 0.08);
}

function assertCatalogMatchesManifest(entry, options) {
  const tempo = entry.tempoOptions.find((item) => item.id === options.tempo.id);
  const timbre = entry.timbreOptions.find((item) => item.id === options.timbre.id);
  if (!tempo || tempo.tempoBpm !== options.tempo.tempoBpm) throw new Error("catalog tempo metadata does not match manifest");
  if (!timbre) throw new Error("catalog timbre metadata does not match manifest");
}

function selectSample(samples, midi, kind) {
  return samples
    .filter((sample) => sample.kind === kind)
    .filter((sample) => midi >= sample.minMidi && midi <= sample.maxMidi)
    .sort((left, right) => Math.abs(midi - left.rootMidi) - Math.abs(midi - right.rootMidi))[0];
}

function selectReleaseSample(samples, midi) {
  return samples
    .filter((sample) => midi >= sample.minMidi && midi <= sample.maxMidi)
    .sort((left, right) => Math.abs(midi - left.rootMidi) - Math.abs(midi - right.rootMidi))[0];
}

function releaseVoice(voice, when, releaseSeconds) {
  voice.released = true;
  voice.gain.gain.cancelScheduledValues(when);
  voice.gain.gain.setValueAtTime(Math.max(voice.gain.gain.value, 0.0001), when);
  voice.gain.gain.exponentialRampToValueAtTime(0.0001, when + releaseSeconds);
  try {
    voice.source.stop(when + releaseSeconds + 0.02);
  } catch {
    // The source can finish naturally before a release reaches it.
  }
}

function stopTail(tail, when) {
  tail.gain.gain.cancelScheduledValues(when);
  tail.gain.gain.setValueAtTime(Math.max(tail.gain.gain.value, 0.0001), when);
  tail.gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.04);
  try {
    tail.source.stop(when + 0.05);
  } catch {
    // An ended release tail needs no further cleanup.
  }
}

async function sha256Hex(bytes, cryptoImpl) {
  if (!cryptoImpl?.subtle) throw new Error("SubtleCrypto is required to verify music package hashes");
  const digest = await cryptoImpl.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
