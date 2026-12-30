import test from 'node:test';
import assert from 'node:assert/strict';
import { didResolutionChange, parseAndValidateStory } from './storyValidator';
import { CONTOH_CERITA } from '../data/sampleStory';

test('parseAndValidateStory accepts valid sample story JSON', () => {
  const result = parseAndValidateStory(JSON.stringify(CONTOH_CERITA, null, 2));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.story.fps, 24);
    assert.equal(result.story.shots.length, 5);
  }
});

test('parseAndValidateStory reports empty input cleanly', () => {
  const result = parseAndValidateStory('   ');
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error.location, /Baris 1/);
  }
});

test('parseAndValidateStory reports line and column for invalid JSON syntax', () => {
  const broken = `{
  "fps": 24,
  "shots": [
    { "angle": "drone", "durasi": 2, }
  ]
}`;
  const result = parseAndValidateStory(broken);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error.message, /Sintaks JSON/);
    assert.ok(result.error.location.length > 0);
  }
});

test('parseAndValidateStory rejects unknown camera angle with path', () => {
  const badAngle = JSON.stringify({
    fps: 24,
    shots: [{ angle: 'terbang', durasi: 2 }],
  });
  const result = parseAndValidateStory(badAngle);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error.location, /shots\[0\]\.angle/);
  }
});

test('parseAndValidateStory rejects bahu shot missing lihat actor', () => {
  const badBahu = JSON.stringify({
    fps: 24,
    shots: [
      {
        angle: 'bahu',
        durasi: 2,
        fokus: 'sari',
        aktor: { sari: { pos: [1, 1, 0] } },
      },
    ],
  });
  const result = parseAndValidateStory(badBahu);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error.location, /shots\[0\]\.lihat/);
  }
});

test('parseAndValidateStory rejects invalid ukuran and fps', () => {
  const badSize = JSON.stringify({
    ukuran: [50, 1280],
    fps: 24,
    shots: [{ angle: 'drone', durasi: 2 }],
  });
  const resSize = parseAndValidateStory(badSize);
  assert.equal(resSize.ok, false);
  if (!resSize.ok) {
    assert.match(resSize.error.location, /ukuran/);
  }

  const badFps = JSON.stringify({
    fps: 0,
    shots: [{ angle: 'drone', durasi: 2 }],
  });
  const resFps = parseAndValidateStory(badFps);
  assert.equal(resFps.ok, false);
  if (!resFps.ok) {
    assert.match(resFps.error.location, /fps/);
  }
});

test('didResolutionChange detects width or height updates', () => {
  assert.equal(didResolutionChange([720, 1280], [720, 1280]), false);
  assert.equal(didResolutionChange([720, 1280], [540, 960]), true);
  assert.equal(didResolutionChange([720, 1280], [720, 1080]), true);
});

test('parseAndValidateStory accepts full root gaya, per-shot overrides, and shot.pantulan', () => {
  const styled = JSON.stringify({
    ukuran: [720, 1280],
    fps: 24,
    gaya: {
      warna: { mode: 'satu_warna', gelap: '#140803', terang: '#e8a75a' },
      garis_tepi: { tebal: 1.5, warna: '#2a1408' },
      bayangan: 'datar',
      wajah: false,
      langit: { gradasi: ['#2a1206', '#e8a75a'] },
      air: { aktif: true, tinggi: 0, pantulan: 0.6, riak: 0.3 },
      filter: { vinyet: 0.6, butiran: 0.2, kontras: 1.2, saturasi: 0.8, cahaya_pendar: 0.7 },
      partikel: [{ jenis: 'bola', warna: '#ffd27a', jumlah: 40, arah: [0, 1, 0], kecepatan: 0.2 }],
      teks: { font: 'Montserrat', warna: '#ffffff', tepi: '#1b0d05', ukuran: 50, posisi_y: 0.7 },
    },
    shots: [
      {
        angle: 'hero_rendah',
        durasi: 2,
        fokus: 'karso',
        aktor: { karso: { pos: [1.8, 0.1, 0.35], aksi: 'diam' } },
        pantulan: { sari: { pos: [1.8, 0.1, 0.35], aksi: 'lambai', ke: [2.2, 0.1] } },
        gaya: {
          bayangan: 'mati',
          wajah: true,
          partikel: [],
        },
      },
    ],
  });
  const result = parseAndValidateStory(styled);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.story.gaya?.warna?.mode, 'satu_warna');
    assert.equal(result.story.gaya?.wajah, false);
    assert.equal(result.story.shots[0].gaya?.bayangan, 'mati');
    assert.equal(result.story.shots[0].gaya?.partikel?.length, 0);
    assert.ok(result.story.shots[0].pantulan?.sari);
  }
});

test('parseAndValidateStory rejects invalid gaya fields and invalid pantulan actor', () => {
  const badMode = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      gaya: { warna: { mode: 'neon' } },
      shots: [{ angle: 'drone', durasi: 2 }],
    }),
  );
  assert.equal(badMode.ok, false);
  if (!badMode.ok) assert.match(badMode.error.location, /gaya\.warna\.mode/);

  const badHex = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      gaya: { garis_tepi: { warna: 'merah' } },
      shots: [{ angle: 'drone', durasi: 2 }],
    }),
  );
  assert.equal(badHex.ok, false);
  if (!badHex.ok) assert.match(badHex.error.location, /gaya\.garis_tepi\.warna/);

  const badShadow = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [{ angle: 'drone', durasi: 2, gaya: { bayangan: 'kabur' } }],
    }),
  );
  assert.equal(badShadow.ok, false);
  if (!badShadow.ok) assert.match(badShadow.error.location, /shots\[0\]\.gaya\.bayangan/);

  const badParticle = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      gaya: { partikel: [{ jenis: 'bintang', warna: '#fff', jumlah: 10, arah: [0, 1, 0], kecepatan: 1 }] },
      shots: [{ angle: 'drone', durasi: 2 }],
    }),
  );
  assert.equal(badParticle.ok, false);
  if (!badParticle.ok) assert.match(badParticle.error.location, /gaya\.partikel\[0\]\.jenis/);

  const badPantulan = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [{ angle: 'drone', durasi: 2, pantulan: { hantu: { pos: [0, 0, 0] } } }],
    }),
  );
  assert.equal(badPantulan.ok, false);
  if (!badPantulan.ok) assert.match(badPantulan.error.location, /shots\[0\]\.pantulan\.hantu/);
});

test('parseAndValidateStory accepts valid root latar and per-shot latar override', () => {
  const valid = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      latar: 'dapur',
      shots: [
        { angle: 'drone', durasi: 2 },
        { angle: 'sejajar', durasi: 2, latar: 'hutan' },
        { angle: 'hero_rendah', durasi: 2, latar: 'pantai' },
        { angle: 'miring', durasi: 2, latar: 'kota' },
        { angle: 'atas', durasi: 2, latar: 'dalam_rumah' },
        { angle: 'naik', durasi: 2, latar: 'rumah' },
        { angle: 'sejajar', durasi: 2, latar: 'kosong' },
        { angle: 'drone', durasi: 2, latar: 'sawah' },
      ],
    }),
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.story.latar, 'dapur');
    assert.equal(valid.story.shots[1].latar, 'hutan');
    assert.equal(valid.story.shots[6].latar, 'kosong');
  }
});

test('parseAndValidateStory rejects unknown latar at root and shot level', () => {
  const badRoot = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      latar: 'planet_mars',
      shots: [{ angle: 'drone', durasi: 2 }],
    }),
  );
  assert.equal(badRoot.ok, false);
  if (!badRoot.ok) {
    assert.match(badRoot.error.location, /^latar/);
  }

  const badShot = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      latar: 'dapur',
      shots: [
        { angle: 'drone', durasi: 2 },
        { angle: 'sejajar', durasi: 2, latar: 'gua_gelap' },
      ],
    }),
  );
  assert.equal(badShot.ok, false);
  if (!badShot.ok) {
    assert.match(badShot.error.location, /shots\[1\]\.latar/);
  }
});

test('parseAndValidateStory accepts ketik_kode shots with auto-computed duration and mixes with 3D shots', () => {
  const ketikOnly = parseAndValidateStory(
    JSON.stringify({
      ukuran: [720, 1280],
      fps: 24,
      judul: 'Untuk yang Berjuang',
      watermark: '@namaku',
      shots: [
        {
          tipe: 'ketik_kode',
          kecepatan_ketik: 16,
          jeda_akhir: 2.5,
          baris: [
            '// untuk yang berjuang',
            'function bertahan() {',
            'Jangan *menyerah* hanya',
            'karena hari ini berat.',
            '}',
          ],
        },
      ],
    }),
  );
  assert.equal(ketikOnly.ok, true);
  if (ketikOnly.ok) {
    const shot = ketikOnly.story.shots[0];
    assert.equal(shot.tipe, 'ketik_kode');
    // Visible chars exclude the two '*' around menyerah: 22+21+21+22+1 = 87 -> 87/16 + 2.5 = 7.9375s
    assert.ok(Math.abs(shot.durasi - (87 / 16 + 2.5)) < 1e-6);
  }

  const mixed = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [
        { angle: 'drone', durasi: 2 },
        {
          tipe: 'ketik_kode',
          baris: ['// lanjut', 'Tetap *kuat*.'],
          warna_latar: '#0b0f17',
          warna_aksen: '#ffd23f',
        },
      ],
    }),
  );
  assert.equal(mixed.ok, true);
  if (mixed.ok) {
    assert.equal(mixed.story.shots[0].angle, 'drone');
    assert.equal(mixed.story.shots[1].tipe, 'ketik_kode');
    assert.ok(mixed.story.shots[1].durasi > 2.5);
  }
});

test('parseAndValidateStory rejects invalid ketik_kode fields and unknown tipe', () => {
  const badTipe = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [{ tipe: 'tidak_ada', durasi: 2 }],
    }),
  );
  assert.equal(badTipe.ok, false);
  if (!badTipe.ok) {
    assert.match(badTipe.error.location, /shots\[0\]\.tipe/);
  }

  const emptyBaris = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [{ tipe: 'ketik_kode', baris: [] }],
    }),
  );
  assert.equal(emptyBaris.ok, false);
  if (!emptyBaris.ok) {
    assert.match(emptyBaris.error.location, /shots\[0\]\.baris/);
  }

  const badSpeed = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [{ tipe: 'ketik_kode', kecepatan_ketik: 0, baris: ['halo'] }],
    }),
  );
  assert.equal(badSpeed.ok, false);
  if (!badSpeed.ok) {
    assert.match(badSpeed.error.location, /shots\[0\]\.kecepatan_ketik/);
  }

  const badColor = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [{ tipe: 'ketik_kode', warna_aksen: 'kuning', baris: ['halo'] }],
    }),
  );
  assert.equal(badColor.ok, false);
  if (!badColor.ok) {
    assert.match(badColor.error.location, /shots\[0\]\.warna_aksen/);
  }
});

test('ketik_kode supports optional waktu array and validates length, range, and order', () => {
  const valid = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [
        {
          tipe: 'ketik_kode',
          baris: ['Baris pertama', 'Baris kedua', 'Baris ketiga'],
          waktu: [0, 2.5, 5.2],
        },
      ],
    }),
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.ok(valid.story.shots[0].durasi >= 5.2 + 2.5 - 1e-6);
  }

  const wrongLen = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [
        {
          tipe: 'ketik_kode',
          baris: ['Baris pertama', 'Baris kedua'],
          waktu: [0],
        },
      ],
    }),
  );
  assert.equal(wrongLen.ok, false);
  if (!wrongLen.ok) {
    assert.match(wrongLen.error.location, /shots\[0\]\.waktu/);
  }

  const negative = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [
        {
          tipe: 'ketik_kode',
          baris: ['Baris pertama', 'Baris kedua'],
          waktu: [-0.5, 1.5],
        },
      ],
    }),
  );
  assert.equal(negative.ok, false);
  if (!negative.ok) {
    assert.match(negative.error.location, /shots\[0\]\.waktu/);
  }

  const descending = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [
        {
          tipe: 'ketik_kode',
          baris: ['Baris pertama', 'Baris kedua'],
          waktu: [3.0, 2.0],
        },
      ],
    }),
  );
  assert.equal(descending.ok, false);
  if (!descending.ok) {
    assert.match(descending.error.location, /shots\[0\]\.waktu/);
  }
});

test('shorthand auto-sync beat shot without tipe/angle is accepted and validates beat[]', () => {
  const valid = parseAndValidateStory(
    JSON.stringify({
      ukuran: [720, 1280],
      fps: 24,
      judul: 'Auto Sync',
      shots: [
        {
          durasi: 12,
          baris: ['baris pertama', 'baris kedua'],
          waktu: [1.24, 5.8],
          beat: [0.52, 1.04, 1.56, 2.08],
        },
      ],
    }),
  );
  assert.equal(valid.ok, true);

  // Beat-only fallback when Whisper fails (baris: [], waktu: [])
  const beatOnly = parseAndValidateStory(
    JSON.stringify({
      ukuran: [720, 1280],
      fps: 24,
      judul: 'Fallback Beat',
      shots: [
        {
          durasi: 10,
          baris: [],
          waktu: [],
          beat: [0.5, 1.0, 1.5],
        },
      ],
    }),
  );
  assert.equal(beatOnly.ok, true);

  const badBeatOrder = parseAndValidateStory(
    JSON.stringify({
      fps: 24,
      shots: [
        {
          durasi: 8,
          baris: ['a'],
          waktu: [0],
          beat: [2.0, 1.0],
        },
      ],
    }),
  );
  assert.equal(badBeatOrder.ok, false);
  if (!badBeatOrder.ok) {
    assert.match(badBeatOrder.error.location, /shots\[0\]\.beat/);
  }
});


