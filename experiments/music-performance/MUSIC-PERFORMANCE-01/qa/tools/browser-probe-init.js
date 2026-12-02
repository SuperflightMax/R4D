(() => {
  if (window.__musicQaProbe) throw new Error("music QA probe is already installed");

  const qa = {
    schema: "musicqa.browser-probe.v1",
    events: [],
    routes: [],
    captures: new Map(),
    sourceByGain: new WeakMap(),
    autoLabel: "hands-off",
    context: null,
    mixDest: null,
    soloDest: null,
    accompanimentDest: null,
    accompanimentDuration: null,
    soloAnalyser: null,
    soloSignalActive: false,
  };

  const stamp = (type, data = {}) =>
    qa.events.push({
      type,
      perfMs: performance.now(),
      audioS: qa.context?.currentTime ?? null,
      ...data,
    });

  const startCapture = (label) => {
    if (!qa.context || !qa.mixDest) throw new Error("AudioContext probe not initialized");
    if (qa.captures.has(label)) throw new Error(`duplicate capture label ${label}`);
    const tracks = {};
    for (const [name, destination] of [
      ["mix", qa.mixDest],
      ["solo", qa.soloDest],
      ["accompaniment", qa.accompanimentDest],
    ]) {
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
    stamp("capture-start", { label });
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
    stamp("capture-stop", { label, sizes });
    return sizes;
  };

  const downloadCapture = (label, trackName) => {
    const track = qa.captures.get(label)?.[trackName];
    if (!track?.blob) throw new Error(`capture not stopped: ${label}/${trackName}`);
    const anchor = document.createElement("a");
    anchor.download = `${label}-${trackName}.webm`;
    anchor.href = URL.createObjectURL(track.blob);
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
  };

  qa.startCapture = startCapture;
  qa.stopCapture = stopCapture;
  qa.downloadCapture = downloadCapture;
  window.__musicQaProbe = qa;

  for (const type of ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"]) {
    document.addEventListener(
      type,
      (event) =>
        stamp(type, {
          pointerId: event.pointerId,
          pointerType: event.pointerType,
          isTrusted: event.isTrusted,
          noteId: event.target?.closest?.(".note-tile")?.dataset?.noteId ?? null,
          targetClass: event.target?.className ?? null,
        }),
      true,
    );
  }

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const url = String(args[0]?.url ?? args[0]);
    stamp("fetch-start", { url });
    const response = await originalFetch(...args);
    stamp("fetch-end", { url, status: response.status });
    return response;
  };

  const originalConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function connect(destination, ...args) {
    const result = originalConnect.call(this, destination, ...args);
    if (this instanceof AudioBufferSourceNode && destination instanceof GainNode) {
      qa.sourceByGain.set(destination, this);
    }
    if (qa.context && destination === qa.context.destination && qa.mixDest) {
      originalConnect.call(this, qa.mixDest);
      const source = qa.sourceByGain.get(this);
      const duration = source?.buffer?.duration ?? null;
      if (qa.accompanimentDuration === null && duration !== null) qa.accompanimentDuration = duration;
      const kind =
        duration !== null && Math.abs(duration - qa.accompanimentDuration) < 0.000_001
          ? "accompaniment"
          : "solo";
      if (kind === "solo") originalConnect.call(this, qa.soloDest);
      else originalConnect.call(this, qa.accompanimentDest);
      if (kind === "solo" && qa.soloAnalyser) originalConnect.call(this, qa.soloAnalyser);
      const route = { kind, duration, audioS: qa.context.currentTime };
      qa.routes.push(route);
      stamp("route-destination", route);
    }
    return result;
  };

  const originalStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function start(when = 0, ...args) {
    stamp("buffer-source-start", {
      when,
      duration: this.buffer?.duration ?? null,
      loop: this.loop,
      playbackRate: this.playbackRate.value,
    });
    return originalStart.call(this, when, ...args);
  };

  const originalStop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.stop = function stop(when = 0) {
    stamp("buffer-source-stop", { when, duration: this.buffer?.duration ?? null });
    return originalStop.call(this, when);
  };

  const originalRamp = AudioParam.prototype.exponentialRampToValueAtTime;
  AudioParam.prototype.exponentialRampToValueAtTime = function exponentialRampToValueAtTime(value, endTime) {
    stamp("audio-param-exponential-ramp", { value, endTime });
    return originalRamp.call(this, value, endTime);
  };

  const OriginalAudioContext = window.AudioContext;
  window.AudioContext = class QaAudioContext extends OriginalAudioContext {
    constructor(...args) {
      super(...args);
      qa.context = this;
      qa.mixDest = this.createMediaStreamDestination();
      qa.soloDest = this.createMediaStreamDestination();
      qa.accompanimentDest = this.createMediaStreamDestination();
      qa.soloAnalyser = this.createAnalyser();
      qa.soloAnalyser.fftSize = 256;
      const analyserSink = this.createGain();
      analyserSink.gain.value = 0;
      originalConnect.call(qa.soloAnalyser, analyserSink);
      originalConnect.call(analyserSink, this.destination);
      const analyserFrame = new Float32Array(qa.soloAnalyser.fftSize);
      let quietPolls = 0;
      setInterval(() => {
        qa.soloAnalyser.getFloatTimeDomainData(analyserFrame);
        let peak = 0;
        for (const value of analyserFrame) peak = Math.max(peak, Math.abs(value));
        if (peak >= 0.0001) {
          quietPolls = 0;
          if (!qa.soloSignalActive) {
            qa.soloSignalActive = true;
            stamp("solo-signal-onset", { peak });
          }
        } else if (qa.soloSignalActive && ++quietPolls >= 3) {
          qa.soloSignalActive = false;
          quietPolls = 0;
          stamp("solo-signal-ended", { peak });
        }
      }, 2);
      const originalDecode = this.decodeAudioData.bind(this);
      this.decodeAudioData = async (...decodeArgs) => {
        stamp("decode-start", { bytes: decodeArgs[0]?.byteLength ?? null });
        const buffer = await originalDecode(...decodeArgs);
        stamp("decode-end", {
          duration: buffer.duration,
          channels: buffer.numberOfChannels,
          sampleRate: buffer.sampleRate,
        });
        return buffer;
      };
      stamp("audio-context-created", { sampleRate: this.sampleRate, state: this.state });
      if (qa.autoLabel) startCapture(qa.autoLabel);
    }
  };
  window.webkitAudioContext = window.AudioContext;
  stamp("probe-installed");
})();
