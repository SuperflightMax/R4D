import assert from "node:assert/strict";
import test from "node:test";

import { stretchPcmChannels, tempoScaleKey } from "../src/core/pitch-preserving-stretch.js";

test("granular overlap-add changes duration while preserving the local sine pitch", () => {
  const sampleRate = 16_000;
  const frequency = 440;
  const input = new Float32Array(sampleRate);
  for (let index = 0; index < input.length; index += 1) input[index] = Math.sin((2 * Math.PI * frequency * index) / sampleRate);

  for (const scale of [0.8, 1.2]) {
    const [output] = stretchPcmChannels([input], scale, { grainSize: 1024, synthesisHop: 256 });
    assert.ok(Math.abs(output.length - input.length / scale) <= 1);
    const measured = estimateFrequency(output, sampleRate, 0.2, 0.7);
    assert.ok(Math.abs(measured - frequency) < 12, `scale ${scale} measured ${measured} Hz`);
  }
  assert.equal(tempoScaleKey(1.20000001), "1.2");
});

function estimateFrequency(samples, sampleRate, fromShare, toShare) {
  const start = Math.floor(samples.length * fromShare);
  const end = Math.floor(samples.length * toShare);
  let crossings = 0;
  for (let index = start + 1; index < end; index += 1) {
    if (samples[index - 1] <= 0 && samples[index] > 0) crossings += 1;
  }
  return crossings / ((end - start) / sampleRate);
}
