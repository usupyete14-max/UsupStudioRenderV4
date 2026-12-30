import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCutPoint,
  buildSegmentsFromCutPoints,
  computeWaveformPeaks,
  detectSilenceCutPoints,
  matchSegmentsToStory,
  mergeSegments,
  moveCutPoint,
  removeCutPoint,
  splitSegment,
} from './audioSplitter.ts';
import type { Story } from '../types/story.ts';

function synthesizeWithPauses(sampleRate: number, parts: Array<{ amp: number; dur: number }>): Float32Array {
  const total = parts.reduce((sum, p) => sum + Math.round(p.dur * sampleRate), 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const part of parts) {
    const len = Math.round(part.dur * sampleRate);
    for (let i = 0; i < len; i++) {
      out[offset + i] = part.amp > 0 ? Math.sin((2 * Math.PI * 300 * i) / sampleRate) * part.amp : 0;
    }
    offset += len;
  }
  return out;
}

test('computeWaveformPeaks normalizes amplitudes into requested bar count', () => {
  const samples = new Float32Array([0, 0.25, -0.5, 0, 1.0, -0.5, 0.25, 0]);
  const peaks = computeWaveformPeaks(samples, 4);
  assert.equal(peaks.length, 4);
  assert.ok(Math.abs(peaks[0] - 0.25) < 1e-6);
  assert.ok(Math.abs(peaks[1] - 0.5) < 1e-6);
  assert.ok(Math.abs(peaks[2] - 1.0) < 1e-6);
  assert.ok(Math.abs(peaks[3] - 0.25) < 1e-6);
});

test('detectSilenceCutPoints finds internal pauses >= minSilenceSeconds and ignores edge silence', () => {
  const sr = 8000;
  const pcm = synthesizeWithPauses(sr, [
    { amp: 0, dur: 0.6 }, // leading silence (ignored)
    { amp: 0.5, dur: 1.0 }, // phrase 1
    { amp: 0, dur: 0.5 }, // internal pause >= 0.35s -> cut around 1.85s
    { amp: 0.5, dur: 1.0 }, // phrase 2
    { amp: 0, dur: 0.2 }, // short pause < 0.35s (ignored)
    { amp: 0.5, dur: 1.0 }, // phrase 3
    { amp: 0, dur: 0.6 }, // trailing silence (ignored)
  ]);

  const cuts = detectSilenceCutPoints(pcm, sr, { sensitivity: 50, minSilenceSeconds: 0.35 });
  assert.equal(cuts.length, 1);
  assert.ok(cuts[0] > 1.65 && cuts[0] < 2.05, `Expected cut near 1.85s, got ${cuts[0]}`);

  // Lowering minSilenceSeconds detects the shorter 0.2s pause too
  const cutsShort = detectSilenceCutPoints(pcm, sr, { sensitivity: 50, minSilenceSeconds: 0.15 });
  assert.equal(cutsShort.length, 2);
});

test('move, add, remove, merge, and split cut point helpers enforce ordering and bounds', () => {
  const duration = 6.0;
  let cuts = [2.0, 4.0];

  cuts = moveCutPoint(cuts, 0, 5.0, duration);
  assert.ok(cuts[0] < cuts[1], 'Cut 0 must stay before Cut 1');

  cuts = addCutPoint(cuts, 1.0, duration);
  assert.equal(cuts.length, 3);
  assert.equal(cuts[0], 1.0);

  cuts = mergeSegments(cuts, 0);
  assert.equal(cuts.length, 2);

  cuts = splitSegment([2.0], 0, duration);
  assert.equal(cuts.length, 2);
  assert.equal(cuts[0], 1.0);

  cuts = removeCutPoint(cuts, 1);
  assert.deepEqual(cuts, [1.0]);
});

test('matchSegmentsToStory keeps intro/outro card durations fixed and inserts silence placements', () => {
  const story: Story = {
    ukuran: [720, 1280],
    fps: 24,
    judul: 'Uji',
    shots: [
      { angle: 'drone', durasi: 2.5, kartu: 'intro' },
      { angle: 'hero_rendah', durasi: 3.0, label: 'Satu' },
      { angle: 'makro', durasi: 2.5, label: 'Dua' },
      { angle: 'naik', durasi: 2.0, kartu: 'outro' },
    ],
  };

  const segments = buildSegmentsFromCutPoints([1.8], 4.2);
  const match = matchSegmentsToStory(story, segments);

  assert.equal(match.isMatched, true);
  assert.deepEqual(match.cardShotIndices, [0, 3]);
  assert.deepEqual(match.targetShotIndices, [1, 2]);
  assert.equal(match.updatedStory.shots[0].durasi, 2.5);
  assert.equal(match.updatedStory.shots[1].durasi, 1.8);
  assert.equal(match.updatedStory.shots[2].durasi, 2.4);
  assert.equal(match.updatedStory.shots[3].durasi, 2.0);
  assert.equal(match.placements[0].kind, 'silence');
  assert.equal(match.placements[1].kind, 'segment');
  assert.equal(match.placements[2].kind, 'segment');
  assert.equal(match.placements[3].kind, 'silence');
  assert.equal(match.placements[1].start, 2.5);
  assert.equal(match.placements[2].start, 4.3);
  assert.equal(match.placements[3].start, 6.7);
  assert.equal(match.totalDurationSeconds, 8.7);
});
