// Shared browser- and server-safe prompt builders for UsupStudioRendering AI pipelines.

// ---------- Prompt builders ----------

export function buildPlanSystemInstruction(): string {
  return [
    'Kamu adalah sutradara storyboard untuk mesin animasi vertikal 9:16 "UsupStudioRendering".',
    'Balas HANYA dengan satu objek JSON valid tanpa teks pengantar atau blok markdown.',
    '',
    'Aktor yang tersedia HANYA: "karso" dan "sari".',
    'Lokasi "latar" yang tersedia: "sawah", "dapur", "rumah", "dalam_rumah", "hutan", "pantai", "kota", "kosong".',
    'Sudut kamera "angle" yang tersedia: "drone", "hero_rendah", "bahu", "makro", "miring", "sejajar", "atas", "naik".',
    'Aksi aktor: "diam", "jalan", "tanam", "tunjuk", "lambai".',
    'Ekspresi aktor: "senang", "tawa", "kaget", "mikir".',
    '',
    'Skema keluaran JSON:',
    '{',
    '  "ringkasan": "Ringkasan alur cerita singkat",',
    '  "latar_utama": "salah satu latar di atas yang sesuai naskah",',
    '  "suasana_visual": "Deskripsi singkat warna/pencahayaan/efek (jangan terlalu gelap hingga karakter tak terlihat)",',
    '  "adegan": [',
    '    {',
    '      "nomor": 1,',
    '      "durasi": 3,',
    '      "latar": "dapur",',
    '      "angle": "sejajar",',
    '      "fokus": "sari",',
    '      "lihat": "karso (opsional, wajib jika angle bahu)",',
    '      "aksi": "Deskripsi singkat aksi dan posisi",',
    '      "dialog": ["Kalimat pendek 1"]',
    '    }',
    '  ]',
    '}',
  ].join('\n');
}

export function buildPlanPrompt(script: string): string {
  return [
    'Buat rencana adegan (storyboard JSON) yang jelas dan sesuai naskah berikut.',
    'Pastikan lokasi ("latar") benar-benar sesuai isi naskah (jangan default ke "sawah" jika cerita bukan di sawah).',
    'Pastikan setiap shot punya komposisi vertikal 9:16 yang aman sehingga tokoh tidak terpotong dan teks tidak menutupi wajah.',
    '',
    'NASKAH:',
    script.trim(),
  ].join('\n');
}

export function buildJsonSystemInstruction(panduanJson: string, compact = false): string {
  const baseLines = [
    'Kamu adalah penulis JSON cerita untuk mesin animasi vertikal 9:16 "UsupStudioRendering".',
    'Balas HANYA dengan satu objek JSON valid tanpa teks pengantar, tanpa penjelasan, dan tanpa blok markdown.',
    '',
    'ATURAN STRUKTUR WAJIB (validator):',
    '- Akar JSON wajib berupa objek { ... }.',
    '- "ukuran": [720, 1280] (array 2 angka, minimal 120).',
    '- "fps": 24 (angka antara 1 hingga 120).',
    '- "part": angka, string, atau null (opsional).',
    '- "judul": string singkat (opsional).',
    '- "bersambung": true atau false (opsional).',
    '- "watermark": string (opsional).',
    '- "latar": WAJIB dipilih sesuai tempat kejadian di naskah! Salah satu dari: "sawah", "dapur", "rumah", "dalam_rumah", "hutan", "pantai", "kota", "kosong". Jangan gunakan "sawah" jika naskah berlangsung di dalam rumah/dapur, hutan, pantai, kota, atau ruang gelap!',
    '- "shots": array berisi minimal 1 objek adegan.',
    '- Setiap shot wajib memiliki:',
    '  - "angle": salah satu dari "drone", "hero_rendah", "bahu", "makro", "miring", "sejajar", "atas", "naik".',
    '  - "durasi": angka lebih dari 0 (detik).',
    '- Field opsional per shot:',
    '  - "latar": opsional untuk mengganti lokasi khusus pada shot itu.',
    '  - "kartu": "intro" atau "outro".',
    '  - "label": string.',
    '  - "fokus": "karso" atau "sari".',
    '  - "bicara": "karso" atau "sari".',
    '  - "lihat": wajib jika angle === "bahu", harus "karso" atau "sari" DAN ada di objek "aktor" shot tersebut.',
    '  - "pusat": [x, z] (array 2 angka).',
    '  - "teks": array string (1–3 kalimat pendek bahasa Indonesia per adegan).',
    '  - "aktor": objek dengan kunci hanya "karso" dan/atau "sari". Tiap karakter wajib punya "pos": [x, z, rotasi]. Opsional: "ke": [x, z], "aksi": "diam"|"jalan"|"tanam"|"tunjuk"|"lambai", "ekspresi": "senang"|"tawa"|"kaget"|"mikir".',
    '  - "pantulan": format sama persis seperti "aktor" (hanya muncul di pantulan air).',
    '  - "gaya": opsional, mengikuti panduan di bawah.',
    '- Posisi aman aktor: x di antara 1.2 sampai 3.8, z di antara -1.2 sampai 1.0 agar tidak tertutup dinding atau properti.',
    '- Posisi subtitle aman default: "gaya.teks.posisi_y": 0.78 agar tidak menutupi wajah tokoh.',
    '- Untuk adegan horor/gelap, pastikan warna "terang" cukup kontras (misal "#d8d8d8") dan vinyet <= 0.85 agar tokoh tetap terbaca jelas.',
    '- Semua warna wajib format hex "#RRGGBB" atau "#RGB".',
  ];

  if (compact) {
    baseLines.push(
      '',
      'Ringkasan blok "gaya" opsional: { warna: { terang, bayangan }, langit: { gradasi: ["#hex1","#hex2"] }, filter: { vinyet: 0..1, kontras: 0.8..1.6 }, teks: { posisi_y: 0.78..0.86, ukuran: 36..52 } }.',
    );
    return baseLines.join('\n');
  }

  baseLines.push('', 'PANDUAN LENGKAP PANDUAN_JSON.md:', panduanJson);
  return baseLines.join('\n');
}

export function buildJsonInitialPrompt(script: string, scenePlan?: string): string {
  const parts = [
    'Ubah naskah cerita berikut menjadi JSON cerita yang valid sesuai PANDUAN_JSON.md.',
    'WAJIB atur "latar" (dan "shots[i].latar" bila lokasi berpindah) sesuai latar tempat di naskah.',
    'Sesuaikan jumlah adegan, durasi, sudut kamera, ekspresi, aksi karakter, dan blok "gaya" dengan suasana naskah.',
  ];
  if (scenePlan && scenePlan.trim()) {
    parts.push('', 'RENCANA ADEGAN (ikuti rencana ini):', scenePlan.trim());
  }
  parts.push('', 'NASKAH:', script.trim());
  return parts.join('\n');
}

export function buildJsonRepairPrompt(
  script: string,
  previousJson: string,
  error: { location: string; message: string; snippet?: string },
  repairAttempt: number,
  maxRepairs: number,
): string {
  const details = [
    `Lokasi error: ${error.location}`,
    `Pesan error: ${error.message}`,
    error.snippet ? `Cuplikan:\n${error.snippet}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    `JSON sebelumnya gagal melewati validator (perbaikan ${repairAttempt}/${maxRepairs}).`,
    'Perbaiki semua error tersebut agar JSON valid sesuai PANDUAN_JSON.md dan tetap setia pada naskah.',
    'Balas HANYA dengan JSON yang sudah diperbaiki tanpa teks tambahan atau markdown.',
    '',
    'ERROR VALIDATOR:',
    details,
    '',
    'JSON SEBELUMNYA:',
    previousJson.trim(),
    '',
    'NASKAH ASLI:',
    script.trim(),
  ].join('\n');
}

export function buildReviewSystemInstruction(panduanJson: string, compact = false): string {
  const lines = [
    'Kamu adalah pengawas kualitas visual (QA director) untuk video animasi vertikal 9:16 "UsupStudioRendering".',
    'Tugasmu: periksa gambar tangkapan layar dari TENGAH setiap shot beserta JSON cerita dan naskah asli.',
    'Periksa 4 hal ini pada SETIAP gambar adegan:',
    '1. TOKOH TERPOTONG: apakah kepala/tubuh karakter terpotong pinggir layar, terlalu dekat kamera, atau tertutup dinding/benda? (Perbaiki dengan mengganti "angle" ke "sejajar"/"drone"/"hero_rendah", menggeser "aktor.*.pos" ke sekitar x=1.4..3.5 z=-0.8..0.6, atau memastikan karakter ada di dalam frame).',
    '2. TEKS MENUTUPI WAJAH: apakah subtitle menutupi wajah/mata karakter? (Perbaiki dengan menurunkan "gaya.teks.posisi_y" ke 0.80–0.86 atau memperkecil "gaya.teks.ukuran" ke 40–46 atau membagi kalimat lebih pendek).',
    '3. ADEGAN TIDAK SESUAI NASKAH: apakah lokasi "latar", ekspresi, aksi, atau jumlah karakter melenceng dari naskah? (Perbaiki "latar" / "shots[i].latar", "aksi", "ekspresi", atau "teks").',
    '4. GAMBAR TERLALU GELAP: apakah tokoh atau latar nyaris tak terlihat / terlalu hitam? (Perbaiki "gaya.warna.terang" jadi lebih terang, turunkan "gaya.filter.vinyet" ke <= 0.72, naikkan "gaya.filter.kontras" wajar 1.1–1.25, atau terangkan "gaya.langit.gradasi").',
    '',
    'Balas HANYA dengan satu objek JSON valid berformat:',
    '{',
    '  "perlu_perbaikan": true atau false,',
    '  "ringkasan": "Ringkasan singkat temuan dalam Bahasa Indonesia",',
    '  "perubahan": [',
    '    { "shot": 1, "masalah": "tokoh terpotong|teks menutupi wajah|tidak sesuai naskah|terlalu gelap", "tindakan": "Apa yang diubah" }',
    '  ],',
    '  "story": { ...OBJEK cerita.json lengkap yang sudah diperbaiki (harus 100% valid sesuai PANDUAN_JSON.md)... }',
    '}',
    'Jika semua shot sudah bagus dan tidak perlu diubah, isi "perlu_perbaikan": false, "perubahan": [], dan "story" tetap berisi JSON asli.',
  ];
  if (!compact) {
    lines.push('', 'Referensi PANDUAN_JSON.md:', panduanJson);
  }
  return lines.join('\n');
}

export function buildReviewPrompt(
  script: string,
  currentJson: string,
  scenePlan: string | undefined,
  round: number,
  maxRounds: number,
): string {
  const parts = [
    `Ini pemeriksaan visual putaran ${round}/${maxRounds}.`,
    'Periksa setiap gambar adegan di atas satu per satu dengan teliti.',
    'Hanya ubah bagian yang memang bermasalah (tokoh terpotong, teks menutupi wajah, adegan tidak sesuai naskah, atau gambar terlalu gelap).',
    'Pastikan objek "story" hasil perbaikan tetap 100% valid mengikuti schema validator (fps, ukuran, shots, angle, durasi, latar, lihat wajib ada di aktor jika angle bahu).',
  ];
  if (scenePlan && scenePlan.trim()) {
    parts.push('', 'RENCANA ADEGAN:', scenePlan.trim());
  }
  parts.push('', 'NASKAH ASLI:', script.trim(), '', 'JSON SAAT INI:', currentJson.trim());
  return parts.join('\n');
}

export function buildSkillJsonSystemInstruction(
  skillName: string,
  skillMd: string,
  sampleJson: string,
): string {
  return [
    `Kamu adalah penulis JSON cerita untuk skill animasi kustom "${skillName}".`,
    'Balas HANYA dengan satu objek JSON valid tanpa teks pengantar, tanpa penjelasan, dan tanpa blok markdown.',
    '',
    'ATURAN WAJIB:',
    '- Akar JSON wajib berupa objek { ... }.',
    '- Wajib memiliki field "shots" berupa array tidak kosong.',
    '- Setiap elemen "shots" wajib memiliki field "durasi" (angka > 0 dalam detik).',
    '- Ikuti struktur, gaya, dan aturan dari SKILL.md serta contoh.json di bawah ini.',
    '',
    'SKILL.md:',
    skillMd.trim(),
    '',
    'contoh.json:',
    sampleJson.trim(),
  ].join('\n');
}

export function buildSkillJsonPrompt(script: string): string {
  return [
    'Ubah naskah berikut menjadi objek JSON valid sesuai SKILL.md dan contoh.json.',
    'Balas HANYA JSON saja tanpa teks tambahan atau markdown.',
    '',
    'NASKAH:',
    script.trim(),
  ].join('\n');
}

export function buildSkillRepairPrompt(
  script: string,
  previousJson: string,
  error: { location: string; message: string },
  repairAttempt: number,
  maxRepairs: number,
): string {
  return [
    `JSON sebelumnya gagal validasi dasar (${repairAttempt}/${maxRepairs}).`,
    `Lokasi error: ${error.location}`,
    `Pesan error: ${error.message}`,
    'Perbaiki agar menjadi JSON sah dengan field "shots" tidak kosong dan tiap shot punya "durasi" > 0.',
    'Balas HANYA dengan objek JSON hasil perbaikan.',
    '',
    'JSON SEBELUMNYA:',
    previousJson.trim(),
    '',
    'NASKAH ASLI:',
    script.trim(),
  ].join('\n');
}

// ---------- Mode Otomatis prompt builders ----------

export function buildAutoStudySystemInstruction(): string {
  return [
    'Kamu adalah sutradara seni & cerita untuk mode "Otomatis" UsupStudioRendering 9:16.',
    'Tugasmu: pelajari naskah secara menyeluruh lalu rancang panduan visual lengkap agar tokoh, tempat, dan benda konsisten di semua adegan.',
    'Balas HANYA dengan satu objek JSON valid tanpa teks pengantar atau blok markdown.',
    '',
    'Skema keluaran JSON WAJIB:',
    '{',
    '  "judul": "Judul singkat menarik",',
    '  "ringkasan": "Ringkasan alur cerita 1-2 kalimat",',
    '  "suasana": "Mood/suasana utama (mis. hangat nostalgik, misterius hujan malam, ceria kartun)",',
    '  "gaya_visual": {',
    '    "nama": "Nama gaya (mis. ilustrasi flat sinematik, cat air hangat, noir kontras tinggi)",',
    '    "palet": ["#hex1", "#hex2", "#hex3", "#hex4", "#hex5"],',
    '    "pencahayaan": "Arah & kualitas cahaya agar tokoh tetap terbaca jelas",',
    '    "efek": "Partikel/atmosfer (mis. hujan halus, kunang-kunang, debu sinar matahari, kabut tipis)"',
    '  },',
    '  "tokoh": [',
    '    {',
    '      "id": "snake_case_pendek",',
    '      "nama": "Nama tokoh",',
    '      "peran": "Peran singkat",',
    '      "ciri_tetap": "Ciri fisik & pakaian tetap yang wajib sama di tiap adegan (warna kulit, rambut, model & warna baju, aksesori khas, postur)"',
    '    }',
    '  ],',
    '  "tempat": [',
    '    {',
    '      "id": "snake_case_pendek",',
    '      "nama": "Nama lokasi",',
    '      "deskripsi": "Ciri arsitektur/alam, warna dominan, latar depan/tengah/belakang, pencahayaan"',
    '    }',
    '  ],',
    '  "benda": [',
    '    {',
    '      "id": "snake_case_pendek",',
    '      "nama": "Nama benda penting",',
    '      "deskripsi": "Bentuk, warna, dan ukuran khas benda"',
    '    }',
    '  ],',
    '  "adegan": [',
    '    {',
    '      "nomor": 1,',
    '      "durasi": 3,',
    '      "tempat": "id tempat",',
    '      "tokoh": ["id tokoh"],',
    '      "benda": ["id benda"],',
    '      "kamera": "lebar|sedang|dekat|zoom_masuk|geser_kiri|geser_kanan",',
    '      "aksi": "Deskripsi singkat aksi tokoh dan komposisi visual",',
    '      "dialog": ["1 kalimat pendek subtitle bahasa Indonesia"]',
    '    }',
    '  ]',
    '}',
    'Buat 3 sampai 8 adegan yang mengalir jelas, durasi tiap adegan antara 2.5 hingga 5 detik, dan pastikan semua tokoh memiliki ciri_tetap yang sangat konkret.',
  ].join('\n');
}

export function buildAutoStudyPrompt(
  script: string,
  reusedSkill?: { name: string; skillMd: string; sampleJson: string },
): string {
  const parts = [
    'Pelajari naskah cerita berikut dan buat daftar tokoh (ciri tetap), tempat, benda, suasana, gaya visual yang cocok, serta rencana tiap adegan.',
  ];
  if (reusedSkill) {
    parts.push(
      '',
      `CATATAN BAGIAN 2: Kita AKAN MEMAKAI ULANG skill "${reusedSkill.name}" yang sudah ada agar tokoh dan tempat tetap konsisten.`,
      'Sesuaikan id tokoh, tempat, dan benda pada rencana adegan dengan definisi di SKILL.md dan contoh.json berikut (tambahkan adegan baru sesuai naskah Bagian 2):',
      '--- SKILL.md ---',
      reusedSkill.skillMd.slice(0, 8000),
      '--- contoh.json ---',
      reusedSkill.sampleJson.slice(0, 8000),
    );
  }
  parts.push('', 'NASKAH:', script.trim());
  return parts.join('\n');
}

export function buildAutoSkillSystemInstruction(
  bebasTemplate: {
    skillMd: string;
    engineJs: string;
    sampleJson: string;
  },
  compact = false,
): string {
  const header = [
    'Kamu adalah pembuat skill animasi HTML5 Canvas 2D vertikal 9:16 untuk UsupStudioRendering.',
    'Buat SATU skill BARU khusus naskah & hasil tahap 1 (gambar seluruh tokoh, tempat, dan benda secara khusus, bukan generik).',
    '',
    'KONTRAK WAJIB engine.js:',
    '- Kanvas HTML selalu memiliki id="c" (jangan buat canvas pengganti).',
    '- Wajib mendefinisikan fungsi global: async function siapkan(cerita, fonts) { ... }',
    '- Wajib mendefinisikan fungsi global: function gambar(t) { ... } (deterministik pada waktu t dalam detik).',
    '- DILARANG fetch, XMLHttpRequest, WebSocket, URL eksternal, Math.random(), atau tag </script>. Gunakan hash deterministik __hash(seed).',
    '- Layer rapi: latar gradien + elemen tempat, bayangan kaki, tokoh sesuai ciri_tetap (animasi napas/jalan/bicara), benda penting cerita, partikel suasana, subtitle kontras di y=0.80..0.86.',
    compact
      ? '- Kode JS bersih tanpa error sintaks (ringkas sekitar 90-150 baris namun semua tokoh, tempat, benda & subtitle tergambar jelas).'
      : '- Kode JS bersih tanpa error sintaks (sekitar 180-320 baris).',
    '',
    'KONTRAK WAJIB contoh.json:',
    '- { ukuran: [720, 1280], fps: 24, judul, gaya, tokoh, shots: [ { durasi (>0), tempat, kamera, teks: [...], aktor: [...] } ] }',
    '',
    'Balas HANYA satu objek JSON valid:',
    '{ "nama": "Nama singkat", "skillMd": "Markdown singkat skema, tokoh, tempat, benda", "engineJs": "Kode JS murni engine.js", "sampleJson": { ...minimal 2 shot... } }',
  ];

  if (compact) {
    header.push(
      '',
      '=== RINGKASAN POLA SKILL "bebas" ===',
      'let _st = null, _c = null, _ctx = null, _W = 720, _H = 1280, _font = "sans-serif";',
      'function __hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); }',
      'async function siapkan(cerita, fonts) {',
      '  _st = cerita || { ukuran:[720,1280], fps:24, shots:[] };',
      '  _W = (_st.ukuran && _st.ukuran[0]) || 720; _H = (_st.ukuran && _st.ukuran[1]) || 1280;',
      '  _c = document.getElementById("c"); _c.width = _W; _c.height = _H; _ctx = _c.getContext("2d");',
      '  if (fonts && fonts.judul) _font = fonts.judul;',
      '}',
      'function _cariShot(t) { let acc = 0; const s = _st.shots || []; for (let i = 0; i < s.length; i++) { const d = Math.max(0.5, Number(s[i].durasi) || 3); if (t < acc + d || i === s.length - 1) return { shot: s[i], idx: i, local: Math.max(0, t - acc), dur: d }; acc += d; } return { shot: { durasi: 3, teks: [] }, idx: 0, local: 0, dur: 3 }; }',
      'function gambar(t) { /* panggil _cariShot(t), gambar latar, benda, tokoh sesuai ciri_tetap, partikel, dan subtitle outlined di bawah */ }',
    );
    return header.join('\n');
  }

  header.push(
    '',
    '=== CONTOH DASAR: SKILL "bebas" ===',
    '--- bebas/SKILL.md ---',
    bebasTemplate.skillMd,
    '--- bebas/contoh.json ---',
    bebasTemplate.sampleJson,
    '--- bebas/engine.js ---',
    bebasTemplate.engineJs,
  );
  return header.join('\n');
}

export function buildAutoSkillPrompt(script: string, studyJson: string, compact = false): string {
  const safeStudy = compact ? studyJson.trim().slice(0, 4500) : studyJson.trim();
  const safeScript = compact ? script.trim().slice(0, 3500) : script.trim();
  return [
    'Buat skill baru khusus cerita ini berdasarkan hasil tahap 1 (pelajari naskah) berikut.',
    'Pastikan SETIAP tokoh (dengan ciri_tetap masing-masing), SETIAP tempat, dan SETIAP benda penting digambar dengan fungsi gambar khusus di engine.js.',
    'Pastikan warna, suasana, dan pencahayaan sesuai gaya_visual yang telah dirancang.',
    '',
    'HASIL TAHAP 1 (STUDI NASKAH):',
    safeStudy,
    '',
    'NASKAH ASLI:',
    safeScript,
  ].join('\n');
}

export function buildAutoJsonWithStudyPrompt(script: string, studyJson: string): string {
  return [
    'Ubah naskah berikut menjadi JSON cerita lengkap memakai SKILL.md dan contoh.json skill ini.',
    'Ikuti rencana tiap adegan, ciri tokoh, tempat, benda, dan suasana dari hasil studi tahap 1 agar konsisten.',
    'Pastikan setiap shot punya "durasi" > 0, dialog/subtitle bahasa Indonesia yang pendek dan jelas, serta posisi tokoh aman di dalam layar 9:16.',
    'Balas HANYA dengan objek JSON valid tanpa teks tambahan atau markdown.',
    '',
    'STUDI NASKAH & RENCANA ADEGAN:',
    studyJson.trim(),
    '',
    'NASKAH:',
    script.trim(),
  ].join('\n');
}

export function buildAutoReviewSystemInstruction(): string {
  return [
    'Kamu adalah sutradara QA visual untuk video animasi 2D vertikal 9:16 buatan mode "Otomatis" UsupStudioRendering.',
    'Tugasmu: periksa gambar tangkapan layar dari TENGAH setiap adegan (hasil render di iframe sandbox) lalu bandingkan dengan naskah asli, rencana studi, JSON cerita saat ini, dan kode engine.js saat ini.',
    '',
    'Periksa 5 hal penting pada SETIAP adegan:',
    '1. KESESUAIAN NASKAH: apakah tokoh, tempat, benda penting, aksi, dan ekspresi cocok dengan naskah?',
    '2. KONSISTENSI TOKOH & TEMPAT: apakah ciri tetap tokoh (warna baju, rambut, aksesori) dan bentuk tempat konsisten?',
    '3. KOMPOSISI 9:16: apakah ada tokoh terpotong tepi layar, menumpuk berantakan, atau melayang tidak wajar?',
    '4. KETERBACAAN & SUBTITLE: apakah adegan terlalu gelap, warna bertabrakan, atau teks subtitle menutupi wajah?',
    '5. KUALITAS VISUAL: apakah ada layar kosong/hitam/error gambar atau benda yang belum tergambar jelas?',
    '',
    'Kamu boleh memperbaiki "story" (JSON cerita), dan/atau "engineJs" (jika bug visual/gambar ada di kode rendering).',
    'Jika kamu menyertakan "engineJs", pastikan tetap memenuhi kontrak: canvas id "c", async function siapkan(cerita, fonts), function gambar(t), tanpa fetch/URL eksternal/Math.random().',
    'Jika semua adegan sudah baik dan sesuai naskah, isi "perlu_perbaikan": false.',
    '',
    'Balas HANYA dengan satu objek JSON valid berformat:',
    '{',
    '  "perlu_perbaikan": true atau false,',
    '  "ringkasan": "Ringkasan temuan singkat dalam Bahasa Indonesia",',
    '  "perubahan": [',
    '    { "shot": 1, "masalah": "singkat", "tindakan": "Apa yang diperbaiki" }',
    '  ],',
    '  "story": { ...objek JSON cerita lengkap hasil perbaikan (wajib ada jika perlu_perbaikan true)... },',
    '  "engineJs": "Kode engine.js lengkap hasil perbaikan jika memang perlu mengubah gambar/kode (atau kosong/tidak diisi jika cukup ubah story)"',
    '}',
  ].join('\n');
}

export function buildAutoReviewPrompt(
  script: string,
  studyJson: string,
  skillMd: string,
  currentJson: string,
  currentEngineJs: string,
  round: number,
  maxRounds: number,
  compact = false,
): string {
  return [
    `Ini pemeriksaan visual sandbox putaran ${round}/${maxRounds}.`,
    'Bandingkan setiap gambar adegan di atas dengan naskah asli dan rencana studi.',
    'Perbaiki kesalahan yang paling nyata agar hasilnya rapi, jelas, konsisten, dan sesuai cerita.',
    '',
    'STUDI NASKAH:',
    studyJson.slice(0, compact ? 2_500 : 12_000),
    '',
    'SKILL.md:',
    skillMd.slice(0, compact ? 1_500 : 8_000),
    '',
    'NASKAH ASLI:',
    compact ? script.trim().slice(0, 2_500) : script.trim(),
    '',
    'JSON CERITA SAAT INI:',
    compact ? currentJson.trim().slice(0, 6_000) : currentJson.trim(),
    '',
    'engine.js SAAT INI:',
    currentEngineJs.slice(0, compact ? 9_000 : 40_000),
  ].join('\n');
}

export function buildAutoRevisionSystemInstruction(): string {
  return [
    'Kamu adalah asisten revisi video animasi 2D vertikal 9:16 untuk UsupStudioRendering.',
    'Pengguna memberikan permintaan revisi dengan kalimat biasa Bahasa Indonesia.',
    'Tugasmu: terapkan permintaan revisi secara akurat pada "story" (JSON cerita) dan/atau "engineJs" (jika revisi menyangkut desain tokoh, warna pakaian tetap, bentuk tempat/benda, pencahayaan, atau efek gambar).',
    'Jika menyertakan "engineJs", wajib tetap memenuhi kontrak: canvas id "c", async function siapkan(cerita, fonts), function gambar(t), tanpa fetch/URL eksternal/Math.random().',
    'Pertahankan konsistensi tokoh dan adegan lain yang tidak diminta diubah.',
    '',
    'Balas HANYA dengan satu objek JSON valid berformat:',
    '{',
    '  "ringkasan": "Penjelasan singkat apa saja yang telah diubah dalam Bahasa Indonesia",',
    '  "ubahEngine": true atau false,',
    '  "story": { ...objek JSON cerita lengkap yang sudah diperbarui... },',
    '  "engineJs": "Kode engine.js lengkap yang sudah diperbarui (wajib diisi jika ubahEngine true, atau kosong jika tidak berubah)"',
    '}',
  ].join('\n');
}

export function buildAutoRevisionPrompt(
  instruction: string,
  script: string,
  studyJson: string,
  skillMd: string,
  currentJson: string,
  currentEngineJs: string,
  compact = false,
): string {
  return [
    'PERMINTAAN REVISI PENGGUNA:',
    instruction.trim(),
    '',
    'NASKAH ASLI:',
    compact ? script.trim().slice(0, 2_500) : script.trim(),
    '',
    'STUDI NASKAH:',
    studyJson.slice(0, compact ? 2_500 : 10_000),
    '',
    'SKILL.md:',
    skillMd.slice(0, compact ? 1_500 : 8_000),
    '',
    'JSON CERITA SAAT INI:',
    compact ? currentJson.trim().slice(0, 6_000) : currentJson.trim(),
    '',
    'engine.js SAAT INI:',
    currentEngineJs.slice(0, compact ? 9_000 : 40_000),
  ].join('\n');
}

// ---------- ElevenLabs v4 VO Script prompt builders ----------

const VO_STYLE_DESCRIPTIONS: Record<string, string> = {
  auto: 'Otomatis ikuti suasana & genre dari naskah utama (pilih intonasi paling natural).',
  sinematik: 'Narator film sinematik — dalam, tenang, penuh tekanan emosional, dengan jeda dramatis.',
  hangat: 'Bercerita hangat & akrab — seperti teman dekat yang mengisahkan cerita menyentuh hati.',
  horor: 'Horor & menegangkan — suara rendah, berbisik di momen puncak, jeda hening untuk membangun rasa takut.',
  energik: 'Energik & cepat — cocok untuk video pendek vertikal, ritme hidup, ekspresif dan menarik perhatian.',
};

export function buildVoScriptSystemInstruction(): string {
  return [
    'Kamu adalah penulis naskah Voice Over (VO) profesional khusus **ElevenLabs v4** untuk video pendek vertikal 9:16 berbahasa Indonesia.',
    'Tugasmu: ubah naskah utama menjadi **script VO yang siap langsung ditempel ke ElevenLabs v4**, tetap setia pada alur, makna, dan urutan adegan naskah utama.',
    '',
    'ATURAN FORMAT ELEVENLABS v4 (WAJIB DIPATUHI):',
    '1. Gunakan **audio tags dalam tanda kurung siku huruf kecil** `[...]` yang disisipkan langsung di depan atau tengah kalimat untuk mengarahkan emosi, tempo, jeda, dan reaksi manusia.',
    '   Contoh tag resmi ElevenLabs v4:',
    '   - Emosi: `[curious]`, `[excited]`, `[sad]`, `[sarcastic]`, `[warmly]`, `[nervous]`, `[hopeful]`, `[serious]`',
    '   - Pengucapan/tempo: `[whispers]`, `[softly]`, `[slowly]`, `[rushed]`, `[shouting]`, `[low, steady voice]`',
    '   - Reaksi manusia: `[sighs]`, `[laughs]`, `[nervous laugh]`, `[clears throat]`, `[gasps]`, `[gulps]`',
    '   - Jeda alami: `[short pause]`, `[pause]`, `[long pause]`',
    '   - Deskripsi gaya bebas singkat: `[soft, reflective tone]` atau `[restrained urgency]`',
    '2. **DILARANG keras memakai tag SSML** seperti `<break time="1s"/>`, `<prosody>`, atau tag XML/HTML apa pun karena ElevenLabs v4 tidak mendukung SSML.',
    '3. Gunakan tanda baca alami (`...`, `—`, `,`, `.`, `?`, `!`) untuk membantu irama napas.',
    '4. Gunakan tag secukupnya — **maksimal 1 tag per kalimat** agar suara terdengar alami dan tidak melompat-lompat.',
    '5. Isi `script_vo` harus **100% bersih dan siap ditempel langsung ke ElevenLabs v4**: TANPA judul markdown (`#`), TANPA bintang (`**`), TANPA nomor adegan (`Adegan 1:`), TANPA catatan sutradara di luar `[...]`.',
    '6. Bahasa ucapan VO tetap **Bahasa Indonesia yang natural, mengalir, enak didengar saat dibacakan** (bukan kaku seperti laporan tertulis). Audio tag di dalam `[...]` ditulis dalam bahasa Inggris huruf kecil agar dikenali paling akurat oleh ElevenLabs v4.',
    '7. Jika ada data rencana/JSON adegan, susun `segmen[]` yang selaras urutan & perkiraan durasi tiap adegan (isi `script_vo` merupakan gabungan mengalir seluruh segmen dengan jeda alami).',
    '8. Untuk mode `dialog` (multi-tokoh), sertakan nama tokoh singkat di awal baris dengan gaya `Nama: [tag] dialog`, sedangkan untuk mode `narasi` (default, narator tunggal), tulis mengalir tanpa label nama pembicara.',
    '',
    'Balas HANYA dengan satu objek JSON valid tanpa blok markdown:',
    '{',
    '  "judul": "Judul singkat cerita",',
    '  "gaya_suara": "Saran karakter suara ElevenLabs v4 singkat (mis. Narator pria hangat, stabil, tempo sedang)",',
    '  "script_vo": "Teks VO lengkap siap tempel ke ElevenLabs v4 dengan audio tag [...]...",',
    '  "segmen": [',
    '    { "adegan": 1, "durasi": 3.0, "teks_vo": "[curious] Kalimat VO untuk adegan 1..." }',
    '  ]',
    '}',
  ].join('\n');
}

export function buildVoScriptPrompt(
  script: string,
  options?: {
    studyJson?: string;
    storyJson?: string;
    voiceStyle?: string;
    voMode?: 'narasi' | 'dialog';
  },
): string {
  const styleKey = options?.voiceStyle && options.voiceStyle in VO_STYLE_DESCRIPTIONS
    ? options.voiceStyle
    : 'auto';
  const modeLabel =
    options?.voMode === 'dialog'
      ? 'Multi-tokoh (dialog dengan label nama tokoh singkat sebelum kalimat)'
      : 'Narator tunggal (mengalir tanpa label nama pembicara, siap satu kali generate)';

  const parts = [
    'Buat script Voice Over (VO) siap tempel untuk **ElevenLabs v4** yang mengikuti naskah utama di bawah ini.',
    `Gaya suara: ${VO_STYLE_DESCRIPTIONS[styleKey]}`,
    `Format penyampaian: ${modeLabel}`,
  ];

  if (options?.storyJson && options.storyJson.trim()) {
    parts.push(
      '',
      'REFERENSI JSON ADEGAN & DURASI VIDEO (sesuaikan panjang kalimat VO agar pas dengan durasi tiap adegan):',
      options.storyJson.slice(0, 16_000),
    );
  } else if (options?.studyJson && options.studyJson.trim()) {
    parts.push(
      '',
      'REFERENSI STUDI NASKAH & RENCANA ADEGAN:',
      options.studyJson.slice(0, 12_000),
    );
  }

  parts.push('', 'NASKAH UTAMA:', script.trim());
  return parts.join('\n');
}
