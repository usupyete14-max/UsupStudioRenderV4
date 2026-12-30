import assert from 'node:assert/strict';
import test from 'node:test';
import {
  alignLyricsToWhisperWords,
  buildAutoSyncStory,
  buildKetikKodeShotFromSyncedLyrics,
  enforceSortedTimestamps,
  mergeAutoSyncIntoTemplate,
  tokenSimilarity,
  type WhisperWordChunk,
} from './songSync';

test('tokenSimilarity handles minor mishearings and punctuation', () => {
  assert.equal(tokenSimilarity('*Menyerah!*', 'menyerah'), 1);
  assert.ok(tokenSimilarity('berjuang', 'berjuwang') >= 0.75);
  assert.ok(tokenSimilarity('bertahan', 'bertaham') >= 0.75);
  assert.ok(tokenSimilarity('malam', 'siang') < 0.5);
});

test('alignLyricsToWhisperWords preserves user text while matching fuzzy Whisper times', () => {
  const words: WhisperWordChunk[] = [
    { text: 'jangan', timestamp: [1.0, 1.4] },
    { text: 'menyerra', timestamp: [1.45, 2.0] },
    { text: 'karena', timestamp: [3.2, 3.6] },
    { text: 'hari', timestamp: [3.65, 3.9] },
    { text: 'ini', timestamp: [3.95, 4.2] },
    { text: 'berat', timestamp: [4.25, 4.8] },
  ];

  const lyrics = [
    'Jangan *menyerah*',
    'Baris jeda tanpa audio',
    'Karena hari ini berat',
  ].join('\n');

  const rows = alignLyricsToWhisperWords(lyrics, words, 10);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].text, 'Jangan *menyerah*');
  assert.equal(rows[0].time, 1);
  assert.equal(rows[0].matched, true);
  assert.equal(rows[1].text, 'Baris jeda tanpa audio');
  assert.equal(rows[1].matched, false);
  assert.ok(rows[1].time >= rows[0].time && rows[1].time <= rows[2].time);
  assert.equal(rows[2].text, 'Karena hari ini berat');
  assert.equal(rows[2].time, 3.2);
  assert.equal(rows[2].matched, true);
});

test('alignLyricsToWhisperWords wraps at 24 chars and breaks on pauses > 0.6s when lyrics are blank', () => {
  const words: WhisperWordChunk[] = [
    { text: 'Kita', timestamp: [0.2, 0.45] },
    { text: 'berjalan', timestamp: [0.5, 0.85] },
    { text: 'sangat', timestamp: [0.9, 1.15] },
    { text: 'jauh', timestamp: [1.2, 1.45] },
    { text: 'bersama', timestamp: [1.5, 1.85] },
    // pause = 0.75s (> 0.6s)
    { text: 'hingga', timestamp: [2.6, 2.9] },
    { text: 'pagi', timestamp: [2.95, 3.3] },
  ];

  const rows = alignLyricsToWhisperWords('', words, 6);
  assert.ok(rows.length >= 3);
  for (const r of rows) {
    assert.ok(r.text.length <= 24, `line exceeded 24 chars: "${r.text}" (${r.text.length})`);
  }
  assert.equal(rows[rows.length - 1].text, 'hingga pagi');
  assert.equal(rows[rows.length - 1].time, 2.6);
});

test('enforceSortedTimestamps sorts and clamps negative or NaN values', () => {
  const rows = enforceSortedTimestamps([
    { id: '1', text: 'B', time: 4.5, matched: true },
    { id: '2', text: 'A', time: -1, matched: false },
    { id: '3', text: 'C', time: Number.NaN, matched: false },
  ]);
  assert.deepEqual(
    rows.map((r) => [r.text, r.time]),
    [
      ['A', 0],
      ['C', 0],
      ['B', 4.5],
    ],
  );
});

test('buildKetikKodeShotFromSyncedLyrics sets baris, sorted waktu, and durasi', () => {
  const shot = buildKetikKodeShotFromSyncedLyrics(
    [
      { id: '2', text: 'Kedua', time: 5.0, matched: true },
      { id: '1', text: 'Pertama', time: 1.2, matched: true },
    ],
    8.5,
    {
      tipe: 'ketik_kode',
      durasi: 4,
      baris: ['Lama'],
      warna_aksen: '#34d399',
      label: 'lirik.js',
    },
  );
  assert.equal(shot.tipe, 'ketik_kode');
  assert.deepEqual(shot.baris, ['Pertama', 'Kedua']);
  assert.deepEqual(shot.waktu, [1.2, 5]);
  assert.equal(shot.durasi, 8.5);
  assert.equal(shot.warna_aksen, '#34d399');
  assert.equal(shot.label, 'lirik.js');
});

test('buildAutoSyncStory generates exact shorthand JSON structure with beat[]', () => {
  const story = buildAutoSyncStory({
    title: 'Lagu Uji',
    duration: 12,
    rows: [
      { id: '2', text: 'baris kedua', time: 5.8, matched: true },
      { id: '1', text: 'baris pertama', time: 1.24, matched: true },
    ],
    beats: [2.08, 0.52, 1.56, 1.04, 15.0],
  });
  assert.deepEqual(story, {
    ukuran: [720, 1280],
    fps: 24,
    judul: 'Lagu Uji',
    shots: [
      {
        durasi: 12,
        baris: ['baris pertama', 'baris kedua'],
        waktu: [1.24, 5.8],
        beat: [0.52, 1.04, 1.56, 2.08],
      },
    ],
  });
});

test('mergeAutoSyncIntoTemplate keeps custom skill fields, aliases, and root-level schemas intact', () => {
  const skillTemplate = {
    ukuran: [720, 1280],
    fps: 30,
    judul: 'Skill Lirik Neon',
    tema: 'cyberpunk',
    watermark: '@studio',
    shots: [
      {
        tipe: 'neon_card',
        durasi: 5,
        warnaAksen: '#22d3ee',
        lirik: ['contoh lama'],
        detik: [0],
        ketukan: [0.5],
      },
    ],
  };

  const mergedSkill = mergeAutoSyncIntoTemplate(skillTemplate, {
    title: 'Lagu Baru',
    duration: 14.5,
    rows: [
      { id: '1', text: 'baris satu', time: 1.2, matched: true },
      { id: '2', text: 'baris dua', time: 4.8, matched: true },
    ],
    beats: [0.5, 1.0, 1.5],
  });

  assert.equal(mergedSkill.tema, 'cyberpunk');
  assert.equal(mergedSkill.watermark, '@studio');
  assert.equal(mergedSkill.fps, 30);
  const mergedShot = (mergedSkill.shots as Array<Record<string, unknown>>)[0];
  assert.equal(mergedShot.tipe, 'neon_card');
  assert.equal(mergedShot.warnaAksen, '#22d3ee');
  assert.equal(mergedShot.durasi, 14.5);
  assert.deepEqual(mergedShot.lirik, ['baris satu', 'baris dua']);
  assert.deepEqual(mergedShot.detik, [1.2, 4.8]);
  assert.deepEqual(mergedShot.ketukan, [0.5, 1.0, 1.5]);

  // Root-level Engine Package v1 schema without shots[]
  const rootTemplate = {
    judul: 'Pkg',
    shader: 'plasma',
    baris: ['lama'],
    waktu: [0],
    beat: [],
    durasi: 3,
  };
  const mergedRoot = mergeAutoSyncIntoTemplate(rootTemplate, {
    title: 'Lagu Baru',
    duration: 9,
    rows: [{ id: '1', text: 'tes', time: 0.8, matched: true }],
    beats: [0.4, 0.8],
  });
  assert.equal(mergedRoot.shader, 'plasma');
  assert.equal(mergedRoot.durasi, 9);
  assert.deepEqual(mergedRoot.baris, ['tes']);
  assert.deepEqual(mergedRoot.waktu, [0.8]);
  assert.deepEqual(mergedRoot.beat, [0.4, 0.8]);
});
