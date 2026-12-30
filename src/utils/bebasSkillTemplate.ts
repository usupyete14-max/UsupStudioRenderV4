export interface BebasSkillTemplate {
  name: string;
  skillMd: string;
  engineJs: string;
  sampleJson: string;
}

const BEBAS_SKILL_MD = `# Skill Bebas (Contoh Dasar)

Skill dasar animasi 2D vertikal 9:16 (\`720x1280\`) tanpa dependensi eksternal dan tanpa akses jaringan.
Gunakan struktur ini sebagai acuan dasar saat membuat skill baru khusus sebuah naskah cerita.

## Kontrak Wajib \`engine.js\`
- Kanvas HTML memiliki \`id="c"\`.
- Menyediakan fungsi \`async function siapkan(cerita, fonts)\` untuk menerima objek JSON cerita dan menyiapkan ukuran kanvas serta data prahitung.
- Menyediakan fungsi \`function gambar(t)\` (deterministik berdasarkan waktu \`t\` dalam detik) yang menggambar seluruh frame saat itu.
- Dilarang memakai \`Math.random()\`, \`fetch\`, \`XMLHttpRequest\`, URL gambar/font eksternal, atau DOM luar iframe. Gunakan fungsi hash deterministik.

## Struktur JSON Cerita
- \`ukuran\`: \`[720, 1280]\`
- \`fps\`: \`24\`
- \`judul\`: Judul singkat video
- \`gaya\`: Pengaturan palet warna (\`langitAtas\`, \`langitBawah\`, \`tanah\`, \`aksen\`, \`teksWarna\`, \`teksTepi\`, \`vinyet\`, \`partikel\`)
- \`tokoh\`: Daftar tokoh dengan ciri visual tetap (warna kulit, baju, celana, rambut, aksesori, tinggi)
- \`shots\`: Array adegan (minimal 1). Setiap shot wajib memiliki:
  - \`durasi\`: angka > 0 (detik)
  - \`latar\`: nama lokasi
  - \`kamera\`: \`"lebar"\` | \`"sedang"\` | \`"dekat"\` | \`"zoom_masuk"\` | \`"geser_kiri"\` | \`"geser_kanan"\`
  - \`aktor\`: array penempatan tokoh (\`id\`, \`x\`, \`y\`, \`skala\`, \`arah\`, \`aksi\`, \`ekspresi\`, \`bicara\`)
  - \`properti\`: array benda penting di adegan
  - \`teks\`: array kalimat pendek subtitle (posisi aman bawah \`y >= 0.78\`)
`;

const BEBAS_SAMPLE_JSON = JSON.stringify(
  {
    ukuran: [720, 1280],
    fps: 24,
    judul: 'Contoh Dasar Bebas',
    gaya: {
      langitAtas: '#1d3557',
      langitBawah: '#f4a261',
      tanah: '#2b2d42',
      aksen: '#ffd23f',
      teksWarna: '#ffffff',
      teksTepi: '#14110f',
      vinyet: 0.42,
      partikel: { jenis: 'kunang', warna: '#ffe28a', jumlah: 28 },
    },
    tokoh: {
      raka: {
        nama: 'Raka',
        kulit: '#d6a27e',
        rambut: '#1f1916',
        baju: '#2a9d8f',
        celana: '#264653',
        aksesori: 'tas',
      },
      nina: {
        nama: 'Nina',
        kulit: '#e2b492',
        rambut: '#2e1d16',
        baju: '#e76f51',
        celana: '#3a3240',
        aksesori: 'syal',
      },
    },
    shots: [
      {
        durasi: 3,
        latar: 'taman_senja',
        kamera: 'lebar',
        suasana: 'senja',
        aktor: [
          { id: 'raka', x: 0.34, y: 0.74, skala: 1, arah: 1, aksi: 'diam', ekspresi: 'senang', bicara: true },
          { id: 'nina', x: 0.66, y: 0.74, skala: 0.96, arah: -1, aksi: 'lambai', ekspresi: 'senang', bicara: false },
        ],
        properti: [{ jenis: 'bangku', x: 0.5, y: 0.72 }],
        teks: ['Senja turun perlahan di tepi taman.'],
      },
      {
        durasi: 3.5,
        latar: 'taman_senja',
        kamera: 'zoom_masuk',
        suasana: 'senja',
        aktor: [
          { id: 'raka', x: 0.38, y: 0.75, skala: 1.12, arah: 1, aksi: 'tunjuk', ekspresi: 'mikir', bicara: false },
          { id: 'nina', x: 0.62, y: 0.75, skala: 1.08, arah: -1, aksi: 'diam', ekspresi: 'kaget', bicara: true },
        ],
        properti: [{ jenis: 'lampu_taman', x: 0.2, y: 0.68 }],
        teks: ['Lihat di sana, cahaya itu bergerak!'],
      },
    ],
  },
  null,
  2,
);

const BEBAS_ENGINE_JS = `let __cerita = null;
let __timeline = [];
let __totalDurasi = 1;
let __W = 720;
let __H = 1280;
let __ctx = null;

function __hash(n) {
  var s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function __clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function __wrapText(ctx, text, maxW) {
  var words = String(text || '').trim().split(/\\s+/);
  var lines = [];
  var line = '';
  for (var i = 0; i < words.length; i++) {
    var test = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function siapkan(cerita, fonts) {
  __cerita = cerita || { shots: [{ durasi: 3 }] };
  var canvas = document.getElementById('c');
  __W = canvas.width || ((__cerita.ukuran && __cerita.ukuran[0]) || 720);
  __H = canvas.height || ((__cerita.ukuran && __cerita.ukuran[1]) || 1280);
  __ctx = canvas.getContext('2d');
  __timeline = [];
  var acc = 0;
  var shots = Array.isArray(__cerita.shots) ? __cerita.shots : [];
  for (var i = 0; i < shots.length; i++) {
    var d = Math.max(0.1, Number(shots[i].durasi) || 3);
    __timeline.push({ start: acc, end: acc + d, durasi: d, shot: shots[i], index: i });
    acc += d;
  }
  __totalDurasi = Math.max(0.1, acc);
}

function __drawBackground(ctx, w, h, gaya, shot, tLocal) {
  var sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
  sky.addColorStop(0, (gaya && gaya.langitAtas) || '#1d3557');
  sky.addColorStop(1, (gaya && gaya.langitBawah) || '#f4a261');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Matahari / bulan
  var orbX = w * 0.5 + Math.sin(tLocal * 0.15) * w * 0.04;
  var orbY = h * 0.34;
  var orbGrad = ctx.createRadialGradient(orbX, orbY, w * 0.02, orbX, orbY, w * 0.24);
  orbGrad.addColorStop(0, 'rgba(255, 244, 210, 0.95)');
  orbGrad.addColorStop(0.35, 'rgba(255, 200, 110, 0.35)');
  orbGrad.addColorStop(1, 'rgba(255, 200, 110, 0)');
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(orbX, orbY, w * 0.24, 0, Math.PI * 2);
  ctx.fill();

  // Bukit berlapis
  ctx.fillStyle = 'rgba(28, 36, 56, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.64);
  for (var x = 0; x <= w; x += w / 16) {
    var yh = h * 0.56 + Math.sin(x * 0.008 + 1.2) * h * 0.045;
    ctx.lineTo(x, yh);
  }
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Lantai / tanah
  ctx.fillStyle = (gaya && gaya.tanah) || '#2b2d42';
  ctx.fillRect(0, h * 0.64, w, h * 0.36);

  // Sorotan garis cakrawala
  ctx.fillStyle = 'rgba(255, 224, 150, 0.12)';
  ctx.fillRect(0, h * 0.64, w, h * 0.015);
}

function __drawProp(ctx, prop, w, h, s) {
  var px = (Number(prop.x) || 0.5) * w;
  var py = (Number(prop.y) || 0.72) * h;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(s, s);
  if (prop.jenis === 'lampu_taman') {
    ctx.fillStyle = '#1b1f27';
    ctx.fillRect(-5, -180, 10, 180);
    ctx.beginPath();
    ctx.arc(0, -190, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9a8';
    ctx.fill();
    var lg = ctx.createRadialGradient(0, -190, 8, 0, -190, 95);
    lg.addColorStop(0, 'rgba(255, 232, 160, 0.5)');
    lg.addColorStop(1, 'rgba(255, 232, 160, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(0, -190, 95, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Bangku / benda umum
    ctx.fillStyle = '#5c4033';
    ctx.fillRect(-75, -45, 150, 18);
    ctx.fillRect(-70, -78, 140, 22);
    ctx.fillStyle = '#2d2420';
    ctx.fillRect(-62, -27, 10, 42);
    ctx.fillRect(52, -27, 10, 42);
  }
  ctx.restore();
}

function __drawCharacter(ctx, spec, placement, w, h, t) {
  var baseScale = (w / 720) * (Number(placement.skala) || 1);
  var cx = (Number(placement.x) || 0.5) * w;
  var cy = (Number(placement.y) || 0.74) * h;
  var dir = (Number(placement.arah) || 1) >= 0 ? 1 : -1;
  var aksi = placement.aksi || 'diam';
  var bob = Math.sin(t * 3.2 + cx * 0.01) * 4;
  var walk = aksi === 'jalan' ? Math.sin(t * 8) * 18 : 0;
  var wave = aksi === 'lambai' ? Math.sin(t * 7) * 0.55 - 1.2 : 0;
  var talk = placement.bicara ? Math.abs(Math.sin(t * 14)) * 7 : 0;

  var kulit = (spec && spec.kulit) || '#d9a47e';
  var rambut = (spec && spec.rambut) || '#201916';
  var baju = (spec && spec.baju) || '#2a9d8f';
  var celana = (spec && spec.celana) || '#264653';

  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(dir * baseScale, baseScale);

  // Bayangan kaki
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 46, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Kaki
  ctx.strokeStyle = celana;
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, -75);
  ctx.lineTo(-18 + walk, 6);
  ctx.moveTo(14, -75);
  ctx.lineTo(18 - walk, 6);
  ctx.stroke();

  // Badan
  ctx.fillStyle = baju;
  ctx.strokeStyle = '#181412';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-34, -172, 68, 108, 22);
  ctx.fill();
  ctx.stroke();

  // Lengan belakang & depan
  ctx.strokeStyle = kulit;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(-30, -152);
  ctx.lineTo(-48 - walk * 0.5, -88);
  ctx.stroke();

  ctx.save();
  ctx.translate(30, -152);
  ctx.rotate(aksi === 'tunjuk' ? -1.15 : wave);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(18, 62);
  ctx.stroke();
  ctx.restore();

  // Kepala
  ctx.fillStyle = kulit;
  ctx.strokeStyle = '#181412';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, -216, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rambut
  ctx.fillStyle = rambut;
  ctx.beginPath();
  ctx.arc(0, -226, 44, Math.PI * 0.92, Math.PI * 2.08);
  ctx.fill();

  // Wajah
  ctx.fillStyle = '#181412';
  var ekspresi = placement.ekspresi || 'senang';
  if (ekspresi === 'kaget') {
    ctx.beginPath();
    ctx.arc(-12, -218, 6, 0, Math.PI * 2);
    ctx.arc(16, -218, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(2, -196, 8, 9 + talk * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(-12, -216, 4.5, 0, Math.PI * 2);
    ctx.arc(16, -216, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#181412';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (talk > 2) {
      ctx.fillStyle = '#4a1d1f';
      ctx.ellipse(2, -198, 9, 4 + talk * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (ekspresi === 'mikir') {
      ctx.moveTo(-8, -198);
      ctx.lineTo(12, -200);
      ctx.stroke();
    } else {
      ctx.arc(2, -204, 12, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function __drawParticles(ctx, w, h, p, t) {
  if (!p || !p.jumlah) return;
  var count = Math.min(180, Math.max(0, Number(p.jumlah) || 0));
  var color = p.warna || '#ffe28a';
  ctx.save();
  for (var i = 0; i < count; i++) {
    var seed = i * 17.31;
    var bx = __hash(seed) * w;
    var by = __hash(seed + 4.1) * h;
    if (p.jenis === 'hujan') {
      var ry = (by + t * 540 * (0.7 + __hash(seed + 9) * 0.6)) % h;
      var rx = (bx - t * 65) % w;
      if (rx < 0) rx += w;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.38;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 26);
      ctx.stroke();
    } else {
      var fx = (bx + Math.sin(t * 0.9 + seed) * 26 + w) % w;
      var fy = (by - t * 18 * (0.5 + __hash(seed + 2.2)) + h * 10) % h;
      var alpha = 0.3 + 0.55 * Math.abs(Math.sin(t * 2.2 + seed));
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.5 + __hash(seed + 5.7) * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function __drawSubtitle(ctx, w, h, teksList, gaya, progress) {
  if (!Array.isArray(teksList) || teksList.length === 0) return;
  var idx = Math.min(teksList.length - 1, Math.floor(progress * teksList.length));
  var text = String(teksList[idx] || '').trim();
  if (!text) return;

  var scale = w / 720;
  var fontSize = Math.round(42 * scale);
  ctx.save();
  ctx.font = '800 ' + fontSize + 'px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  var lines = __wrapText(ctx, text, w * 0.84);
  var lineH = fontSize * 1.24;
  var startY = h * 0.82 - ((lines.length - 1) * lineH) / 2;

  ctx.strokeStyle = (gaya && gaya.teksTepi) || '#14110f';
  ctx.lineWidth = Math.max(4, Math.round(9 * scale));
  ctx.lineJoin = 'round';
  ctx.fillStyle = (gaya && gaya.teksWarna) || '#ffffff';

  for (var i = 0; i < lines.length; i++) {
    var ly = startY + i * lineH;
    ctx.strokeText(lines[i], w / 2, ly);
    ctx.fillText(lines[i], w / 2, ly);
  }
  ctx.restore();
}

function gambar(t) {
  if (!__ctx || !__cerita) return;
  var ctx = __ctx;
  var w = __W;
  var h = __H;
  var time = __clamp(Number(t) || 0, 0, __totalDurasi);

  var entry = __timeline[0];
  for (var i = 0; i < __timeline.length; i++) {
    if (time >= __timeline[i].start && time <= __timeline[i].end) {
      entry = __timeline[i];
      break;
    }
  }
  if (!entry) return;
  var shot = entry.shot || {};
  var tLocal = time - entry.start;
  var p = __clamp(tLocal / entry.durasi, 0, 1);
  var gaya = Object.assign({}, __cerita.gaya || {}, shot.gaya || {});

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  // Transformasi kamera sederhana
  var zoom = 1;
  var panX = 0;
  if (shot.kamera === 'zoom_masuk') zoom = 1 + p * 0.08;
  else if (shot.kamera === 'dekat') zoom = 1.12;
  else if (shot.kamera === 'geser_kiri') panX = (0.5 - p) * w * 0.04;
  else if (shot.kamera === 'geser_kanan') panX = (p - 0.5) * w * 0.04;

  ctx.translate(w / 2 + panX, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-w / 2, -h / 2);

  __drawBackground(ctx, w, h, gaya, shot, tLocal);

  var props = Array.isArray(shot.properti) ? shot.properti : [];
  for (var pr = 0; pr < props.length; pr++) {
    __drawProp(ctx, props[pr], w, h, w / 720);
  }

  var aktorList = Array.isArray(shot.aktor) ? shot.aktor : [];
  var tokohMap = (__cerita.tokoh && typeof __cerita.tokoh === 'object') ? __cerita.tokoh : {};
  for (var a = 0; a < aktorList.length; a++) {
    var placement = aktorList[a];
    if (!placement) continue;
    __drawCharacter(ctx, tokohMap[placement.id], placement, w, h, time);
  }

  __drawParticles(ctx, w, h, gaya.partikel, time);
  ctx.restore();

  // Vinyet lembut
  var vigAlpha = gaya && typeof gaya.vinyet === 'number' ? __clamp(gaya.vinyet, 0, 0.78) : 0.35;
  if (vigAlpha > 0) {
    var vg = ctx.createRadialGradient(w / 2, h / 2, w * 0.32, w / 2, h / 2, h * 0.65);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,' + vigAlpha + ')');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  __drawSubtitle(ctx, w, h, shot.teks, gaya, p);
}
`;

export const BEBAS_SKILL_TEMPLATE: BebasSkillTemplate = {
  name: 'Bebas (Contoh Dasar)',
  skillMd: BEBAS_SKILL_MD,
  engineJs: BEBAS_ENGINE_JS,
  sampleJson: BEBAS_SAMPLE_JSON,
};
