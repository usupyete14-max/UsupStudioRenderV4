import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStoryTimeline,
  evaluateCapabilities,
  formatTimecode,
  getSafeShotPreviewFrame,
  getShotIndexAtFrame,
} from './engineHelpers';
import { CONTOH_CERITA } from '../data/sampleStory';

test('computeStoryTimeline calculates exact total duration and frame count', () => {
  const tl = computeStoryTimeline(CONTOH_CERITA);
  assert.equal(tl.width, 720);
  assert.equal(tl.height, 1280);
  assert.equal(tl.fps, 24);
  assert.equal(tl.totalSeconds, 13.5);
  assert.equal(tl.totalFrames, 324);
  assert.deepEqual(tl.starts, [0, 2.5, 5.5, 8.5, 11]);
});

test('getShotIndexAtFrame matches engine shot selection boundaries', () => {
  const tl = computeStoryTimeline(CONTOH_CERITA);
  assert.equal(getShotIndexAtFrame(tl, 0), 0);
  assert.equal(getShotIndexAtFrame(tl, 59), 0);
  assert.equal(getShotIndexAtFrame(tl, 60), 1);
  assert.equal(getShotIndexAtFrame(tl, 132), 2);
  assert.equal(getShotIndexAtFrame(tl, 204), 3);
  assert.equal(getShotIndexAtFrame(tl, 264), 4);
  assert.equal(getShotIndexAtFrame(tl, 999), 4);
});

test('getSafeShotPreviewFrame avoids black intro fade-in and outro fade-out', () => {
  const tl = computeStoryTimeline(CONTOH_CERITA);
  const introFrame = getSafeShotPreviewFrame(CONTOH_CERITA, tl, 0);
  assert.ok(introFrame / tl.fps >= 0.9, 'intro showcase frame must be past 0.3s fade-in');
  assert.ok(introFrame / tl.fps < 2.3, 'intro showcase frame must stay inside intro shot');

  const outroFrame = getSafeShotPreviewFrame(CONTOH_CERITA, tl, 4);
  const outroLocalTime = outroFrame / tl.fps - tl.starts[4];
  assert.ok(outroLocalTime >= 1.0, 'outro showcase frame must show text cards');
  assert.ok(outroLocalTime <= 2.1, 'outro showcase frame must be before fade-out');
});

test('formatTimecode formats zero-padded MM:SS.FF strings', () => {
  assert.equal(formatTimecode(0, 24), '00:00.00');
  assert.equal(formatTimecode(24, 24), '00:01.00');
  assert.equal(formatTimecode(24 * 65 + 12, 24), '01:05.12');
});

test('evaluateCapabilities blocks Stage 1 when WebGL2 is unavailable', () => {
  const report = evaluateCapabilities(
    {
      webgl2: false,
      canvas2d: true,
      fontApi: true,
      webCodecsVideo: false,
      webCodecsAudio: false,
    },
    'loaded',
  );
  assert.equal(report.canRunStage1, false);
  assert.equal(report.blockingErrors.length, 1);
  assert.match(report.blockingErrors[0], /WebGL2/);
});

test('evaluateCapabilities allows Stage 1 without WebCodecs and reports font fallback', () => {
  const report = evaluateCapabilities(
    {
      webgl2: true,
      canvas2d: true,
      fontApi: true,
      webCodecsVideo: false,
      webCodecsAudio: false,
    },
    'fallback',
  );
  assert.equal(report.canRunStage1, true);
  assert.equal(report.blockingErrors.length, 0);
  assert.equal(report.warnings.length, 1);
  assert.match(report.warnings[0], /Montserrat 800/);
});
