import { selectPackageOptions, validateMusicPackage } from "../core/music-package.js";
import { buildAccompanimentSchedule, playbackRateForMidi, selectNearestSample } from "../core/event-timeline.js";
import {
  rev2SampleZones,
  validateRev2HandoffData,
  validateRev2RuntimeManifest,
} from "../core/rev2-package.js";
import { snapManualBpm } from "../core/tempo-control.js";
import { validateAstraRuntimePackage, ASTRA_RUNTIME_PACKAGE_SCHEMA } from "../core/astra-package.js";
import { AuthoredTempoMap } from "../core/authored-tempo-map.js";
import { stretchAudioBuffer, tempoScaleKey } from "../core/pitch-preserving-stretch.js";
import {
  normalizePreparationPolicy,
  prepareResourceClosure,
  retryWithTimeout,
} from "../core/bounded-preparation.js";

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
  #preparedCache = new Map();
  #astraSourceCache = new Map();
  #manifestCache = new Map();
  #decodedBufferCache = new Map();
  #preparationPolicy;
  #voices = new Map();
  #logicalVoices = new Map();
  #releaseTails = new Set();
  #accompaniment = null;
  #previewSources = new Set();
  #interruptedPhrases = [];
  #voiceCounter = 0;
  #interruptionHandler = null;
  #spatialFx = false;
  #effectsLevel = 1;
  #mix = Object.freeze({ master: 1, solo: 1, accompaniment: 1 });
  #logicalMode = false;

  constructor({
    contextFactory = () => new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(),
    fetchImpl = globalThis.fetch.bind(globalThis),
    cryptoImpl = globalThis.crypto,
    diagnostics = null,
    preparationPolicy = {},
  } = {}) {
    this.#contextFactory = contextFactory;
    this.#fetch = fetchImpl;
    this.#crypto = cryptoImpl;
    this.#diagnostics = diagnostics;
    this.#preparationPolicy = normalizePreparationPolicy(preparationPolicy);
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

  configure({ spatialFx, effectsLevel = this.#effectsLevel, masterGain = this.#mix.master }) {
    this.#spatialFx = Boolean(spatialFx);
    this.#effectsLevel = clamp(effectsLevel, 0, 1);
    this.#mix = Object.freeze({ ...this.#mix, master: clamp(masterGain, 0, 1.2) });
    if (this.#graph && this.#prepared) this.#applyPreparedGains(this.#context.currentTime);
  }

  setLogicalMode(enabled) {
    this.#logicalMode = Boolean(enabled);
    if (!this.#logicalMode) this.#logicalVoices.clear();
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

  async preparePackage(catalogEntry, selection, preparation = {}) {
    if (!this.#context) throw new Error("activate AudioContext before preparing a package");
    const closureKey = preparation.closureKey ? `:${preparation.closureKey}` : "";
    const preparedKey = `${catalogEntry.id}:${selection.tempoId}:${selection.manualBpm ?? "fixed"}:${selection.timbreId}:${selection.releaseId}${closureKey}`;
    if (this.#prepared?.key === preparedKey && !preparation.resolveAstraClosure) return this.#prepared.manifest;

    this.stopAll(this.#context.currentTime, "song_change");
    const cached = this.#preparedCache.get(preparedKey);
    if (cached && !preparation.resolveAstraClosure) {
      this.#prepared = cached;
      this.#applyPreparedGains(this.#context.currentTime);
      this.#diagnostics?.record("resource_ready", {
        resource_id: `package-cache:${catalogEntry.id}`,
        kind: "decoded-package-cache",
        decoded: true,
      });
      return cached.manifest;
    }
    const manifestUrl = this.#sameOriginUrl(catalogEntry.manifest, globalThis.location?.href);
    let manifestSource = this.#manifestCache.get(catalogEntry.id);
    if (!manifestSource) {
      const manifestBytes = await this.#fetchBytes(manifestUrl, catalogEntry.manifestSha256, "manifest");
      manifestSource = JSON.parse(new TextDecoder().decode(manifestBytes));
      this.#manifestCache.set(catalogEntry.id, manifestSource);
    }
    if (manifestSource.schema === ASTRA_RUNTIME_PACKAGE_SCHEMA) {
      return this.#prepareAstraPackage({
        catalogEntry,
        selection,
        preparedKey,
        manifestUrl,
        manifestSource,
        preparation,
      });
    }
    if (manifestSource.contractVersion === 3) {
      return this.#prepareRev2Package({
        catalogEntry,
        selection,
        preparedKey,
        manifestUrl,
        manifestSource,
      });
    }
    const manifest = validateMusicPackage(manifestSource);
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
      mode: "fixed-audio",
      key: preparedKey,
      entry: catalogEntry,
      manifest,
      options,
      accompanimentBuffer,
      sampleBuffers,
      releaseBuffers,
      baseGains: Object.freeze({
        masterGain: MASTER_HEADROOM_GAIN,
        accompanimentBusGain: ACCOMPANIMENT_BUS_GAIN,
        soloBusGain: SOLO_DRY_BUS_GAIN,
      }),
    });
    this.#preparedCache.set(preparedKey, this.#prepared);
    this.#applyPreparedGains(this.#context.currentTime);
    return manifest;
  }

  async #prepareAstraPackage({ catalogEntry, selection, preparedKey, manifestUrl, manifestSource, preparation }) {
    const handoff = validateAstraRuntimePackage(manifestSource);
    if (handoff.packageId !== catalogEntry.id) {
      throw new Error(`catalog id ${catalogEntry.id} does not match Astra package id ${handoff.packageId}`);
    }
    if (selection.timbreId !== catalogEntry.defaultTimbreId || selection.releaseId !== catalogEntry.defaultReleaseId) {
      throw new Error("Astra packages only expose their authored sound");
    }
    const delivery = handoff.soundProvenance.privateLocalOverlay ? "private" : "public";
    const completeness = handoff.handoff.kind === "risk-slice" ? "risk" : "full";
    const runtimeMode = `astra-${delivery}-${completeness}`;
    const runtimeManifest = Object.freeze({
      ...handoff,
      id: handoff.packageId,
      patternId: `${handoff.packageId}:authored-${runtimeMode}-v1`,
      authoredActions: handoff.actions,
      runtimeMode,
    });
    const closure = preparation.resolveAstraClosure?.(runtimeManifest) ?? null;
    const bpm = snapManualBpm(closure?.manualBpm ?? selection.manualBpm ?? handoff.manualTempo.defaultBpm, catalogEntry.manualTempo);
    if (handoff.manualTempo.lockedToAuthoredMap && bpm !== handoff.manualTempo.defaultBpm) {
      throw new Error("Astra risk slice is locked to its authored tempo map");
    }
    const effectivePreparedKey = closure?.manualBpm === undefined
      ? preparedKey
      : `${catalogEntry.id}:${selection.tempoId}:${bpm}:${selection.timbreId}:${selection.releaseId}${preparation.closureKey ? `:${preparation.closureKey}` : ""}`;
    const baseAudio = handoff.runtimeFiles.filter((item) => item.kind === "audio");
    const requiredBaseIds = closure
      ? new Set(closure.baseAssetIds ?? [])
      : new Set(baseAudio.map((file) => file.id));
    const unknownBaseIds = [...requiredBaseIds].filter((id) => !baseAudio.some((file) => file.id === id));
    if (unknownBaseIds.length) throw new Error(`Astra closure references unknown assets: ${unknownBaseIds.join(", ")}`);
    let source = this.#astraSourceCache.get(handoff.packageId);
    if (!source) {
      const rawBuffers = new Map();
      source = Object.freeze({
        entry: catalogEntry,
        handoff,
        runtimeManifest,
        rawBuffers,
        activeAssetIds: new Set(),
        tempoMap: new AuthoredTempoMap(handoff.tempoMap),
        timbreId: selection.timbreId,
        releaseId: selection.releaseId,
        tempoId: selection.tempoId,
      });
      this.#astraSourceCache.set(handoff.packageId, source);
    }
    const assetPrefix = delivery === "private" ? "./__private-astra__/" : "./";
    const resources = baseAudio
      .filter((file) => requiredBaseIds.has(file.id))
      .map((file) => ({
        id: file.id,
        url: this.#sameOriginUrl(`${assetPrefix}${file.path}`, globalThis.location?.href ?? manifestUrl),
        sha256: file.sha256,
        bytes: file.bytes,
        kind: `astra-${delivery}-audio`,
      }));
    for (const asset of closure?.additionalAssets ?? []) {
      resources.push({
        id: asset.id,
        url: this.#sameOriginUrl(asset.relativePath, asset.baseUrl),
        sha256: asset.sha256,
        bytes: asset.bytes,
        kind: "rev7-attempt-audio",
      });
    }
    const preparedAssets = await this.#prepareAudioResources(resources, {
      calibrationId: closure?.calibrationId ?? null,
      onProgress: preparation.onProgress,
    });
    for (const [id, buffer] of preparedAssets) source.rawBuffers.set(id, buffer);
    source.activeAssetIds.clear();
    resources.forEach((resource) => source.activeAssetIds.add(resource.id));
    this.#prepared = await this.#buildAstraPrepared(source, bpm, effectivePreparedKey);
    this.#preparedCache.set(effectivePreparedKey, this.#prepared);
    this.#applyPreparedGains(this.#context.currentTime);
    return this.#prepared.manifest;
  }

  async prepareTempo(manualBpm) {
    if (!this.#prepared || !this.#prepared.mode?.startsWith("astra-") || !this.#prepared.mode.endsWith("-full")) {
      return this.#prepared?.options ?? null;
    }
    const source = this.#prepared.source;
    const bpm = snapManualBpm(manualBpm, source.entry.manualTempo);
    const key = `${source.entry.id}:${source.tempoId}:${bpm}:${source.timbreId}:${source.releaseId}`;
    if (this.#prepared.key === key) return this.#prepared.options;
    const cached = this.#preparedCache.get(key);
    this.#prepared = cached ?? await this.#buildAstraPrepared(source, bpm, key);
    if (!cached) this.#preparedCache.set(key, this.#prepared);
    this.#applyPreparedGains(this.#context.currentTime);
    return this.#prepared.options;
  }

  async prepareDifficultyAssets({
    calibrationId,
    assetBaseUrl,
    assets,
    baseAssetIds = null,
    manualBpm,
    onProgress = () => {},
  }) {
    this.#assertPrepared();
    if (!Array.isArray(assets)) throw new TypeError("difficulty assets must be an array");
    if (!this.#prepared.mode?.startsWith("astra-")) {
      if (assets.length) throw new Error("event-timeline difficulty must reuse prepared sampled instruments");
      return Object.freeze({ calibrationId, decoded: 0, reused: 0 });
    }
    const source = this.#prepared.source;
    const delivery = source.handoff.soundProvenance.privateLocalOverlay ? "private" : "public";
    const assetPrefix = delivery === "private" ? "./__private-astra__/" : "./";
    const selectedBaseIds = baseAssetIds === null
      ? new Set([...source.activeAssetIds].filter((id) => !id.startsWith("rev6:")))
      : new Set(baseAssetIds);
    const baseAudio = source.handoff.runtimeFiles.filter((item) => item.kind === "audio");
    const unknownBaseIds = [...selectedBaseIds].filter((id) => !baseAudio.some((file) => file.id === id));
    if (unknownBaseIds.length) throw new Error(`Astra closure references unknown assets: ${unknownBaseIds.join(", ")}`);
    const resources = baseAudio.filter((file) => selectedBaseIds.has(file.id)).map((file) => ({
      id: file.id,
      url: this.#sameOriginUrl(`${assetPrefix}${file.path}`, globalThis.location?.href),
      sha256: file.sha256,
      bytes: file.bytes,
      kind: `astra-${delivery}-audio`,
    }));
    resources.push(...assets.map((asset) => ({
      id: asset.id,
      url: this.#sameOriginUrl(asset.relativePath, assetBaseUrl),
      sha256: asset.sha256,
      bytes: asset.bytes,
      kind: "rev6-difficulty-audio",
    })));
    const before = new Set(source.rawBuffers.keys());
    const buffers = await this.#prepareAudioResources(resources, { calibrationId, onProgress });
    for (const [id, buffer] of buffers) source.rawBuffers.set(id, buffer);
    source.activeAssetIds.clear();
    resources.forEach((resource) => source.activeAssetIds.add(resource.id));
    const reused = resources.filter((asset) => before.has(asset.id)).length;
    const decoded = resources.length - reused;
    for (const key of [...this.#preparedCache.keys()]) {
      if (key.startsWith(`${source.entry.id}:`)) this.#preparedCache.delete(key);
    }
    const bpm = snapManualBpm(manualBpm ?? this.#prepared.options.tempo.tempoBpm, source.entry.manualTempo);
    const key = `${source.entry.id}:${source.tempoId}:${bpm}:${source.timbreId}:${source.releaseId}:difficulty:${calibrationId}`;
    this.#prepared = await this.#buildAstraPrepared(source, bpm, key);
    this.#preparedCache.set(key, this.#prepared);
    this.#applyPreparedGains(this.#context.currentTime);
    this.#diagnostics?.record("difficulty_resources_ready", {
      calibration_id: calibrationId,
      package_id: source.entry.id,
      decoded,
      reused,
      total: assets.length,
      before_transport: true,
    });
    return Object.freeze({ calibrationId, decoded, reused });
  }

  async #prepareAudioResources(resources, { calibrationId = null, onProgress = () => {} } = {}) {
    if (!resources.length) {
      onProgress(Object.freeze({
        phase: "ready", loaded: 0, total: 0, loadedBytes: 0, totalBytes: 0,
        reused: 0, fetched: 0, decoded: 0, activeFetches: 0, activeDecodes: 0,
        retries: 0, failedResourceId: null, error: null,
      }));
      return new Map();
    }
    const result = await prepareResourceClosure({
      resources,
      cache: this.#decodedBufferCache,
      policy: this.#preparationPolicy,
      onProgress,
      onAttempt: (event) => this.#diagnostics?.record(`preparation_${event.phase}`, {
        ...event,
        calibration_id: calibrationId,
      }),
      fetchBytes: (resource, attempt) => this.#fetchBytesOnce(resource.url, resource.sha256, resource.kind, attempt),
      decodeBytes: (resource, bytes) => this.#decode(bytes, `preload:${calibrationId ?? "package"}:${resource.id}`),
    });
    this.#diagnostics?.record("preparation_closure_ready", {
      calibration_id: calibrationId,
      loaded: result.progress.loaded,
      total: result.progress.total,
      loaded_bytes: result.progress.loadedBytes,
      total_bytes: result.progress.totalBytes,
      reused: result.progress.reused,
      retries: result.progress.retries,
      fetch_concurrency: this.#preparationPolicy.fetchConcurrency,
      decode_concurrency: this.#preparationPolicy.decodeConcurrency,
    });
    return result.buffers;
  }

  async #buildAstraPrepared(source, bpm, key) {
    const tempoScale = bpm / source.handoff.manualTempo.defaultBpm;
    const scaleKey = tempoScaleKey(tempoScale);
    let audioBuffers = source.rawBuffers;
    if (Math.abs(tempoScale - 1) > 1e-9) {
      this.#diagnostics?.record("tempo_stretch_start", {
        package_id: source.handoff.packageId,
        bpm,
        tempo_scale: tempoScale,
        method: "granular-overlap-add",
        pitch_preserved: true,
        decoded_resources_reused: true,
      });
      audioBuffers = new Map();
      for (const assetId of source.activeAssetIds) {
        const buffer = source.rawBuffers.get(assetId);
        if (!buffer) throw new Error(`active Astra resource ${assetId} is not decoded`);
        await Promise.resolve();
        audioBuffers.set(assetId, stretchAudioBuffer(this.#context, buffer, tempoScale));
      }
      this.#diagnostics?.record("tempo_stretch_end", {
        package_id: source.handoff.packageId,
        bpm,
        tempo_scale: tempoScale,
        scale_key: scaleKey,
        stretched_resources: audioBuffers.size,
        pitch_preserved: true,
      });
    } else audioBuffers = new Map([...source.activeAssetIds].map((id) => [id, source.rawBuffers.get(id)]));
    const options = Object.freeze({
      tempo: Object.freeze({
        id: "authored-tempo-map",
        label: `Авторская карта · ${bpm} BPM anchor`,
        tempoBpm: bpm,
        mode: "pitch-preserving-stretch",
      }),
      timbre: Object.freeze({ id: source.entry.defaultTimbreId, label: source.entry.timbreOptions[0].label }),
      release: Object.freeze({
        id: source.entry.defaultReleaseId,
        label: source.entry.releaseOptions[0].label,
        gainRampSeconds: 0.08,
        sampleRole: null,
        releaseSampleGain: 0,
        samples: Object.freeze([]),
      }),
    });
    return Object.freeze({
      mode: source.runtimeManifest.runtimeMode,
      key,
      entry: source.entry,
      manifest: source.runtimeManifest,
      handoff: source.handoff,
      source,
      options,
      tempoMap: source.tempoMap,
      tempoScale,
      audioBuffers,
      baseGains: Object.freeze({ masterGain: MASTER_HEADROOM_GAIN, accompanimentBusGain: 1, soloBusGain: 1 }),
    });
  }

  async #prepareRev2Package({ catalogEntry, selection, preparedKey, manifestUrl, manifestSource }) {
    const manifest = validateRev2RuntimeManifest(manifestSource);
    if (manifest.id !== catalogEntry.id) {
      throw new Error(`catalog id ${catalogEntry.id} does not match manifest id ${manifest.id}`);
    }
    const data = {};
    for (const [name, reference] of Object.entries(manifest.data)) {
      const url = this.#sameOriginUrl(reference.url, manifestUrl);
      const bytes = await this.#fetchBytes(url, reference.sha256, `rev2-${name}`);
      data[name] = JSON.parse(new TextDecoder().decode(bytes));
    }
    const handoff = validateRev2HandoffData(manifest, data);
    const bpm = snapManualBpm(selection.manualBpm ?? manifest.manualTempo.defaultBpm, manifest.manualTempo);
    const releaseId = selection.releaseId;
    const releaseProfile = handoff.instruments.releaseProfiles[releaseId];
    if (!releaseProfile) throw new Error(`unknown rev2 release profile ${releaseId}`);
    const catalogTimbre = catalogEntry.timbreOptions.find((option) => option.id === selection.timbreId);
    const timbre = handoff.timbres.find((option) => option.id === selection.timbreId);
    if (!catalogTimbre || !timbre) throw new Error(`unknown rev2 timbre ${selection.timbreId}`);
    const selectedReleaseRole = timbre.releaseSampleRoles.includes(releaseProfile.harmonicaReleaseRole)
      ? releaseProfile.harmonicaReleaseRole
      : null;

    const sampleBuffers = new Map();
    for (const zone of rev2SampleZones(handoff.instruments)) {
      const sampleUrl = this.#sameOriginUrl(`./${zone.assetPath}`, manifestUrl);
      const bytes = await this.#fetchBytes(sampleUrl, zone.sha256, "rev2-sample");
      sampleBuffers.set(zone.assetPath, await this.#decode(bytes, `sample:${zone.assetPath}`));
    }
    const runtimeManifest = Object.freeze({
      ...manifest,
      patternId: `${manifest.id}:authored-rev2`,
      authoredActions: handoff.actions.actions,
    });
    const options = Object.freeze({
      tempo: Object.freeze({
        id: "manual-event-timeline",
        label: `Ручной · ${bpm} BPM`,
        tempoBpm: bpm,
        mode: "event-timeline",
      }),
      timbre: Object.freeze({
        id: timbre.id,
        label: timbre.label,
        shortRole: timbre.shortRole,
        holdRole: timbre.holdRole,
      }),
      release: Object.freeze({
        id: releaseId,
        label: catalogEntry.releaseOptions.find((option) => option.id === releaseId)?.label ?? releaseId,
        gainRampSeconds: releaseProfile.gainRampSeconds,
        sampleRole: selectedReleaseRole,
        releaseSampleGain: 0,
        samples: Object.freeze([]),
      }),
    });
    this.#prepared = Object.freeze({
      mode: "event-timeline",
      key: preparedKey,
      entry: catalogEntry,
      manifest: runtimeManifest,
      options,
      actions: handoff.actions,
      accompaniment: handoff.accompaniment,
      instruments: handoff.instruments,
      handoff,
      accompanimentSchedule: buildAccompanimentSchedule(handoff.accompaniment, handoff.instruments, bpm),
      sampleBuffers,
      releaseBuffers: new Map(),
      baseGains: handoff.accompaniment.recommendedRuntime,
    });
    this.#preparedCache.set(preparedKey, this.#prepared);
    this.#applyPreparedGains(this.#context.currentTime);
    return runtimeManifest;
  }

  updatePerformanceOptions({
    bpm = this.#prepared?.options.tempo.tempoBpm,
    timbreId = this.#prepared?.options.timbre.id,
    releaseId = this.#prepared?.options.release.id,
    spatialFx = this.#spatialFx,
    masterGain = this.#mix.master,
    soloGain = this.#mix.solo,
    accompanimentGain = this.#mix.accompaniment,
    effectsLevel = this.#effectsLevel,
  } = {}) {
    this.#assertPrepared();
    if (this.#prepared.mode?.startsWith("astra-")) {
      if (Math.abs(bpm - this.#prepared.options.tempo.tempoBpm) > 1e-6) {
        throw new Error("Astra BPM must be prepared before it is applied");
      }
      if (timbreId !== this.#prepared.entry.defaultTimbreId || releaseId !== this.#prepared.entry.defaultReleaseId) {
        throw new Error("Astra packages only expose their authored sound");
      }
      this.#spatialFx = Boolean(spatialFx);
      this.#effectsLevel = clamp(effectsLevel, 0, 1);
      this.#mix = Object.freeze({
        master: clamp(masterGain, 0, 1.2),
        solo: clamp(soloGain, 0, 1.4),
        accompaniment: clamp(accompanimentGain, 0, 1.4),
      });
      this.#applyPreparedGains(this.#context.currentTime);
      this.#diagnostics?.record("runtime_options_changed", {
        bpm,
        timbre_id: timbreId,
        release_id: releaseId,
        authored_tempo_map: true,
        pitch_shift: false,
        pitch_preserving_stretch: this.#prepared.mode.endsWith("-full"),
        tempo_scale: this.#prepared.tempoScale,
      });
      return this.#prepared.options;
    }
    if (this.#prepared.mode !== "event-timeline") {
      throw new Error("live option changes require an event-timeline package");
    }
    const manualTempo = this.#prepared.manifest.manualTempo;
    const snappedBpm = snapManualBpm(bpm, manualTempo);
    const timbre = this.#prepared.handoff.timbres.find((option) => option.id === timbreId);
    if (!timbre) throw new Error(`unknown rev2 timbre ${timbreId}`);
    const releaseProfile = this.#prepared.instruments.releaseProfiles[releaseId];
    if (!releaseProfile) throw new Error(`unknown rev2 release profile ${releaseId}`);
    const selectedReleaseRole = timbre.releaseSampleRoles.includes(releaseProfile.harmonicaReleaseRole)
      ? releaseProfile.harmonicaReleaseRole
      : null;
    const options = Object.freeze({
      tempo: Object.freeze({
        id: "manual-event-timeline",
        label: `Ручной · ${snappedBpm} BPM`,
        tempoBpm: snappedBpm,
        mode: "event-timeline",
      }),
      timbre: Object.freeze({
        id: timbre.id,
        label: timbre.label,
        shortRole: timbre.shortRole,
        holdRole: timbre.holdRole,
      }),
      release: Object.freeze({
        id: releaseId,
        label: this.#prepared.entry.releaseOptions.find((option) => option.id === releaseId)?.label ?? releaseId,
        gainRampSeconds: releaseProfile.gainRampSeconds,
        sampleRole: selectedReleaseRole,
        releaseSampleGain: 0,
        samples: Object.freeze([]),
      }),
    });
    this.#prepared = Object.freeze({
      ...this.#prepared,
      key: `${this.#prepared.entry.id}:manual-event-timeline:${snappedBpm}:${timbreId}:${releaseId}`,
      options,
      accompanimentSchedule: buildAccompanimentSchedule(
        this.#prepared.accompaniment,
        this.#prepared.instruments,
        snappedBpm,
      ),
    });
    this.#preparedCache.set(this.#prepared.key, this.#prepared);
    this.#spatialFx = Boolean(spatialFx);
    this.#effectsLevel = clamp(effectsLevel, 0, 1);
    this.#mix = Object.freeze({
      master: clamp(masterGain, 0, 1.2),
      solo: clamp(soloGain, 0, 1.4),
      accompaniment: clamp(accompanimentGain, 0, 1.4),
    });
    this.#applyPreparedGains(this.#context.currentTime);
    this.#diagnostics?.record("runtime_options_changed", {
      bpm: snappedBpm,
      timbre_id: timbreId,
      release_id: releaseId,
      spatial_fx: this.#spatialFx,
      effects_level: this.#effectsLevel,
    });
    return this.#prepared.options;
  }

  startAccompaniment(when, { fromBeat = 0 } = {}) {
    this.#assertPrepared();
    this.#stopAccompaniment(this.#context.currentTime, "restart");
    if (this.#logicalMode) {
      this.#diagnostics?.record("logical_accompaniment_start", { from_beat: fromBeat });
      return;
    }
    if (this.#prepared.mode?.startsWith("astra-")) {
      const source = this.#context.createBufferSource();
      const gain = this.#context.createGain();
      source.buffer = this.#prepared.audioBuffers.get("backing");
      gain.gain.value = 1;
      source.connect(gain).connect(this.#graph.accompanimentBus);
      const startAt = Math.max(when, this.#context.currentTime);
      const sourceOffsetSeconds = fromBeat <= 0 ? 0 : this.#prepared.tempoMap.sourceSecondsAtBeat(fromBeat);
      const offsetSeconds = sourceOffsetSeconds / this.#prepared.tempoScale;
      source.start(startAt, Math.min(offsetSeconds, Math.max(0, source.buffer.duration - 0.001)));
      this.#accompaniment = { source, gain };
      source.onended = () => {
        if (this.#accompaniment?.source === source) this.#accompaniment = null;
      };
      this.#diagnostics?.record("resource_ready", {
        resource_id: "astra:backing",
        kind: "authored-backing",
        decoded: true,
        from_beat: fromBeat,
        source_offset_s: offsetSeconds,
        authored_source_offset_s: sourceOffsetSeconds,
        tempo_scale: this.#prepared.tempoScale,
        playback_rate: 1,
      });
      return;
    }
    if (this.#prepared.mode === "event-timeline") {
      this.#startTimelineAccompaniment(when, fromBeat);
      return;
    }
    const { accompaniment } = this.#prepared.options.tempo;
    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#prepared.accompanimentBuffer;
    gain.gain.value = accompaniment.gain;
    source.connect(gain).connect(this.#graph.accompanimentBus);
    const startAt = Math.max(when, this.#context.currentTime);
    source.start(startAt, Math.max(0, fromBeat * (60 / this.#prepared.options.tempo.tempoBpm)));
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
    if (this.#logicalMode) {
      const voiceId = `logical:${event.id}:${pointerId}:${this.#voiceCounter++}`;
      this.#logicalVoices.set(voiceId, { event, pointerId, when });
      this.#diagnostics?.record("voice_start_request", {
        voice_id: voiceId,
        pointer_id: pointerId,
        note_id: event.id,
        action_id: event.actionId ?? event.id,
        midi: event.midi,
        scheduled_audio_s: when,
        method: "manual-step-logical",
      });
      return voiceId;
    }
    if (this.#prepared.mode?.startsWith("astra-")) return this.#astraNoteOn(event, pointerId, when);
    if (this.#prepared.mode === "event-timeline") return this.#timelineNoteOn(event, pointerId, when);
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
    if (this.#logicalVoices.has(voiceId)) {
      const voice = this.#logicalVoices.get(voiceId);
      this.#logicalVoices.delete(voiceId);
      this.#diagnostics?.record("voice_release_request", {
        voice_id: voiceId,
        pointer_id: voice.pointerId,
        note_id: voice.event.id,
        action_id: voice.event.actionId ?? voice.event.id,
        reason,
        release_audio_s: when,
        method: "manual-step-logical",
      });
      return;
    }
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
    if (!this.#prepared?.mode?.startsWith("astra-") || reason !== "intentional-control") {
      this.#interruptedPhrases = [];
    } else {
      this.#interruptedPhrases = [...this.#voices.values()]
        .filter((voice) => voice.astraPhrase && voice.resumable && !voice.released)
        .map((voice) => Object.freeze({
          assetId: voice.assetId,
          sourceOffsetOriginal: (voice.sourceOffset + Math.max(0, stopAt - voice.startedAt)) * voice.tempoScale,
          gainValue: voice.gainValue,
          pointerId: voice.pointerId,
          noteId: voice.noteId,
          actionId: voice.actionId,
        }))
        .filter((voice) => voice.sourceOffsetOriginal < this.#prepared.source.rawBuffers.get(voice.assetId).duration - 0.001);
    }
    this.stopPreview(stopAt);
    this.#stopAccompaniment(stopAt, reason);
    const activeVoiceIds = [...this.#voices.keys(), ...this.#logicalVoices.keys()];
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
    this.#logicalVoices.clear();
    for (const tail of this.#releaseTails) stopTail(tail, stopAt);
    this.#releaseTails.clear();
    this.#diagnostics?.record("voices_all_stopped", { active_voice_ids: activeVoiceIds, reason });
  }

  resumeInterruptedPhrases(when = this.#context?.currentTime ?? 0) {
    if (!this.#context || !this.#prepared?.mode?.startsWith("astra-") || this.#interruptedPhrases.length === 0) return 0;
    const interrupted = this.#interruptedPhrases;
    this.#interruptedPhrases = [];
    for (const pending of interrupted) this.#startAstraPhraseSource(pending, when);
    this.#diagnostics?.record("astra_phrase_resume", { resumed_sources: interrupted.length, repeated_attack: false });
    return interrupted.length;
  }

  #startTimelineAccompaniment(when, fromBeat = 0, targetSet = null, maxBeat = Number.POSITIVE_INFINITY) {
    const startAt = Math.max(when, this.#context.currentTime);
    const voices = targetSet ?? new Set();
    for (const event of this.#prepared.accompanimentSchedule) {
      if (event.attackBeat + 1e-9 < fromBeat || event.attackBeat > maxBeat) continue;
      const source = this.#context.createBufferSource();
      const gain = this.#context.createGain();
      const panner = this.#context.createStereoPanner();
      source.buffer = this.#prepared.sampleBuffers.get(event.assetPath);
      source.playbackRate.value = event.playbackRate;
      gain.gain.value = event.gain;
      panner.pan.value = event.pan;
      source.connect(gain).connect(panner).connect(this.#graph.accompanimentBus);
      const attackAt = startAt + (event.attackBeat - fromBeat) * (60 / this.#prepared.options.tempo.tempoBpm);
      const releaseAt = attackAt + event.durationSeconds;
      const voice = { source, gain, event };
      voices.add(voice);
      source.onended = () => voices.delete(voice);
      source.start(attackAt);
      scheduleNaturalEnd(source, gain, releaseAt, event.releaseSeconds);
    }
    if (!targetSet) this.#accompaniment = { mode: "event-timeline", voices };
    this.#diagnostics?.record("resource_ready", {
      resource_id: `accompaniment:event-timeline:${this.#prepared.options.tempo.tempoBpm}`,
      kind: "accompaniment-event-timeline",
      decoded: true,
      scheduled_events: voices.size,
      from_beat: fromBeat,
    });
  }

  #timelineNoteOn(event, pointerId, when) {
    const role = event.articulation === "hold"
      ? this.#prepared.options.timbre.holdRole
      : this.#prepared.options.timbre.shortRole;
    const sample = selectNearestSample(this.#prepared.instruments.roles[role], event.midi);
    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#prepared.sampleBuffers.get(sample.assetPath);
    source.playbackRate.value = playbackRateForMidi(event.midi, sample.rootMidi);
    gain.gain.value = event.velocity ?? event.gain ?? 1;
    source.connect(gain);
    gain.connect(this.#graph.soloDryBus);
    gain.connect(this.#graph.wetSend);

    const voiceId = `${event.id}:${pointerId}:${this.#voiceCounter++}`;
    const startAt = Math.max(when, this.#context.currentTime);
    const voice = {
      source,
      gain,
      released: false,
      midi: event.midi,
      pointerId,
      noteId: event.id,
      actionId: event.actionId ?? event.id,
    };
    this.#voices.set(voiceId, voice);
    source.onended = () => this.#voices.delete(voiceId);
    this.#diagnostics?.record("voice_start_request", {
      voice_id: voiceId,
      pointer_id: pointerId,
      note_id: event.id,
      action_id: event.actionId ?? event.id,
      midi: event.midi,
      articulation: event.articulation,
      velocity: event.velocity,
      scheduled_audio_s: startAt,
      method: "AudioBufferSourceNode.start",
    });
    source.start(startAt);
    if (event.kind !== "hold") {
      const releaseAt = startAt + event.durationSeconds;
      scheduleNaturalEnd(source, gain, releaseAt, this.#prepared.options.release.gainRampSeconds);
    }
    return voiceId;
  }

  #astraNoteOn(event, pointerId, when) {
    const buffer = this.#prepared.audioBuffers.get(event.assetId);
    const rawBuffer = this.#prepared.source.rawBuffers.get(event.assetId);
    if (!buffer || !rawBuffer) throw new Error(`Astra phrase asset ${event.assetId} was not prepared`);
    const sourceOffsetOriginal = Math.min(event.clipLeadingSeconds ?? 0, Math.max(0, rawBuffer.duration - 0.001));
    return this.#startAstraPhraseSource({
      assetId: event.assetId,
      sourceOffsetOriginal,
      gainValue: event.velocity ?? event.gain ?? 1,
      pointerId,
      noteId: event.id,
      actionId: event.actionId ?? event.id,
      resumable: event.kind !== "hold",
    }, when);
  }

  #startAstraPhraseSource(pending, when) {
    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#prepared.audioBuffers.get(pending.assetId);
    const sourceOffset = pending.sourceOffsetOriginal / this.#prepared.tempoScale;
    gain.gain.value = pending.gainValue;
    source.connect(gain);
    gain.connect(this.#graph.soloDryBus);
    gain.connect(this.#graph.wetSend);
    const startAt = Math.max(when, this.#context.currentTime);
    const voiceId = `${pending.actionId}:${pending.pointerId}:${this.#voiceCounter++}`;
    const voice = {
      source,
      gain,
      released: false,
      astraPhrase: true,
      resumable: pending.resumable !== false,
      assetId: pending.assetId,
      sourceOffset,
      tempoScale: this.#prepared.tempoScale,
      startedAt: startAt,
      gainValue: pending.gainValue,
      pointerId: pending.pointerId,
      noteId: pending.noteId,
      actionId: pending.actionId,
      midi: null,
    };
    this.#voices.set(voiceId, voice);
    source.onended = () => this.#voices.delete(voiceId);
    source.start(startAt, sourceOffset);
    this.#diagnostics?.record("voice_start_request", {
      voice_id: voiceId,
      pointer_id: pending.pointerId,
      note_id: pending.noteId,
      action_id: pending.actionId,
      asset_id: pending.assetId,
      source_offset_s: sourceOffset,
      authored_source_offset_s: pending.sourceOffsetOriginal,
      tempo_scale: this.#prepared.tempoScale,
      playback_rate: 1,
      scheduled_audio_s: startAt,
      method: "AudioBufferSourceNode.start-authored-phrase",
    });
    return voiceId;
  }

  preview(kind, { when = this.#context.currentTime + 0.04, durationBeats = 6 } = {}) {
    this.#assertPrepared();
    if (this.#prepared.mode?.startsWith("astra-")) return this.#previewAstra(kind, when);
    if (this.#prepared.mode !== "event-timeline") throw new Error("preview requires an event-timeline package");
    if (!['solo', 'accompaniment', 'together'].includes(kind)) throw new Error(`unknown preview kind ${kind}`);
    this.stopPreview(this.#context.currentTime);
    const startAt = Math.max(when, this.#context.currentTime);
    if (kind === "accompaniment" || kind === "together") {
      this.#startTimelineAccompaniment(startAt, 0, this.#previewSources, durationBeats);
    }
    if (kind === "solo" || kind === "together") {
      const actions = this.#prepared.actions.actions;
      const firstBeat = actions[0]?.expectedBeat ?? 0;
      const previewNotes = actions
        .flatMap((action) => action.notes.map((note) => ({ action, note })))
        .filter(({ action, note }) => action.expectedBeat + note.offsetBeats - firstBeat <= durationBeats)
        .slice(0, 12);
      for (const { action, note } of previewNotes) {
        this.#startPreviewSolo(note, startAt + (action.expectedBeat + note.offsetBeats - firstBeat) * (60 / this.#prepared.options.tempo.tempoBpm));
      }
    }
    this.#diagnostics?.record("preview_start", {
      kind,
      scheduled_sources: this.#previewSources.size,
      separate_transport: true,
    });
    return Object.freeze({ kind, scheduledSources: this.#previewSources.size, durationBeats });
  }

  #previewAstra(kind, when) {
    if (!["reference", "solo", "accompaniment", "together"].includes(kind)) throw new Error(`unknown preview kind ${kind}`);
    this.stopPreview(this.#context.currentTime);
    const startAt = Math.max(when, this.#context.currentTime);
    const preview = this.#prepared.handoff.preview;
    const authoredSourceOffset = this.#prepared.tempoMap.sourceSecondsAtBeat(preview.startBeat);
    const authoredDurationSeconds = this.#prepared.tempoMap.sourceDurationSeconds(preview.startBeat, preview.startBeat + preview.durationBeats);
    const sourceOffset = authoredSourceOffset / this.#prepared.tempoScale;
    const durationSeconds = authoredDurationSeconds / this.#prepared.tempoScale;
    if (kind === "reference") this.#startAstraPreviewSource("reference", startAt, sourceOffset, durationSeconds, this.#graph.soloDryBus);
    if (kind === "solo" || kind === "together") this.#startAstraPreviewSource("player-role-reference", startAt, sourceOffset, durationSeconds, this.#graph.soloDryBus);
    if (kind === "accompaniment" || kind === "together") this.#startAstraPreviewSource("backing", startAt, sourceOffset, durationSeconds, this.#graph.accompanimentBus);
    this.#diagnostics?.record("preview_start", {
      kind,
      scheduled_sources: this.#previewSources.size,
      separate_transport: true,
      aligned_source_offset_s: sourceOffset,
      authored_source_offset_s: authoredSourceOffset,
      tempo_scale: this.#prepared.tempoScale,
      playback_rate: 1,
    });
    return Object.freeze({ kind, scheduledSources: this.#previewSources.size, durationBeats: preview.durationBeats });
  }

  #startAstraPreviewSource(assetId, when, sourceOffset, durationSeconds, destination) {
    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#prepared.audioBuffers.get(assetId);
    gain.gain.value = 1;
    source.connect(gain).connect(destination);
    const voice = { source, gain, released: false };
    this.#previewSources.add(voice);
    source.onended = () => this.#previewSources.delete(voice);
    source.start(when, sourceOffset, durationSeconds);
  }

  stopPreview(when = this.#context?.currentTime ?? 0) {
    if (!this.#context || this.#previewSources.size === 0) return;
    const stopAt = Math.max(when, this.#context.currentTime);
    for (const voice of this.#previewSources) releaseVoice(voice, stopAt, 0.04);
    this.#previewSources.clear();
    this.#diagnostics?.record("preview_stop", { separate_transport: true });
  }

  #startPreviewSolo(note, when) {
    const role = note.articulation === "hold"
      ? this.#prepared.options.timbre.holdRole
      : this.#prepared.options.timbre.shortRole;
    const sample = selectNearestSample(this.#prepared.instruments.roles[role], note.midi);
    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#prepared.sampleBuffers.get(sample.assetPath);
    source.playbackRate.value = playbackRateForMidi(note.midi, sample.rootMidi);
    gain.gain.value = note.velocity ?? 1;
    source.connect(gain);
    gain.connect(this.#graph.soloDryBus);
    gain.connect(this.#graph.wetSend);
    const voice = { source, gain, released: false };
    this.#previewSources.add(voice);
    source.onended = () => this.#previewSources.delete(voice);
    source.start(when);
    scheduleNaturalEnd(
      source,
      gain,
      when + note.durationBeats * (60 / this.#prepared.options.tempo.tempoBpm),
      this.#prepared.options.release.gainRampSeconds,
    );
  }

  #applyPreparedGains(when) {
    const base = this.#prepared.baseGains;
    applyOutputGains(this.#graph, {
      master: base.masterGain * this.#mix.master,
      accompaniment: base.accompanimentBusGain * this.#mix.accompaniment,
      solo: base.soloBusGain * this.#mix.solo,
      spatialFx: this.#spatialFx,
      effectsLevel: this.#effectsLevel,
      when,
    });
  }

  async #fetchBytes(url, expectedSha256, kind) {
    return retryWithTimeout(
      (attempt) => this.#fetchBytesOnce(url, expectedSha256, kind, attempt),
      {
        resource: { id: url },
        policy: this.#preparationPolicy,
        onAttempt: (event) => this.#diagnostics?.record(`preparation_${event.phase}`, event),
      },
    );
  }

  async #fetchBytesOnce(url, expectedSha256, kind, { signal = undefined, attempt = 1, maxAttempts = 1 } = {}) {
    this.#diagnostics?.record("resource_request_start", { resource_id: url, kind, attempt, max_attempts: maxAttempts });
    const response = await this.#fetch(url, { cache: "no-store", signal });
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
    if (this.#accompaniment.mode === "event-timeline") {
      const stopAt = Math.max(when, this.#context.currentTime);
      for (const voice of this.#accompaniment.voices) releaseVoice(voice, stopAt, 0.04);
      this.#accompaniment.voices.clear();
      this.#accompaniment = null;
      return;
    }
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
    if (this.#prepared.mode?.startsWith("astra-")) return;
    if (this.#prepared.mode === "event-timeline") {
      if (!profile.sampleRole) return;
      const sample = selectNearestSample(this.#prepared.instruments.roles[profile.sampleRole], midi);
      const source = this.#context.createBufferSource();
      const gain = this.#context.createGain();
      source.buffer = this.#prepared.sampleBuffers.get(sample.assetPath);
      source.playbackRate.value = playbackRateForMidi(midi, sample.rootMidi);
      gain.gain.value = 1;
      source.connect(gain);
      gain.connect(this.#graph.soloDryBus);
      gain.connect(this.#graph.wetSend);
      const tail = { source, gain };
      this.#releaseTails.add(tail);
      source.onended = () => this.#releaseTails.delete(tail);
      source.start(when);
      return;
    }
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
  const graph = {
    master,
    accompanimentBus,
    soloDryBus,
    wetSend,
    wetReturn,
    baseSoloGain: SOLO_DRY_BUS_GAIN,
  };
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

function setSpatialMix(graph, enabled, when, effectsLevel = 1) {
  setLinearGain(graph.soloDryBus.gain, enabled ? graph.baseSoloGain * 0.9 : graph.baseSoloGain, when);
  setLinearGain(graph.wetReturn.gain, enabled ? 0.92 * effectsLevel : 0, when);
}

function applyOutputGains(graph, { master, accompaniment, solo, spatialFx, effectsLevel = 1, when }) {
  graph.baseSoloGain = solo;
  setLinearGain(graph.master.gain, master, when);
  setLinearGain(graph.accompanimentBus.gain, accompaniment, when);
  setSpatialMix(graph, spatialFx, when, effectsLevel);
}

function setLinearGain(parameter, value, when) {
  parameter.cancelScheduledValues(when);
  parameter.setValueAtTime(parameter.value, when);
  parameter.linearRampToValueAtTime(value, when + 0.08);
}

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new TypeError(`gain value must be finite`);
  return Math.min(max, Math.max(min, number));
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

function scheduleNaturalEnd(source, gain, when, releaseSeconds) {
  gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + releaseSeconds);
  try {
    source.stop(when + releaseSeconds + 0.02);
  } catch {
    // Short samples can end before the declared musical duration.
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
