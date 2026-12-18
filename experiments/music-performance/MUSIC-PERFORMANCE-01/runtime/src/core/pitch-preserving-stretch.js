const DEFAULT_GRAIN_SIZE = 2048;
const DEFAULT_SYNTHESIS_HOP = 512;
const EPSILON = 1e-8;

export function stretchPcmChannels(channels, tempoScale, {
  grainSize = DEFAULT_GRAIN_SIZE,
  synthesisHop = DEFAULT_SYNTHESIS_HOP,
  searchRadius = Math.min(128, synthesisHop),
} = {}) {
  if (!Array.isArray(channels) || channels.length === 0) throw new TypeError("stretch requires audio channels");
  if (!Number.isFinite(tempoScale) || tempoScale <= 0) throw new RangeError("tempo scale must be positive");
  if (!Number.isInteger(grainSize) || grainSize < 128) throw new RangeError("grain size must be an integer >= 128");
  if (!Number.isInteger(synthesisHop) || synthesisHop <= 0 || synthesisHop > grainSize / 2) {
    throw new RangeError("synthesis hop must be an integer inside the overlap window");
  }
  if (!Number.isInteger(searchRadius) || searchRadius < 0) throw new RangeError("search radius must be a non-negative integer");
  const inputLength = channels[0]?.length ?? 0;
  if (inputLength === 0 || channels.some((channel) => !(channel instanceof Float32Array) || channel.length !== inputLength)) {
    throw new TypeError("stretch channels must be equally sized Float32Array values");
  }
  if (Math.abs(tempoScale - 1) < 1e-9) return Object.freeze(channels.map((channel) => new Float32Array(channel)));

  const outputLength = Math.max(1, Math.round(inputLength / tempoScale));
  const outputs = channels.map(() => new Float32Array(outputLength));
  const normalization = new Float32Array(outputLength);
  const window = hannWindow(grainSize);
  for (let outputStart = 0, grainIndex = 0; outputStart < outputLength; outputStart += synthesisHop, grainIndex += 1) {
    const expectedAnalysisStart = Math.round(outputStart * tempoScale);
    const analysisStart = grainIndex === 0
      ? 0
      : bestAlignedStart(channels[0], outputs[0], normalization, outputStart, expectedAnalysisStart, {
        grainSize,
        synthesisHop,
        searchRadius,
      });
    for (let grainOffset = 0; grainOffset < grainSize; grainOffset += 1) {
      const outputIndex = outputStart + grainOffset;
      if (outputIndex >= outputLength) break;
      const sourceIndex = analysisStart + grainOffset;
      if (sourceIndex >= inputLength - 1) break;
      const weight = window[grainOffset];
      normalization[outputIndex] += weight;
      const left = Math.floor(sourceIndex);
      const fraction = sourceIndex - left;
      for (let channelIndex = 0; channelIndex < channels.length; channelIndex += 1) {
        const channel = channels[channelIndex];
        const sample = channel[left] + (channel[left + 1] - channel[left]) * fraction;
        outputs[channelIndex][outputIndex] += sample * weight;
      }
    }
  }

  for (let index = 0; index < outputLength; index += 1) {
    const weight = normalization[index];
    if (weight > EPSILON) {
      for (const output of outputs) output[index] /= weight;
      continue;
    }
    const fallbackIndex = Math.min(inputLength - 1, Math.max(0, Math.round(index * tempoScale)));
    for (let channelIndex = 0; channelIndex < channels.length; channelIndex += 1) {
      outputs[channelIndex][index] = channels[channelIndex][fallbackIndex];
    }
  }
  return Object.freeze(outputs);
}

function bestAlignedStart(input, output, normalization, outputStart, expectedStart, {
  grainSize,
  synthesisHop,
  searchRadius,
}) {
  const overlap = Math.min(grainSize - synthesisHop, outputStart, output.length - outputStart, input.length - 2);
  const minStart = Math.max(0, expectedStart - searchRadius);
  const maxStart = Math.min(input.length - 2, expectedStart + searchRadius);
  if (overlap <= 0 || minStart >= maxStart) return Math.min(input.length - 2, Math.max(0, expectedStart));
  let bestStart = minStart;
  let bestScore = Number.NEGATIVE_INFINITY;
  const stride = 16;
  const candidateStep = 4;
  for (let candidate = minStart; candidate <= maxStart; candidate += candidateStep) {
    const comparable = Math.min(overlap, input.length - candidate - 1);
    let dot = 0;
    let inputEnergy = 0;
    let outputEnergy = 0;
    for (let offset = 0; offset < comparable; offset += stride) {
      const weight = normalization[outputStart + offset];
      if (weight <= EPSILON) continue;
      const existing = output[outputStart + offset] / weight;
      const incoming = input[candidate + offset];
      dot += existing * incoming;
      inputEnergy += incoming * incoming;
      outputEnergy += existing * existing;
    }
    const score = dot / Math.sqrt(Math.max(EPSILON, inputEnergy * outputEnergy));
    if (score > bestScore) {
      bestScore = score;
      bestStart = candidate;
    }
  }
  return bestStart;
}

export function stretchAudioBuffer(context, buffer, tempoScale, options = {}) {
  if (!context || typeof context.createBuffer !== "function") throw new TypeError("AudioContext.createBuffer is required");
  if (!buffer || typeof buffer.getChannelData !== "function") throw new TypeError("decoded AudioBuffer is required");
  if (Math.abs(tempoScale - 1) < 1e-9) return buffer;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
  const stretched = stretchPcmChannels(channels, tempoScale, options);
  const output = context.createBuffer(stretched.length, stretched[0].length, buffer.sampleRate);
  for (let index = 0; index < stretched.length; index += 1) output.copyToChannel(stretched[index], index);
  return output;
}

export function tempoScaleKey(value) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError("tempo scale must be positive");
  return Number(value.toFixed(6)).toString();
}

function hannWindow(length) {
  const result = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    result[index] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (index + 0.5)) / length);
  }
  return result;
}
