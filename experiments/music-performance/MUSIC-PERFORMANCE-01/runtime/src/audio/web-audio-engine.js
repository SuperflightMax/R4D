import { validateMusicPackage } from "../core/music-package.js";

export class WebAudioMusicEngine {
  #contextFactory;
  #fetch;
  #crypto;
  #context = null;
  #prepared = null;
  #voices = new Map();
  #accompaniment = null;
  #voiceCounter = 0;
  #interruptionHandler = null;

  constructor({
    contextFactory = () => new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(),
    fetchImpl = globalThis.fetch.bind(globalThis),
    cryptoImpl = globalThis.crypto,
  } = {}) {
    this.#contextFactory = contextFactory;
    this.#fetch = fetchImpl;
    this.#crypto = cryptoImpl;
  }

  get preparedManifest() {
    return this.#prepared?.manifest ?? null;
  }

  setInterruptionHandler(handler) {
    if (typeof handler !== "function") throw new TypeError("interruption handler must be a function");
    this.#interruptionHandler = handler;
  }

  now() {
    if (!this.#context) throw new Error("AudioContext has not been activated");
    return this.#context.currentTime;
  }

  activate() {
    if (!this.#context) {
      this.#context = this.#contextFactory();
      if (!this.#context) throw new Error("Web Audio API is unavailable");
      this.#context.addEventListener("statechange", () => {
        if (this.#context.state === "suspended" || this.#context.state === "interrupted") {
          this.#interruptionHandler?.(this.#context.state);
        }
      });
    }
    return this.#context.state === "running" ? Promise.resolve() : this.#context.resume();
  }

  suspend() {
    if (!this.#context || this.#context.state !== "running") return Promise.resolve();
    return this.#context.suspend();
  }

  async preparePackage(catalogEntry) {
    if (!this.#context) throw new Error("activate AudioContext before preparing a package");
    if (this.#prepared?.entry.id === catalogEntry.id) return this.#prepared.manifest;

    this.stopAll(this.#context.currentTime);
    const manifestUrl = this.#sameOriginUrl(catalogEntry.manifest, globalThis.location?.href);
    const manifestBytes = await this.#fetchBytes(manifestUrl, catalogEntry.manifestSha256);
    const manifest = validateMusicPackage(JSON.parse(new TextDecoder().decode(manifestBytes)));
    if (manifest.id !== catalogEntry.id) {
      throw new Error(`catalog id ${catalogEntry.id} does not match manifest id ${manifest.id}`);
    }

    const accompanimentUrl = this.#sameOriginUrl(manifest.accompaniment.url, manifestUrl);
    const accompanimentBytes = await this.#fetchBytes(accompanimentUrl, manifest.accompaniment.sha256);
    const accompanimentBuffer = await this.#context.decodeAudioData(accompanimentBytes.slice(0));

    const sampleBuffers = new Map();
    for (const sample of manifest.solo.samples) {
      const sampleUrl = this.#sameOriginUrl(sample.url, manifestUrl);
      const sampleBytes = await this.#fetchBytes(sampleUrl, sample.sha256);
      sampleBuffers.set(sample.id, await this.#context.decodeAudioData(sampleBytes.slice(0)));
    }

    this.#prepared = Object.freeze({
      entry: catalogEntry,
      manifest,
      accompanimentBuffer,
      sampleBuffers,
    });
    return manifest;
  }

  startAccompaniment(when) {
    this.#assertPrepared();
    this.#stopAccompaniment(this.#context.currentTime);

    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#prepared.accompanimentBuffer;
    gain.gain.value = this.#prepared.manifest.accompaniment.gain;
    source.connect(gain).connect(this.#context.destination);
    source.start(Math.max(when, this.#context.currentTime));
    this.#accompaniment = { source, gain };
    source.onended = () => {
      if (this.#accompaniment?.source === source) this.#accompaniment = null;
    };
  }

  noteOn(event, pointerId, when = this.#context.currentTime) {
    this.#assertPrepared();
    const sample = selectSample(this.#prepared.manifest.solo.samples, event.midi, event.kind);
    if (!sample) throw new Error(`no prepared sample for MIDI ${event.midi}`);

    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#prepared.sampleBuffers.get(sample.id);
    source.playbackRate.value = 2 ** ((event.midi - sample.rootMidi) / 12);
    gain.gain.value = sample.gain;
    if (sample.loopStartSeconds !== undefined) {
      source.loop = true;
      source.loopStart = sample.loopStartSeconds;
      source.loopEnd = sample.loopEndSeconds;
    }
    source.connect(gain).connect(this.#context.destination);

    const voiceId = `${event.id}:${pointerId}:${this.#voiceCounter++}`;
    const startAt = Math.max(when, this.#context.currentTime);
    this.#voices.set(voiceId, { source, gain, released: false, releaseSeconds: sample.releaseSeconds });
    source.onended = () => this.#voices.delete(voiceId);
    source.start(startAt);
    return voiceId;
  }

  noteOff(voiceId, when = this.#context.currentTime) {
    const voice = this.#voices.get(voiceId);
    if (!voice || voice.released) return;
    releaseVoice(voice, Math.max(when, this.#context.currentTime), voice.releaseSeconds);
  }

  stopAll(when = this.#context?.currentTime ?? 0) {
    if (!this.#context) return;
    const stopAt = Math.max(when, this.#context.currentTime);
    this.#stopAccompaniment(stopAt);
    for (const voice of this.#voices.values()) releaseVoice(voice, stopAt, 0.04);
    this.#voices.clear();
  }

  async #fetchBytes(url, expectedSha256) {
    const response = await this.#fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`failed to load ${url}: HTTP ${response.status}`);
    const bytes = await response.arrayBuffer();
    const actualSha256 = await sha256Hex(bytes, this.#crypto);
    if (actualSha256 !== expectedSha256) {
      throw new Error(`SHA-256 mismatch for ${url}: expected ${expectedSha256}, got ${actualSha256}`);
    }
    return bytes;
  }

  #sameOriginUrl(relativeUrl, baseUrl) {
    const url = new URL(relativeUrl, baseUrl);
    if (globalThis.location && url.origin !== globalThis.location.origin) {
      throw new Error(`audio package asset must stay on runtime origin: ${url.href}`);
    }
    return url.href;
  }

  #stopAccompaniment(when) {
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
}

function selectSample(samples, midi, kind) {
  return samples
    .filter((sample) => sample.kind === kind)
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

async function sha256Hex(bytes, cryptoImpl) {
  if (!cryptoImpl?.subtle) throw new Error("SubtleCrypto is required to verify music package hashes");
  const digest = await cryptoImpl.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
