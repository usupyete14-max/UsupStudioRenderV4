import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeBeatsFromLowpassSamples,
  applyLowpassFilterFallback,
} from './beatDetector';

function synthesizeKickTrack(params: {
  sampleRate: number;
  durationSec: number;
  bpm: number;
}): Float32Array {
  const { sampleRate, durationSec, bpm } = params;
  const total = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(total);
  const beatPeriodSec = 60 / bpm;

  for (let tBeat = 0.2; tBeat < durationSec - 0.1; tBeat += beatPeriodSec) {
    const startIdx = Math.floor(tBeat * sampleRate);
    const kickLen = Math.floor(0.14 * sampleRate);
    for (let i = 0; i < kickLen && startIdx + i < total; i++) {
      const dt = i / sampleRate;
      const freq = 95 * Math.exp(-dt * 12) + 45;
      const env = Math.exp(-dt * 20);
      out[startIdx + i] += Math.sin(2 * Math.PI * freq * dt) * env * 0.9;
    }
  }
  return out;
}

test('analyzeBeatsFromLowpassSamples detects 120 BPM kick pulse and beat timestamps', () => {
  const sr = 4000;
  const raw = synthesizeKickTrack({ sampleRate: sr, durationSec: 8, bpm: 120 });
  const filtered = applyLowpassFilterFallback(raw, sr, 150);
  const res = analyzeBeatsFromLowpassSamples(filtered, sr);

  assert.ok(res.bpm >= 114 && res.bpm <= 126, `expected ~120 BPM, got ${res.bpm}`);
  assert.ok(res.beats.length >= 10, `expected >= 10 beats, got ${res.beats.length}`);
  // Beats must be strictly sorted ascending and non-negative
  for (let i = 1; i < res.beats.length; i++) {
    assert.ok(res.beats[i] > res.beats[i - 1]);
  }
});

test('analyzeBeatsFromLowpassSamples returns empty safely on silence', () => {
  const silent = new Float32Array(4000 * 3);
  const res = analyzeBeatsFromLowpassSamples(silent, 4000);
  assert.equal(res.bpm, 0);
  assert.deepEqual(res.beats, []);
});
