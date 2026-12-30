import type { Story } from '../types/story';

export const CONTOH_CERITA: Story = {
  ukuran: [720, 1280],
  fps: 24,
  part: 1,
  judul: 'Kumbang Penjaga Sawah',
  bersambung: true,
  watermark: 'UnimateStudio',
  shots: [
    {
      angle: 'drone',
      durasi: 2.5,
      kartu: 'intro',
      aktor: {
        karso: { pos: [1.6, 0.2, 0.4], aksi: 'diam', ekspresi: 'senang' },
        sari: { pos: [3.4, 0.6, -0.5], aksi: 'lambai', ekspresi: 'tawa' },
      },
    },
    {
      angle: 'hero_rendah',
      durasi: 3,
      fokus: 'karso',
      label: 'PAGI DI DESA',
      bicara: 'karso',
      teks: ['Padi kita mulai tumbuh subur!', 'Tapi lihat bunga kuning itu.'],
      aktor: {
        karso: { pos: [1.8, 0.1, 0.35], aksi: 'tunjuk', ekspresi: 'senang' },
        sari: { pos: [3.6, 0.8, -0.9], aksi: 'diam', ekspresi: 'senang' },
      },
    },
    {
      angle: 'bahu',
      durasi: 3,
      fokus: 'sari',
      lihat: 'karso',
      label: 'TEPI SAWAH',
      bicara: 'sari',
      teks: ['Wah, ada tamu kecil datang!', 'Warnanya merah bertotol hitam.'],
      aktor: {
        karso: { pos: [1.8, 0.1, 0.65], aksi: 'diam', ekspresi: 'mikir' },
        sari: { pos: [3.5, 0.9, -1.1], aksi: 'lambai', ekspresi: 'kaget' },
      },
    },
    {
      angle: 'makro',
      durasi: 2.5,
      label: 'KUMBANG KOKSI',
      teks: ['Kumbang ini menjaga tanaman sawah.'],
    },
    {
      angle: 'naik',
      durasi: 2.5,
      kartu: 'outro',
      pusat: [2.6, 0.2],
      aktor: {
        karso: { pos: [1.8, 0.2, 0.2], aksi: 'diam', ekspresi: 'tawa' },
        sari: { pos: [3.4, 0.4, -0.3], aksi: 'lambai', ekspresi: 'tawa' },
      },
    },
  ],
};

export const SHOT_TITLES: string[] = [
  'Intro & Judul',
  'Sapaan Pak Karso',
  'Dialog Sari',
  'Makro Kumbang Koksi',
  'Penutup Bersambung',
];
