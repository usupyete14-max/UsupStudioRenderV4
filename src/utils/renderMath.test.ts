import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOutputFileName,
  computeEffectivePreviewFps,
  computeMinPreviewIntervalMs,
  computePlaybackFrame,
  computePreviewDimensions,
  computeRenderProgress,
  computeVideoBitrate,
  formatBytes,
  formatRemainingTime,
} from './renderMath';

test('computePlaybackFrame computes real-time frame and skips lagged frames', () => {
  assert.equal(computePlaybackFrame(0, 24, 100), 0);
  // 250ms at 24fps = frame 6 (skips frames 1..5 if stalled)
  assert.equal(computePlaybackFrame(250, 24, 100), 6);
  // Loops cleanly past totalFrames
  assert.equal(computePlaybackFrame(5000, 24, 100, true), 20);
  // Clamps when loop is disabled
  assert.equal(computePlaybackFrame(5000, 24, 100, false), 99);
});

test('computePreviewDimensions scales cleanly across Penuh, 360p, 180p, 144p, and 90p presets', () => {
  assert.deepEqual(computePreviewDimensions(720, 1280, 'full'), [720, 1280]);
  assert.deepEqual(computePreviewDimensions(720, 1280, '360p'), [360, 640]);
  assert.deepEqual(computePreviewDimensions(720, 1280, '180p'), [180, 320]);
  assert.deepEqual(computePreviewDimensions(720, 1280, '144p'), [144, 256]);
  assert.deepEqual(computePreviewDimensions(720, 1280, '90p'), [90, 160]);
  assert.deepEqual(computePreviewDimensions(1080, 1920, '90p'), [90, 160]);
  assert.deepEqual(computePreviewDimensions(240, 426, '360p'), [240, 426]);
});

test('computeEffectivePreviewFps and computeMinPreviewIntervalMs cap preview draw rate safely', () => {
  assert.equal(computeEffectivePreviewFps(24, 'native'), 24);
  assert.equal(computeEffectivePreviewFps(24, 12), 12);
  assert.equal(computeEffectivePreviewFps(24, 6), 6);
  assert.equal(computeEffectivePreviewFps(4, 12), 4);
  assert.equal(computeMinPreviewIntervalMs(24, 'native'), 0);
  assert.equal(computeMinPreviewIntervalMs(4, 12), 0);
  assert.ok(Math.abs(computeMinPreviewIntervalMs(24, 6) - 1000 / 6) < 1e-6);
});

test('computeVideoBitrate stays inside mobile-safe H.264 bounds', () => {
  assert.equal(computeVideoBitrate(360, 640, 15), 1_000_000);
  const hd = computeVideoBitrate(720, 1280, 24);
  assert.ok(hd >= 2_000_000 && hd <= 4_000_000);
  assert.equal(computeVideoBitrate(2160, 3840, 60), 12_000_000);
});

test('computeRenderProgress and formatRemainingTime calculate ETA accurately', () => {
  const start = computeRenderProgress(0, 100, 0);
  assert.equal(start.percent, 0);
  assert.equal(start.etaSeconds, null);
  assert.equal(formatRemainingTime(start.etaSeconds), 'Menghitung...');

  const mid = computeRenderProgress(25, 100, 5000);
  assert.equal(mid.percent, 25);
  assert.equal(mid.etaSeconds, 15);
  assert.equal(formatRemainingTime(mid.etaSeconds), '15 dtk');
  assert.equal(formatRemainingTime(75), '1 mnt 15 dtk');

  const done = computeRenderProgress(100, 100, 20000);
  assert.equal(done.percent, 100);
  assert.equal(done.etaSeconds, 0);
  assert.equal(formatRemainingTime(done.etaSeconds), 'Selesai');
});

test('formatBytes and buildOutputFileName format cleanly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');

  assert.equal(
    buildOutputFileName({ fps: 24, part: 1, judul: 'Kumbang Penjaga Sawah!', shots: [] }),
    'kumbang-penjaga-sawah-part-1.mp4',
  );
  assert.equal(buildOutputFileName({ fps: 24, shots: [] }), 'animasi-cerita.mp4');
});
