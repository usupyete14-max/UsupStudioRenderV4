# Panduan Format `cerita.json` (Gaya Visual & Adegan)

Mesin animasi **Studio Cerita 9:16** sekarang mengatur seluruh gaya visual langsung dari JSON melalui blok `"gaya"`. Semua field di dalam `"gaya"` bersifat **opsional** — jika tidak ditulis, tampilan akan memakai pengaturan bawaan yang sama persis seperti sebelumnya.

Anda dapat menaruh `"gaya"` di:
- **Akar JSON** (berlaku untuk seluruh video), dan/atau
- **Di dalam masing-masing `shot`** (menimpa bagian yang ditulis saja untuk adegan tersebut; khusus `"partikel"`, array di level shot menggantikan array root — isi `[]` untuk mematikan partikel pada shot itu).

---

## Pilihan Tempat / Lokasi (`"latar"`)

Agar lokasi 3D menyesuaikan isi naskah dan **tidak selalu di sawah**, atur field opsional `"latar"` di:
- **Akar JSON** (lokasi utama seluruh video), dan/atau
- **Di dalam masing-masing `shot`** (mengganti lokasi khusus untuk adegan tersebut, misalnya dari `"dapur"` pindah ke `"hutan"` atau `"kosong"` saat layar gelap).

Jika `"latar"` tidak ditulis, mesin memakai `"sawah"` (bawaan lama).

| Nilai `"latar"` | Isi Lingkungan 3D | Cocok Untuk |
| --- | --- | --- |
| `"sawah"` | Sawah hijau, kolam teratai, rumah desa, pohon kelapa, pagar bambu, kupu-kupu. | Cerita desa, petani, pagi/sore di pedesaan. |
| `"dapur"` | Lantai keramik kotak, meja konter, kompor + panci, bak cuci, rak piring, kulkas, **pintu kayu**, jendela malam, meja makan, lampu gantung. | Adegan memasak, percakapan keluarga, horor rumah/dapur, ketukan pintu. |
| `"rumah"` / `"dalam_rumah"` | Ruang tamu lantai papan kayu, karpet tenun, sofa, meja tamu, rak buku, lukisan, **pintu depan**, jendela bergorden, lampu gantung. | Drama keluarga, tamu malam, misteri di dalam rumah. |
| `"hutan"` | Tanah lumut, jalan setapak, pohon pinus & pohon rimbun, batang tumbang, batu, jamur, bukit hutan berkabut. | Petualangan, tersesat, horor hutan, mitos. |
| `"pantai"` | Pasir emas, ombak laut & busa bergerak otomatis, dermaga kayu, pohon kelapa, payung pantai, pulau jauh. | Liburan, senja romantis, cerita laut/pantai. |
| `"kota"` | Jalan aspal, marka & zebra cross, trotoar hitam-putih, deretan ruko/gedung berjendela menyala, lampu jalan, bangku. | Cerita perkotaan, pulang malam, jalanan sepi. |
| `"kosong"` | Lantai panggung datar gelap bersih tanpa properti, pohon, atau kupu-kupu. | Adegan layar gelap, siluet murni, monolog, plot twist. |

### Contoh Singkat Pergantian Lokasi (Dapur → Layar Kosong)

```json
{
  "ukuran": [720, 1280],
  "fps": 24,
  "judul": "Tiga Ketukan di Dapur",
  "latar": "dapur",
  "shots": [
    {
      "angle": "sejajar",
      "durasi": 3,
      "fokus": "sari",
      "teks": ["Ibu bilang jangan dibuka...", "Ada tiga ketukan di pintu dapur."],
      "aktor": { "sari": { "pos": [2.4, 0.2, 0.1], "aksi": "diam", "ekspresi": "kaget" } }
    },
    {
      "angle": "hero_rendah",
      "durasi": 2.5,
      "latar": "kosong",
      "fokus": "sari",
      "teks": ["Tok... tok... tok."],
      "aktor": { "sari": { "pos": [2.4, 0.2, 0.1], "aksi": "diam", "ekspresi": "kaget" } },
      "gaya": { "warna": { "mode": "satu_warna", "gelap": "#050505", "terang": "#b8b8b8" }, "wajah": false }
    }
  ]
}
```

---

## Referensi Lengkap `"gaya"`

```json
"gaya": {
  "warna": {
    "mode": "asli",
    "gelap": "#140803",
    "terang": "#e8a75a"
  },
  "garis_tepi": {
    "tebal": 1,
    "warna": "#2a1408"
  },
  "bayangan": "lembut",
  "wajah": true,
  "langit": {
    "gradasi": ["#2a1206", "#e8a75a"]
  },
  "air": {
    "aktif": false,
    "tinggi": 0,
    "pantulan": 0.6,
    "riak": 0.3
  },
  "filter": {
    "vinyet": 0.5,
    "butiran": 0,
    "kontras": 1,
    "saturasi": 1,
    "cahaya_pendar": 0.5
  },
  "partikel": [
    {
      "jenis": "bola",
      "warna": "#ffd27a",
      "jumlah": 40,
      "arah": [0, 1, 0],
      "kecepatan": 0.2
    }
  ],
  "teks": {
    "font": "Montserrat",
    "warna": "#ffffff",
    "tepi": "#1b0d05",
    "ukuran": 50,
    "posisi_y": 0.7
  }
}
```

### Penjelasan Field

| Field | Nilai & Bawaan | Keterangan |
| --- | --- | --- |
| `warna.mode` | `"asli"` \| `"satu_warna"` (bawaan `"asli"`) | `"satu_warna"` memetakan terang-gelap adegan menjadi dua warna (`gelap` ke `terang`). |
| `warna.gelap` / `warna.terang` | Hex `#RRGGBB` / `#RGB` | Warna bayangan & sorotan saat `mode: "satu_warna"`. |
| `garis_tepi.tebal` | `0` – `20` (bawaan `1`) | Pengali tebal garis tepi karakter & objek. `0` = tanpa garis tepi. |
| `garis_tepi.warna` | Hex (bawaan `"#2a1408"`) | Warna garis tepi (outline). |
| `bayangan` | `"lembut"` \| `"datar"` \| `"mati"` (bawaan `"lembut"`) | `"lembut"` = bayangan PCSS halus; `"datar"` = bayangan tegas bergaya kartun; `"mati"` = tanpa bayangan (paling ringan). |
| `wajah` | `true` \| `false` (bawaan `true`) | `false` menyembunyikan mata, alis, pipi, mulut, dan kumis karakter (rambut & topi tetap tampil). |
| `langit.gradasi` | `[warna_atas, warna_bawah]` (opsional) | Gradasi langit kustom. Jika tidak diisi, memakai langit biru berawan bawaan. |
| `air.aktif` | `true` \| `false` (bawaan `false`) | `true` menambahkan permukaan air cermin penuh dengan pantulan adegan & karakter. |
| `air.tinggi` | Angka (bawaan `0`) | Ketinggian permukaan air. |
| `air.pantulan` | `0` – `1` (bawaan `0.6`) | Kuat pantulan cermin pada air. |
| `air.riak` | `0` – `5` (bawaan `0.3`) | Kekuatan gelombang distorsi pada pantulan air. |
| `filter.vinyet` | `0` – `1` (bawaan `0.5`) | Gelap tepi layar. `0` = tanpa vinyet. |
| `filter.butiran` | `0` – `1` (bawaan `0`) | Efek grain/bintik film deterministik (tanpa `Math.random`). |
| `filter.kontras` | `0` – `5` (bawaan `1`) | Pengali kontras gambar. |
| `filter.saturasi` | `0` – `5` (bawaan `1`) | Pengali saturasi warna (`0` = hitam putih). |
| `filter.cahaya_pendar` | `0` – `2` (bawaan `0.5`) | Kekuatan sinar volumetrik & pendaran partikel (`0` mematikan sinar volumetrik). |
| `partikel` | Array objek (opsional) | Sistem partikel deterministik. Jika diisi (termasuk `[]`), kupu-kupu bawaan desa otomatis disembunyikan. |
| `partikel[].jenis` | `"bola"` \| `"garis"` | `"bola"` cocok untuk salju & kunang-kunang; `"garis"` cocok untuk hujan & daun/kelopak. |
| `partikel[].warna` | Hex | Warna partikel. |
| `partikel[].jumlah` | `0` – `2000` | Banyaknya partikel. |
| `partikel[].arah` | `[x, y, z]` | Arah gerak (`y` positif = ke atas, `y` negatif = ke bawah). |
| `partikel[].kecepatan` | `0` – `20` | Kecepatan gerak partikel (makin cepat = makin panjang garis & makin lurus geraknya). |
| `teks.font` | String (bawaan `"Montserrat"`) | Nama font teks (gunakan `"Montserrat"` atau font sistem agar tetap jalan offline). |
| `teks.warna` | Hex (opsional) | Warna isi subtitle. Jika kosong, bergantian putih & kuning bawaan. |
| `teks.tepi` | Hex (bawaan `"#1b0d05"`) | Warna garis tepi subtitle. |
| `teks.ukuran` | `> 0` – `300` (bawaan `50`) | Ukuran font subtitle (skala acuan lebar 720 px). |
| `teks.posisi_y` | `0` – `1` (bawaan `0.7`) | Posisi vertikal subtitle (`0` = atas, `1` = bawah). |

### Resep Partikel (Tanpa Kode Khusus)
- **Kunang-kunang**: `{ "jenis": "bola", "warna": "#ffd27a", "jumlah": 40, "arah": [0, 1, 0], "kecepatan": 0.2 }`
- **Salju**: `{ "jenis": "bola", "warna": "#f2f7ff", "jumlah": 120, "arah": [0.1, -1, 0], "kecepatan": 0.22 }`
- **Hujan**: `{ "jenis": "garis", "warna": "#cfe6ff", "jumlah": 140, "arah": [-0.15, -1, 0], "kecepatan": 1.8 }`
- **Daun / Kelopak**: `{ "jenis": "garis", "warna": "#d97a2b", "jumlah": 45, "arah": [0.45, -0.75, 0], "kecepatan": 0.28 }`

---

## `"pantulan"` per Shot (Aktor Hanya di Air)

Tambahkan `"pantulan"` di dalam objek shot (format sama persis seperti `"aktor"`). Karakter di dalam `"pantulan"` **tidak terlihat di atas tanah**, tetapi **muncul di pantulan air** (baik pada air cermin global `air.aktif: true` maupun kolam bawaan).

```json
{
  "angle": "hero_rendah",
  "durasi": 3.5,
  "fokus": "sari",
  "aktor": {
    "sari": { "pos": [2.2, 0.2, 0.2], "aksi": "diam", "ekspresi": "kaget" }
  },
  "pantulan": {
    "karso": { "pos": [1.5, -0.3, 0.1], "aksi": "lambai" }
  }
}
```

---

## Contoh 1: Gaya Kartun Cerah (Daun & Bayangan Datar)

```json
{
  "ukuran": [720, 1280],
  "fps": 24,
  "part": 1,
  "judul": "Pagi Ceria di Sawah",
  "bersambung": true,
  "watermark": "UnimateStudio",
  "gaya": {
    "warna": { "mode": "asli" },
    "garis_tepi": { "tebal": 1.8, "warna": "#1c120b" },
    "bayangan": "datar",
    "wajah": true,
    "langit": { "gradasi": ["#2b8cff", "#cceeff"] },
    "air": { "aktif": false },
    "filter": {
      "vinyet": 0.2,
      "butiran": 0,
      "kontras": 1.12,
      "saturasi": 1.25,
      "cahaya_pendar": 0.35
    },
    "partikel": [
      { "jenis": "garis", "warna": "#f29d35", "jumlah": 35, "arah": [0.45, -0.75, 0], "kecepatan": 0.28 }
    ],
    "teks": {
      "font": "Montserrat",
      "warna": "#ffe14d",
      "tepi": "#1c120b",
      "ukuran": 52,
      "posisi_y": 0.72
    }
  },
  "shots": [
    {
      "angle": "drone",
      "durasi": 2.5,
      "kartu": "intro",
      "aktor": {
        "karso": { "pos": [1.6, 0.2, 0.4], "aksi": "diam", "ekspresi": "senang" },
        "sari": { "pos": [3.4, 0.6, -0.5], "aksi": "lambai", "ekspresi": "tawa" }
      }
    },
    {
      "angle": "hero_rendah",
      "durasi": 3.5,
      "fokus": "karso",
      "label": "GAYA KARTUN",
      "bicara": "karso",
      "teks": ["Wah, warnanya cerah sekali!", "Seperti gambar komik."],
      "aktor": {
        "karso": { "pos": [1.8, 0.1, 0.35], "aksi": "tunjuk", "ekspresi": "senang" },
        "sari": { "pos": [3.6, 0.8, -0.9], "aksi": "diam", "ekspresi": "tawa" }
      }
    }
  ]
}
```

---

## Contoh 2: Gaya Siluet Senja (Tanpa Wajah & Kunang-kunang)

```json
{
  "ukuran": [720, 1280],
  "fps": 24,
  "part": 1,
  "judul": "Senja di Tepi Air",
  "bersambung": true,
  "watermark": "UnimateStudio",
  "gaya": {
    "warna": { "mode": "satu_warna", "gelap": "#140803", "terang": "#e8a75a" },
    "garis_tepi": { "tebal": 0, "warna": "#140803" },
    "bayangan": "mati",
    "wajah": false,
    "langit": { "gradasi": ["#2a1206", "#e8a75a"] },
    "air": { "aktif": true, "tinggi": 0, "pantulan": 0.65, "riak": 0.25 },
    "filter": {
      "vinyet": 0.6,
      "butiran": 0.08,
      "kontras": 1.35,
      "saturasi": 1.05,
      "cahaya_pendar": 0.8
    },
    "partikel": [
      { "jenis": "bola", "warna": "#ffd27a", "jumlah": 45, "arah": [0, 1, 0], "kecepatan": 0.2 }
    ],
    "teks": {
      "font": "Montserrat",
      "warna": "#ffe7b3",
      "tepi": "#140803",
      "ukuran": 48,
      "posisi_y": 0.72
    }
  },
  "shots": [
    {
      "angle": "sejajar",
      "durasi": 3.5,
      "fokus": "sari",
      "label": "SENJA EMAS",
      "teks": ["Bayangan memanjang saat senja.", "Kunang-kunang mulai bermunculan."],
      "aktor": {
        "karso": { "pos": [1.8, 0.2, 0.2], "aksi": "diam" },
        "sari": { "pos": [3.4, 0.5, -0.3], "aksi": "lambai" }
      }
    },
    {
      "angle": "naik",
      "durasi": 3.0,
      "pusat": [2.6, 0.2],
      "kartu": "outro",
      "aktor": {
        "karso": { "pos": [1.8, 0.2, 0.2], "aksi": "diam" },
        "sari": { "pos": [3.4, 0.4, -0.3], "aksi": "diam" }
      }
    }
  ]
}
```

---

## Contoh 3: Gaya Horor Hitam Putih (Hujan, Butiran Film & Pantulan Hantu)

```json
{
  "ukuran": [720, 1280],
  "fps": 24,
  "part": 1,
  "judul": "Bayangan di Air",
  "bersambung": true,
  "watermark": "UnimateStudio",
  "gaya": {
    "warna": { "mode": "satu_warna", "gelap": "#050505", "terang": "#d8d8d8" },
    "garis_tepi": { "tebal": 1.2, "warna": "#050505" },
    "bayangan": "lembut",
    "wajah": false,
    "langit": { "gradasi": ["#050505", "#4f4f4f"] },
    "air": { "aktif": true, "tinggi": 0, "pantulan": 0.8, "riak": 0.35 },
    "filter": {
      "vinyet": 0.85,
      "butiran": 0.45,
      "kontras": 1.4,
      "saturasi": 0,
      "cahaya_pendar": 0.25
    },
    "partikel": [
      { "jenis": "garis", "warna": "#d6dee8", "jumlah": 160, "arah": [-0.15, -1, 0], "kecepatan": 1.9 }
    ],
    "teks": {
      "font": "Georgia",
      "warna": "#f2f2f2",
      "tepi": "#000000",
      "ukuran": 46,
      "posisi_y": 0.74
    }
  },
  "shots": [
    {
      "angle": "hero_rendah",
      "durasi": 3.5,
      "fokus": "sari",
      "label": "TENGAH MALAM",
      "teks": ["Tidak ada siapa-siapa di sampingku...", "Lalu siapa di dalam air itu?"],
      "aktor": {
        "sari": { "pos": [2.4, 0.2, 0.15], "aksi": "diam" }
      },
      "pantulan": {
        "karso": { "pos": [1.5, -0.1, 0.3], "aksi": "lambai" }
      }
    },
    {
      "angle": "miring",
      "durasi": 3.0,
      "fokus": "sari",
      "teks": ["Jangan menengok ke belakang."],
      "gaya": {
        "bayangan": "datar",
        "filter": { "vinyet": 0.92, "butiran": 0.65, "kontras": 1.65 }
      },
      "aktor": {
        "sari": { "pos": [2.4, 0.2, 0.15], "aksi": "diam" }
      },
      "pantulan": {
        "karso": { "pos": [2.1, -0.05, 0.2], "ke": [2.4, 0.15], "aksi": "jalan" }
      }
    }
  ]
}
```
