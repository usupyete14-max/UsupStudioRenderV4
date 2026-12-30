import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSnapTargets,
  clampClipStart,
  computeClipBarGeometry,
  computeFitPxPerSecond,
  computeRulerTicks,
  computeWaveformPeaks,
  formatRulerTime,
  formatTimelineTimecode,
  pixelsToSeconds,
  secondsToPixels,
  snapSecondsToTargets,
} from './timelineMath';

describe('timelineMath', () => {
  it('converts between seconds and pixels safely and clamps start positions', () => {
    assert.equal(secondsToPixels(2.5, 80), 200);
    assert.equal(pixelsToSeconds(200, 80), 2.5);
    assert.equal(clampClipStart(-3, 12), 0);
    assert.equal(clampClipStart(18, 12), 12);
    assert.equal(clampClipStart(4.2, 12), 4.2);
  });

  it('formats ruler time and precise timeline timecode with leading zeroes', () => {
    assert.equal(formatRulerTime(0), '00:00');
    assert.equal(formatRulerTime(65), '01:05');
    assert.equal(formatRulerTime(12.4, true), '00:12.4');
    assert.equal(formatTimelineTimecode(61.37), '01:01.37');
  });

  it('generates adaptive major and minor ruler ticks for different zoom scales', () => {
    const tight = computeRulerTicks(30, 18);
    assert.equal(tight[0].seconds, 0);
    assert.equal(tight[0].isMajor, true);
    assert.equal(tight[0].label, '00:00');
    assert.ok(tight.some((t) => t.seconds === 10 && t.isMajor));

    const zoomed = computeRulerTicks(10, 120);
    assert.ok(zoomed.some((t) => t.seconds === 1 && t.isMajor));
    assert.ok(zoomed.some((t) => t.seconds === 0.5 && !t.isMajor));
  });

  it('snaps candidate timestamps to scene starts, playhead, or grid marks inside threshold', () => {
    const targets = buildSnapTargets(12, [0, 3.2, 7.5], 5.4, 1);
    assert.deepEqual(snapSecondsToTargets(3.12, targets, 0.15), {
      seconds: 3.2,
      snappedTo: 3.2,
    });
    assert.deepEqual(snapSecondsToTargets(5.32, targets, 0.12), {
      seconds: 5.4,
      snappedTo: 5.4,
    });
    assert.deepEqual(snapSecondsToTargets(4.42, targets, 0.12), {
      seconds: 4.42,
      snappedTo: null,
    });
  });

  it('computes clip geometry and detects overflow past video end', () => {
    const g = computeClipBarGeometry(8, 6, 10, 50);
    assert.equal(g.leftPx, 400);
    assert.equal(g.widthPx, 100);
    assert.equal(g.endSeconds, 14);
    assert.equal(g.isClippedEnd, true);

    const normal = computeClipBarGeometry(1, 2, 10, 50);
    assert.equal(normal.isClippedEnd, false);
    assert.equal(normal.widthPx, 100);
  });

  it('computes normalized waveform peak bars from mono PCM samples', () => {
    const samples = new Float32Array([0, 0.5, -0.25, 0, 0.25, -1, 0, 0]);
    const peaks = computeWaveformPeaks(samples, 4);
    assert.equal(peaks.length, 4);
    assert.equal(peaks[0], 0.5);
    assert.equal(peaks[2], 1);
    assert.ok(peaks[3] >= 0.08);

    const empty = computeWaveformPeaks(new Float32Array(0), 6);
    assert.equal(empty.length, 6);
    assert.ok(empty.every((v) => v > 0));
  });

  it('fits total duration neatly inside viewport width within safe zoom limits', () => {
    const fit = computeFitPxPerSecond(20, 832);
    assert.equal(fit, 40);
    assert.equal(computeFitPxPerSecond(500, 320), 20);
    assert.equal(computeFitPxPerSecond(1, 1000), 240);
  });
});
