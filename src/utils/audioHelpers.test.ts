import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampSfxStartSeconds,
  clampVolume,
  compareAudioVideoDuration,
  copySamplesToTargetLength,
  formatDurationSeconds,
  isSupportedAudioFile,
  mixAudioTracksToChannel,
  resampleLinear,
} from './audioHelpers';

test('isSupportedAudioFile accepts mp3, m4a, and wav and rejects others', () => {
  assert.equal(isSupportedAudioFile('narasi.mp3', 'audio/mpeg'), true);
  assert.equal(isSupportedAudioFile('suara.M4A', ''), true);
  assert.equal(isSupportedAudioFile('rekaman.wav', 'audio/wav'), true);
  assert.equal(isSupportedAudioFile('clip', 'audio/x-m4a'), true);
  assert.equal(isSupportedAudioFile('video.mp4', 'video/mp4'), false);
  assert.equal(isSupportedAudioFile('script.txt', 'text/plain'), false);
});

test('compareAudioVideoDuration warns only when difference exceeds 1 second', () => {
  const close = compareAudioVideoDuration(10.8, 10.0);
  assert.equal(close.needsWarning, false);
  assert.equal(close.warningMessage, null);

  const exactOne = compareAudioVideoDuration(11.0, 10.0);
  assert.equal(exactOne.needsWarning, false);

  const longer = compareAudioVideoDuration(13.5, 10.0);
  assert.equal(longer.needsWarning, true);
  assert.equal(longer.relation, 'longer');
  assert.match(longer.warningMessage ?? '', /lebih panjang 3\.5 dtk.*dipotong/);

  const shorter = compareAudioVideoDuration(6.2, 10.0);
  assert.equal(shorter.needsWarning, true);
  assert.equal(shorter.relation, 'shorter');
  assert.match(shorter.warningMessage ?? '', /lebih pendek 3\.8 dtk.*hening/);
});

test('copySamplesToTargetLength trims longer audio and pads shorter audio with silence', () => {
  const src = new Float32Array([0.2, 0.5, -0.3, 0.8]);

  const trimmed = copySamplesToTargetLength(src, 2);
  assert.equal(trimmed.length, 2);
  assert.deepEqual(Array.from(trimmed).map((v) => Number(v.toFixed(2))), [0.2, 0.5]);

  const padded = copySamplesToTargetLength(src, 6);
  assert.equal(padded.length, 6);
  assert.deepEqual(Array.from(padded).map((v) => Number(v.toFixed(2))), [0.2, 0.5, -0.3, 0.8, 0, 0]);
});

test('formatDurationSeconds formats seconds and minutes clearly in Indonesian', () => {
  assert.equal(formatDurationSeconds(0), '0.0 dtk');
  assert.equal(formatDurationSeconds(13.5), '13.5 dtk');
  assert.equal(formatDurationSeconds(72.4), '1 mnt 12.4 dtk');
});

test('clampVolume and clampSfxStartSeconds bound invalid values cleanly', () => {
  assert.equal(clampVolume(-0.2), 0);
  assert.equal(clampVolume(1.5), 1);
  assert.equal(clampVolume(0.65), 0.65);
  assert.equal(clampVolume(Number.NaN), 1);

  assert.equal(clampSfxStartSeconds(-2, 10), 0);
  assert.equal(clampSfxStartSeconds(12.5, 10), 10);
  assert.equal(clampSfxStartSeconds(3.2, 10), 3.2);
  assert.equal(clampSfxStartSeconds(Number.NaN, 10), 0);
});

test('resampleLinear preserves length when rates match and scales accurately when different', () => {
  const src = new Float32Array([0, 0.5, 1, 0.5]);
  const same = resampleLinear(src, 48000, 48000);
  assert.deepEqual(Array.from(same), Array.from(src));

  const doubled = resampleLinear(new Float32Array([0, 1]), 24000, 48000);
  assert.equal(doubled.length, 4);
  assert.equal(doubled[0], 0);
  assert.equal(Number(doubled[1].toFixed(2)), 0.5);
  assert.equal(doubled[2], 1);
});

test('mixAudioTracksToChannel overlays SFX at offset with gain and clamps clipping', () => {
  const target = new Float32Array([0.1, 0.7, -0.6, 0, 0]);
  const sfx = new Float32Array([0.8, -0.9, 0.5]);

  mixAudioTracksToChannel(target, sfx, 1, 0.5);
  assert.deepEqual(
    Array.from(target).map((v) => Number(v.toFixed(2))),
    [0.1, 1.0, -1.0, 0.25, 0],
  );
});

