import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasValidAudioMagicBytes,
  parseGroqVerboseTranscription,
  resolveSafeAudioMime,
  sanitizeAudioFilename,
} from './groqTranscribe';

test('sanitizeAudioFilename strips path traversal and enforces mp3/wav extension', () => {
  assert.equal(sanitizeAudioFilename('../../evil/lagu keren.mp3', 'audio/mpeg'), 'lagu_keren.mp3');
  assert.equal(sanitizeAudioFilename('..\\track.wav', 'audio/wav'), 'track.wav');
  assert.equal(sanitizeAudioFilename('script.exe', 'audio/wav'), 'audio.wav');
  assert.equal(sanitizeAudioFilename('', 'audio/mpeg'), 'audio.mp3');
});

test('resolveSafeAudioMime accepts mp3/wav and rejects unsupported types', () => {
  assert.equal(resolveSafeAudioMime('audio/mpeg', 'lagu.mp3'), 'audio/mpeg');
  assert.equal(resolveSafeAudioMime('audio/x-wav', 'lagu.wav'), 'audio/wav');
  assert.equal(resolveSafeAudioMime('application/octet-stream', 'lagu.mp3'), 'audio/mpeg');
  assert.equal(resolveSafeAudioMime('text/html', 'index.html'), null);
});

test('hasValidAudioMagicBytes detects MP3 (ID3 / frame sync) and WAV (RIFF...WAVE)', () => {
  const mp3Id3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0, 0, 0, 0, 0, 0, 0, 0]);
  const mp3Sync = new Uint8Array([0xff, 0xfb, 0x90, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const wav = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x41, 0x56, 0x45,
  ]);
  const fake = new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e, 0, 0, 0, 0, 0, 0]);

  assert.equal(hasValidAudioMagicBytes(mp3Id3, 'audio/mpeg'), true);
  assert.equal(hasValidAudioMagicBytes(mp3Sync, 'audio/mpeg'), true);
  assert.equal(hasValidAudioMagicBytes(wav, 'audio/wav'), true);
  assert.equal(hasValidAudioMagicBytes(fake, 'audio/mpeg'), false);
  assert.equal(hasValidAudioMagicBytes(fake, 'audio/wav'), false);
});

test('parseGroqVerboseTranscription converts word timestamps and falls back to segments', () => {
  const wordResult = parseGroqVerboseTranscription({
    text: 'Jangan menyerah kawan',
    words: [
      { word: 'Jangan', start: 0.4, end: 0.9 },
      { word: 'menyerah', start: 0.95, end: 1.6 },
      { word: 'kawan', start: 1.65, end: 2.1 },
    ],
  });
  assert.equal(wordResult.text, 'Jangan menyerah kawan');
  assert.deepEqual(wordResult.chunks, [
    { text: 'Jangan', timestamp: [0.4, 0.9] },
    { text: 'menyerah', timestamp: [0.95, 1.6] },
    { text: 'kawan', timestamp: [1.65, 2.1] },
  ]);

  const segResult = parseGroqVerboseTranscription({
    text: 'Satu dua',
    segments: [{ text: 'Satu dua', start: 1.0, end: 2.0 }],
  });
  assert.deepEqual(segResult.chunks, [
    { text: 'Satu', timestamp: [1.0, 1.5] },
    { text: 'dua', timestamp: [1.5, 2.0] },
  ]);
});
