import type { Kartun2DStory } from '../types/kartun2d';

export const CONTOH_KARTUN_2D: Kartun2DStory = {
  mesin: 'kartun2d',
  ukuran: [720, 1280],
  fps: 24,
  part: 1,
  judul: 'Lentera di Taman Senja',
  bersambung: true,
  watermark: 'UsupStudioRendering',
  gaya: {
    suasana: 'senja',
    garisTinta: '#241c18',
    aksen: '#ffd23f',
    teksWarna: '#ffffff',
    teksTepi: '#1d1510',
    teksY: 0.83,
    vinyet: 0.28,
    butiranKertas: 0.14,
    partikel: { jenis: 'kunang', warna: '#ffe38c', jumlah: 24 },
  },
  tokoh: {
    bima: {
      nama: 'Bima',
      kulit: '#dfb08a',
      rambut: '#231a16',
      modelRambut: 'pendek',
      baju: '#2a908c',
      modelBaju: 'jaket',
      celana: '#2b394a',
      aksesori: 'tas',
      warnaAksesori: '#c97a3d',
      tinggi: 1.02,
    },
    lina: {
      nama: 'Lina',
      kulit: '#ebbf9b',
      rambut: '#2d1e17',
      modelRambut: 'hijab',
      baju: '#d9694c',
      modelBaju: 'gamis',
      celana: '#3d3448',
      aksesori: 'selempang',
      warnaAksesori: '#f2c15a',
      tinggi: 0.96,
    },
  },
  shots: [
    {
      durasi: 3.2,
      latar: 'taman',
      suasana: 'senja',
      kamera: 'lebar',
      kartu: 'intro',
      judulKartu: 'Lentera di Taman Senja',
      subjudulKartu: 'Cerita Ilustrasi Bagian 1',
      properti: [
        { jenis: 'pohon', x: 0.16, y: 0.72, skala: 1.15 },
        { jenis: 'lampu_taman', x: 0.82, y: 0.72, skala: 1.05 },
        { jenis: 'bangku', x: 0.5, y: 0.74, skala: 0.95 },
      ],
      aktor: [
        { id: 'bima', x: 0.34, y: 0.75, skala: 0.96, arah: 1, aksi: 'diam', ekspresi: 'senang' },
        { id: 'lina', x: 0.66, y: 0.75, skala: 0.94, arah: -1, aksi: 'lambai', ekspresi: 'senang' },
      ],
      teks: ['Saat langit menguning, taman kecil selalu menyimpan cerita.'],
    },
    {
      durasi: 3.5,
      latar: 'taman',
      suasana: 'senja',
      kamera: 'geser_kanan',
      properti: [
        { jenis: 'lampu_taman', x: 0.18, y: 0.72, skala: 1.0 },
        { jenis: 'bunga', x: 0.76, y: 0.75, skala: 0.9 },
        { jenis: 'lentera', x: 0.52, y: 0.73, skala: 1.1, warna: '#ffd23f' },
      ],
      aktor: [
        {
          id: 'bima',
          x: 0.24,
          keX: 0.38,
          y: 0.75,
          skala: 1.05,
          arah: 1,
          aksi: 'jalan',
          ekspresi: 'kaget',
          bicara: true,
          balon: 'Lina, lihat lentera ini!',
        },
        {
          id: 'lina',
          x: 0.68,
          y: 0.75,
          skala: 1.02,
          arah: -1,
          aksi: 'tunjuk',
          ekspresi: 'senang',
          bicara: false,
        },
      ],
      teks: ['Bima menemukan sebuah lentera tua di dekat semak bunga.'],
    },
    {
      durasi: 3.5,
      latar: 'malam',
      suasana: 'malam',
      kamera: 'zoom_masuk',
      partikel: { jenis: 'kunang', warna: '#ffe680', jumlah: 32 },
      properti: [
        { jenis: 'pohon', x: 0.12, y: 0.72, skala: 1.08 },
        { jenis: 'lentera', x: 0.5, y: 0.68, skala: 1.25, warna: '#ffd23f' },
        { jenis: 'bangku', x: 0.84, y: 0.74, skala: 0.88 },
      ],
      aktor: [
        {
          id: 'bima',
          x: 0.34,
          y: 0.76,
          skala: 1.12,
          arah: 1,
          aksi: 'diam',
          ekspresi: 'mikir',
          bicara: false,
        },
        {
          id: 'lina',
          x: 0.66,
          y: 0.76,
          skala: 1.1,
          arah: -1,
          aksi: 'diam',
          ekspresi: 'tawa',
          bicara: true,
          balon: 'Sepertinya berisi pesan rahasia!',
        },
      ],
      teks: ['Cahayanya berkedip pelan seperti mengajak mereka mengikuti jalan pulang.'],
    },
    {
      durasi: 3.0,
      latar: 'desa',
      suasana: 'hangat',
      kamera: 'zoom_keluar',
      kartu: 'outro',
      judulKartu: 'Bersambung',
      subjudulKartu: 'Lanjut di Bagian 2',
      properti: [
        { jenis: 'rumah_kecil', x: 0.22, y: 0.71, skala: 1.05 },
        { jenis: 'pohon', x: 0.82, y: 0.72, skala: 1.08 },
        { jenis: 'lentera', x: 0.5, y: 0.73, skala: 1.0, warna: '#ffd23f' },
      ],
      aktor: [
        { id: 'bima', x: 0.38, y: 0.76, skala: 0.98, arah: 1, aksi: 'lambai', ekspresi: 'senang' },
        { id: 'lina', x: 0.62, y: 0.76, skala: 0.95, arah: -1, aksi: 'diam', ekspresi: 'senang' },
      ],
      teks: ['Malam itu menjadi awal petualangan panjang di desa mereka.'],
    },
  ],
};

export const KARTUN_2D_GUIDE_MD = `# Panduan JSON Mesin Kartun 2D (Ilustrasi Cerita)

Gaya: kartun 2D datar & ilustrasi buku cerita vertikal 9:16 (720x1280), garis tinta cokelat gelap tipis, palet hangat berlapis, dan gerakan kamera halus.

## Aturan Wajib
- Balas HANYA satu objek JSON valid tanpa markdown.
- \`mesin\`: \`"kartun2d"\`
- \`ukuran\`: \`[720, 1280]\`
- \`fps\`: \`24\`
- \`judul\`: judul singkat cerita
- \`tokoh\`: peta ID tokoh ke objek ciri tetap (agar pakaian & rambut selalu konsisten di semua adegan):
  - \`nama\`, \`kulit\` (hex), \`rambut\` (hex), \`modelRambut\` (\`"pendek" | "panjang" | "kuncir" | "hijab" | "peci" | "topi"\`), \`baju\` (hex), \`modelBaju\` (\`"kaos" | "kemeja" | "gamis" | "jaket" | "seragam"\`), \`celana\` (hex), \`aksesori\` (\`"tidak_ada" | "tas" | "syal" | "kacamata" | "selempang"\`), \`warnaAksesori\` (hex opsional), \`tinggi\` (0.8..1.15).
- \`gaya\`: \`{ suasana, garisTinta, aksen, teksWarna, teksTepi, teksY: 0.83, vinyet: 0.25, butiranKertas: 0.14, partikel: { jenis, warna, jumlah } }\`
- \`shots\`: array minimal 1 adegan (idealnya 4-8 adegan, tiap durasi 2.5-5 detik). Setiap shot wajib memiliki:
  - \`durasi\`: angka > 0
  - \`latar\`: salah satu dari \`"taman" | "desa" | "kota" | "sekolah" | "rumah" | "kamar" | "dapur" | "hutan" | "pantai" | "malam" | "pasar" | "langit"\`
  - \`suasana\`: salah satu dari \`"pagi" | "siang" | "senja" | "malam" | "hujan" | "hangat"\`
  - \`kamera\`: salah satu dari \`"lebar" | "sedang" | "dekat" | "zoom_masuk" | "zoom_keluar" | "geser_kiri" | "geser_kanan" | "pan_atas"\`
  - \`aktor\`: array \`{ id, x (0.18..0.82), keX (opsional), y (0.72..0.77), skala (0.9..1.2), arah (1 atau -1), aksi ("diam"|"jalan"|"lari"|"tunjuk"|"lambai"|"duduk"), ekspresi ("senang"|"tawa"|"kaget"|"mikir"|"sedih"|"marah"), bicara (true/false), balon (kalimat singkat max 40 huruf opsional) }\`
  - \`properti\`: array opsional \`{ jenis ("bangku"|"lampu_taman"|"pohon"|"meja"|"kursi"|"buku"|"sepeda"|"rumah_kecil"|"papan_tulis"|"lentera"|"tenda"|"perahu"|"bunga"|"kotak"|"jendela"|"rak_buku"), x, y, skala, warna }\`
  - \`partikel\`: opsional \`{ jenis ("tidak_ada"|"kunang"|"daun"|"hujan"|"debu"|"bintang"|"salju"|"kelopak"), warna, jumlah }\`
  - \`teks\`: array 1 kalimat pendek bahasa Indonesia per adegan (aman di posisi bawah y=0.83)
  - \`kartu\`: opsional \`"intro"\` pada shot pertama & \`"outro"\` pada shot terakhir (dengan \`judulKartu\` & \`subjudulKartu\`).

## Tips Komposisi 9:16
- Pisahkan posisi \`x\` tokoh minimal 0.24 agar tidak saling menumpuk (mis. 0.34 & 0.66).
- Hindari balon terlalu panjang dan pastikan hanya 1 tokoh yang memakai \`bicara: true\` + \`balon\` per adegan agar rapi.
- Sesuaikan \`latar\` dan \`suasana\` persis dengan isi naskah (jangan asal \`taman\`).
`;
