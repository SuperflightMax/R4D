(() => {
  if (window.__MPQACapture) throw new Error("MPQA capture probe is already installed");

  const qa = {
    schema: "mpqa.browser-capture.v2",
    events: [],
    captures: new Map(),
    context: null,
    autoLabel: null,
    incoming: new WeakMap(),
    sourceIds: new WeakMap(),
    sourceCounter: 0,
    graph: null,
    destinations: null,
    analysers: null,
    peaks: { mix: 0, accompaniment: 0, soloDry: 0, wet: 0 },
  };

  const stamp = (event, data = {}) =>
    qa.events.push({
      event,
      perf_ms: performance.now(),
      audio_s: qa.context?.currentTime ?? null,
      ...data,
    });

  const sourceId = (source) => {
    if (!qa.sourceIds.has(source)) qa.sourceIds.set(source, `source-${++qa.sourceCounter}`);
    return qa.sourceIds.get(source);
  };

  const startCapture = (label) => {
    if (!qa.destinations) throw new Error("AudioContext has not been created");
    if (qa.captures.has(label)) throw new Error(`duplicate capture label ${label}`);
    const tracks = {};
    for (const [name, destination] of Object.entries(qa.destinations)) {
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const chunks = [];
      const recorder = new MediaRecorder(destination.stream, { mimeType });
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.start(100);
      tracks[name] = { recorder, chunks, mimeType, blob: null };
    }
    qa.captures.set(label, tracks);
    stamp("capture_start", { label });
  };

  const stopCapture = async (label) => {
    const tracks = qa.captures.get(label);
    if (!tracks) throw new Error(`unknown capture ${label}`);
    await Promise.all(
      Object.values(tracks).map(
        (track) =>
          new Promise((resolve) => {
            if (track.recorder.state === "inactive") return resolve();
            track.recorder.addEventListener("stop", resolve, { once: true });
            track.recorder.stop();
          }),
      ),
    );
    for (const track of Object.values(tracks)) {
      track.blob = new Blob(track.chunks, { type: track.mimeType });
    }
    const sizes = Object.fromEntries(Object.entries(tracks).map(([name, track]) => [name, track.blob.size]));
    stamp("capture_stop", { label, sizes, peaks: { ...qa.peaks } });
    return sizes;
  };

  const downloadCapture = (label, trackName) => {
    const track = qa.captures.get(label)?.[trackName];
    if (!track?.blob) throw new Error(`capture not stopped: ${label}/${trackName}`);
    downloadBlob(track.blob, `${label}-${trackName}.webm`);
  };

  const downloadTrace = (filename = "browser-probe.json") => {
    const payload = JSON.stringify(
      {
        schema: qa.schema,
        events: qa.events,
        peaks: qa.peaks,
        graph: qa.graph,
      },
      null,
      2,
    );
    downloadBlob(new Blob([payload], { type: "application/json" }), filename);
  };

  function downloadBlob(blob, filename) {
    const anchor = document.createElement("a");
    const url = URL.createObjectURL(blob);
    anchor.href = url;
    anchor.download = filename;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  Object.assign(qa, { startCapture, stopCapture, downloadCapture, downloadTrace });
  window.__MPQACapture = qa;

  for (const type of ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"]) {
    document.addEventListener(
      type,
      (event) =>
        stamp(type, {
          pointer_id: event.pointerId,
          pointer_type: event.pointerType,
          trusted: event.isTrusted,
          note_id: event.target?.closest?.(".note-tile")?.dataset?.noteId ?? null,
          target: event.target?.id || event.target?.className || event.target?.tagName || null,
        }),
      true,
    );
  }

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const url = String(args[0]?.url ?? args[0]);
    stamp("fetch_start", { url });
    const response = await originalFetch(...args);
    stamp("fetch_end", { url, status: response.status });
    return response;
  };

  const originalConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function connect(destination, ...args) {
    const result = originalConnect.call(this, destination, ...args);
    if (destination instanceof AudioNode) {
      const incoming = qa.incoming.get(destination) ?? [];
      incoming.push(this);
      qa.incoming.set(destination, incoming);
    }
    if (qa.context && destination === qa.context.destination && !qa.graph) {
      const parents = qa.incoming.get(this) ?? [];
      if (parents.length === 3) {
        const [accompanimentBus, soloDryBus, wetReturn] = parents;
        qa.graph = {
          detected: true,
          master_inputs: parents.length,
          detected_at_audio_s: qa.context.currentTime,
        };
        originalConnect.call(this, qa.destinations.mix);
        originalConnect.call(accompanimentBus, qa.destinations.accompaniment);
        originalConnect.call(soloDryBus, qa.destinations.soloDry);
        originalConnect.call(wetReturn, qa.destinations.wet);
        for (const [name, node] of [
          ["mix", this],
          ["accompaniment", accompanimentBus],
          ["soloDry", soloDryBus],
          ["wet", wetReturn],
        ]) {
          originalConnect.call(node, qa.analysers[name]);
        }
        stamp("output_graph_detected", qa.graph);
      } else {
        stamp("output_graph_unexpected", { master_inputs: parents.length });
      }
    }
    return result;
  };

  const originalStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function start(when = 0, ...args) {
    stamp("buffer_source_start", {
      source_id: sourceId(this),
      when,
      duration_s: this.buffer?.duration ?? null,
      loop: this.loop,
      playback_rate: this.playbackRate.value,
    });
    return originalStart.call(this, when, ...args);
  };

  const originalStop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.stop = function stop(when = 0) {
    stamp("buffer_source_stop", {
      source_id: sourceId(this),
      when,
      duration_s: this.buffer?.duration ?? null,
    });
    return originalStop.call(this, when);
  };

  const originalRamp = AudioParam.prototype.exponentialRampToValueAtTime;
  AudioParam.prototype.exponentialRampToValueAtTime = function exponentialRampToValueAtTime(value, endTime) {
    stamp("gain_exponential_ramp", { value, end_time_s: endTime });
    return originalRamp.call(this, value, endTime);
  };

  const OriginalAudioContext = window.AudioContext;
  window.AudioContext = class QaAudioContext extends OriginalAudioContext {
    constructor(...args) {
      super(...args);
      qa.context = this;
      qa.destinations = {
        mix: this.createMediaStreamDestination(),
        accompaniment: this.createMediaStreamDestination(),
        soloDry: this.createMediaStreamDestination(),
        wet: this.createMediaStreamDestination(),
      };
      qa.analysers = {};
      for (const name of Object.keys(qa.destinations)) {
        const analyser = this.createAnalyser();
        analyser.fftSize = 256;
        const sink = this.createGain();
        sink.gain.value = 0;
        originalConnect.call(analyser, sink);
        originalConnect.call(sink, this.destination);
        qa.analysers[name] = analyser;
      }
      const frames = Object.fromEntries(
        Object.entries(qa.analysers).map(([name, analyser]) => [name, new Float32Array(analyser.fftSize)]),
      );
      let soloSignal = false;
      let quietPolls = 0;
      setInterval(() => {
        for (const [name, analyser] of Object.entries(qa.analysers)) {
          const frame = frames[name];
          analyser.getFloatTimeDomainData(frame);
          let peak = 0;
          for (const value of frame) peak = Math.max(peak, Math.abs(value));
          qa.peaks[name] = Math.max(qa.peaks[name], peak);
          if (name === "soloDry") {
            if (peak >= 0.0001) {
              quietPolls = 0;
              if (!soloSignal) {
                soloSignal = true;
                stamp("solo_signal_onset", { peak });
              }
            } else if (soloSignal && ++quietPolls >= 3) {
              soloSignal = false;
              quietPolls = 0;
              stamp("solo_signal_ended", {});
            }
          }
        }
      }, 2);
      const originalDecode = this.decodeAudioData.bind(this);
      this.decodeAudioData = async (...decodeArgs) => {
        stamp("decode_start", { bytes: decodeArgs[0]?.byteLength ?? null });
        const buffer = await originalDecode(...decodeArgs);
        stamp("decode_end", {
          duration_s: buffer.duration,
          channels: buffer.numberOfChannels,
          sample_rate_hz: buffer.sampleRate,
        });
        return buffer;
      };
      const originalCreateOscillator = this.createOscillator.bind(this);
      this.createOscillator = (...oscillatorArgs) => {
        stamp("oscillator_created", {});
        return originalCreateOscillator(...oscillatorArgs);
      };
      stamp("audio_context_created", { sample_rate_hz: this.sampleRate, state: this.state });
      if (qa.autoLabel) startCapture(qa.autoLabel);
    }
  };
  window.webkitAudioContext = window.AudioContext;
  stamp("probe_installed");
})();
