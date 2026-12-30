import type { ActorId, CameraAngle, LatarId, Story } from '../types/story';
import { computeKetikKodeDuration } from './engineHelpers';

const VALID_ANGLES: readonly CameraAngle[] = [
  'drone',
  'hero_rendah',
  'bahu',
  'makro',
  'miring',
  'sejajar',
  'atas',
  'naik',
];

const VALID_ACTORS: readonly ActorId[] = ['karso', 'sari'];
const VALID_LATAR: readonly LatarId[] = [
  'sawah',
  'rumah',
  'dalam_rumah',
  'dapur',
  'hutan',
  'pantai',
  'kota',
  'kosong',
];
const VALID_ACTIONS = ['diam', 'jalan', 'tanam', 'tunjuk', 'lambai'] as const;
const VALID_EXPRESSIONS = ['senang', 'tawa', 'kaget', 'mikir'] as const;
const VALID_CARDS = ['intro', 'outro'] as const;
const VALID_COLOR_MODES = ['asli', 'satu_warna'] as const;
const VALID_SHADOW_MODES = ['lembut', 'datar', 'mati'] as const;
const VALID_PARTICLE_KINDS = ['bola', 'garis'] as const;
const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export interface StoryValidationError {
  message: string;
  location: string;
  line?: number;
  column?: number;
  snippet?: string;
}

export type StoryValidationResult =
  | { ok: true; story: Story }
  | { ok: false; error: StoryValidationError };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function offsetToLineColumn(text: string, offset: number): { line: number; column: number } {
  const safeOffset = Math.max(0, Math.min(offset, text.length));
  let line = 1;
  let column = 1;

  for (let i = 0; i < safeOffset; i++) {
    if (text[i] === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
  }

  return { line, column };
}

function buildSnippet(text: string, line: number, column?: number): string | undefined {
  const lines = text.split(/\r?\n/);
  const target = lines[line - 1];
  if (target === undefined) return undefined;
  const lineText = `Baris ${line}: ${target}`;
  if (column && column > 0) {
    const prefixLen = `Baris ${line}: `.length;
    const caretOffset = Math.max(0, prefixLen + column - 1);
    return `${lineText}\n${' '.repeat(Math.min(caretOffset, lineText.length + 1))}^`;
  }
  return lineText;
}

function findApproximateLineForKey(raw: string, keyName: string): number | undefined {
  const lines = raw.split(/\r?\n/);
  const pattern = new RegExp(`"${keyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*:`);
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) return i + 1;
  }
  return undefined;
}

function parseJsonSyntaxError(raw: string, err: unknown): StoryValidationError {
  const rawMessage = err instanceof Error ? err.message : String(err);

  // Firefox / Safari style: "line X column Y"
  const lineColMatch = rawMessage.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (lineColMatch) {
    const line = Number(lineColMatch[1]);
    const column = Number(lineColMatch[2]);
    return {
      message: 'Sintaks JSON tidak valid. Periksa tanda koma, kutip ganda, atau kurung.',
      location: `Baris ${line}, kolom ${column}`,
      line,
      column,
      snippet: buildSnippet(raw, line, column),
    };
  }

  // V8 / Chrome style: "at position N"
  const posMatch = rawMessage.match(/position\s+(\d+)/i);
  if (posMatch) {
    const offset = Number(posMatch[1]);
    const { line, column } = offsetToLineColumn(raw, offset);
    return {
      message: 'Sintaks JSON tidak valid. Periksa tanda koma, kutip ganda, atau kurung.',
      location: `Baris ${line}, kolom ${column}`,
      line,
      column,
      snippet: buildSnippet(raw, line, column),
    };
  }

  return {
    message: `Sintaks JSON tidak valid (${rawMessage}).`,
    location: 'Format JSON',
  };
}

function failAt(
  raw: string,
  location: string,
  message: string,
  keyHint?: string,
): StoryValidationResult {
  const line = keyHint ? findApproximateLineForKey(raw, keyHint) : undefined;
  return {
    ok: false,
    error: {
      message,
      location: line ? `${location} (sekitar baris ${line})` : location,
      line,
      snippet: line ? buildSnippet(raw, line) : undefined,
    },
  };
}

export function didResolutionChange(
  prev: [number, number],
  next: [number, number],
): boolean {
  return prev[0] !== next[0] || prev[1] !== next[1];
}

function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

function validateActorMap(
  rawJson: string,
  actorsVal: unknown,
  path: string,
  shotNumber: number,
  keyHint: string,
): StoryValidationResult | null {
  if (!isPlainObject(actorsVal)) {
    return failAt(rawJson, path, `"${keyHint}" pada adegan ke-${shotNumber} harus berupa objek.`, keyHint);
  }

  for (const [actorId, actorVal] of Object.entries(actorsVal)) {
    if (!VALID_ACTORS.includes(actorId as ActorId)) {
      return failAt(
        rawJson,
        `${path}.${actorId}`,
        `Karakter "${actorId}" tidak dikenal pada adegan ke-${shotNumber}. Gunakan "karso" atau "sari".`,
        actorId,
      );
    }
    if (!isPlainObject(actorVal)) {
      return failAt(
        rawJson,
        `${path}.${actorId}`,
        `Data aktor "${actorId}" pada adegan ke-${shotNumber} harus berupa objek.`,
        actorId,
      );
    }
    if (
      !Array.isArray(actorVal.pos) ||
      actorVal.pos.length !== 3 ||
      !actorVal.pos.every(isFiniteNumber)
    ) {
      return failAt(
        rawJson,
        `${path}.${actorId}.pos`,
        `"pos" untuk "${actorId}" pada adegan ke-${shotNumber} harus berupa [x, z, rotasi].`,
        'pos',
      );
    }
    if (actorVal.ke !== undefined) {
      if (
        !Array.isArray(actorVal.ke) ||
        actorVal.ke.length !== 2 ||
        !actorVal.ke.every(isFiniteNumber)
      ) {
        return failAt(
          rawJson,
          `${path}.${actorId}.ke`,
          `"ke" untuk "${actorId}" pada adegan ke-${shotNumber} harus berupa [x, z].`,
          'ke',
        );
      }
    }
    if (
      actorVal.aksi !== undefined &&
      !VALID_ACTIONS.includes(actorVal.aksi as (typeof VALID_ACTIONS)[number])
    ) {
      return failAt(
        rawJson,
        `${path}.${actorId}.aksi`,
        `"aksi" untuk "${actorId}" tidak dikenal. Pilihan: ${VALID_ACTIONS.join(', ')}.`,
        'aksi',
      );
    }
    if (
      actorVal.ekspresi !== undefined &&
      !VALID_EXPRESSIONS.includes(actorVal.ekspresi as (typeof VALID_EXPRESSIONS)[number])
    ) {
      return failAt(
        rawJson,
        `${path}.${actorId}.ekspresi`,
        `"ekspresi" untuk "${actorId}" tidak dikenal. Pilihan: ${VALID_EXPRESSIONS.join(', ')}.`,
        'ekspresi',
      );
    }
  }

  return null;
}

function validateGaya(
  rawJson: string,
  gayaVal: unknown,
  path: string,
): StoryValidationResult | null {
  if (!isPlainObject(gayaVal)) {
    return failAt(rawJson, path, `"${path}" harus berupa objek.`, 'gaya');
  }

  // warna
  if (gayaVal.warna !== undefined) {
    const w = gayaVal.warna;
    const wp = `${path}.warna`;
    if (!isPlainObject(w)) {
      return failAt(rawJson, wp, `"${wp}" harus berupa objek.`, 'warna');
    }
    if (w.mode !== undefined && !VALID_COLOR_MODES.includes(w.mode as (typeof VALID_COLOR_MODES)[number])) {
      return failAt(
        rawJson,
        `${wp}.mode`,
        `"${wp}.mode" hanya boleh ${VALID_COLOR_MODES.map((v) => `"${v}"`).join(' atau ')}.`,
        'mode',
      );
    }
    if (w.gelap !== undefined && !isValidHexColor(w.gelap)) {
      return failAt(rawJson, `${wp}.gelap`, `"${wp}.gelap" harus berupa warna hex seperti "#140803".`, 'gelap');
    }
    if (w.terang !== undefined && !isValidHexColor(w.terang)) {
      return failAt(rawJson, `${wp}.terang`, `"${wp}.terang" harus berupa warna hex seperti "#e8a75a".`, 'terang');
    }
  }

  // garis_tepi
  if (gayaVal.garis_tepi !== undefined) {
    const gt = gayaVal.garis_tepi;
    const gp = `${path}.garis_tepi`;
    if (!isPlainObject(gt)) {
      return failAt(rawJson, gp, `"${gp}" harus berupa objek.`, 'garis_tepi');
    }
    if (gt.tebal !== undefined && (!isFiniteNumber(gt.tebal) || gt.tebal < 0 || gt.tebal > 20)) {
      return failAt(rawJson, `${gp}.tebal`, `"${gp}.tebal" harus angka antara 0 hingga 20.`, 'tebal');
    }
    if (gt.warna !== undefined && !isValidHexColor(gt.warna)) {
      return failAt(rawJson, `${gp}.warna`, `"${gp}.warna" harus berupa warna hex seperti "#2a1408".`, 'warna');
    }
  }

  // bayangan
  if (
    gayaVal.bayangan !== undefined &&
    !VALID_SHADOW_MODES.includes(gayaVal.bayangan as (typeof VALID_SHADOW_MODES)[number])
  ) {
    return failAt(
      rawJson,
      `${path}.bayangan`,
      `"${path}.bayangan" hanya boleh ${VALID_SHADOW_MODES.map((v) => `"${v}"`).join(', ')}.`,
      'bayangan',
    );
  }

  // wajah
  if (gayaVal.wajah !== undefined && typeof gayaVal.wajah !== 'boolean') {
    return failAt(rawJson, `${path}.wajah`, `"${path}.wajah" harus berupa true atau false.`, 'wajah');
  }

  // langit
  if (gayaVal.langit !== undefined) {
    const lg = gayaVal.langit;
    const lp = `${path}.langit`;
    if (!isPlainObject(lg)) {
      return failAt(rawJson, lp, `"${lp}" harus berupa objek.`, 'langit');
    }
    if (lg.gradasi !== undefined) {
      if (
        !Array.isArray(lg.gradasi) ||
        lg.gradasi.length !== 2 ||
        !isValidHexColor(lg.gradasi[0]) ||
        !isValidHexColor(lg.gradasi[1])
      ) {
        return failAt(
          rawJson,
          `${lp}.gradasi`,
          `"${lp}.gradasi" harus berupa array 2 warna hex [atas, bawah].`,
          'gradasi',
        );
      }
    }
  }

  // air
  if (gayaVal.air !== undefined) {
    const air = gayaVal.air;
    const ap = `${path}.air`;
    if (!isPlainObject(air)) {
      return failAt(rawJson, ap, `"${ap}" harus berupa objek.`, 'air');
    }
    if (air.aktif !== undefined && typeof air.aktif !== 'boolean') {
      return failAt(rawJson, `${ap}.aktif`, `"${ap}.aktif" harus berupa true atau false.`, 'aktif');
    }
    if (air.tinggi !== undefined && !isFiniteNumber(air.tinggi)) {
      return failAt(rawJson, `${ap}.tinggi`, `"${ap}.tinggi" harus berupa angka.`, 'tinggi');
    }
    if (air.pantulan !== undefined && (!isFiniteNumber(air.pantulan) || air.pantulan < 0 || air.pantulan > 1)) {
      return failAt(rawJson, `${ap}.pantulan`, `"${ap}.pantulan" harus angka antara 0 hingga 1.`, 'pantulan');
    }
    if (air.riak !== undefined && (!isFiniteNumber(air.riak) || air.riak < 0 || air.riak > 5)) {
      return failAt(rawJson, `${ap}.riak`, `"${ap}.riak" harus angka antara 0 hingga 5.`, 'riak');
    }
  }

  // filter
  if (gayaVal.filter !== undefined) {
    const fl = gayaVal.filter;
    const fp = `${path}.filter`;
    if (!isPlainObject(fl)) {
      return failAt(rawJson, fp, `"${fp}" harus berupa objek.`, 'filter');
    }
    if (fl.vinyet !== undefined && (!isFiniteNumber(fl.vinyet) || fl.vinyet < 0 || fl.vinyet > 1)) {
      return failAt(rawJson, `${fp}.vinyet`, `"${fp}.vinyet" harus angka antara 0 hingga 1.`, 'vinyet');
    }
    if (fl.butiran !== undefined && (!isFiniteNumber(fl.butiran) || fl.butiran < 0 || fl.butiran > 1)) {
      return failAt(rawJson, `${fp}.butiran`, `"${fp}.butiran" harus angka antara 0 hingga 1.`, 'butiran');
    }
    if (fl.kontras !== undefined && (!isFiniteNumber(fl.kontras) || fl.kontras < 0 || fl.kontras > 5)) {
      return failAt(rawJson, `${fp}.kontras`, `"${fp}.kontras" harus angka antara 0 hingga 5.`, 'kontras');
    }
    if (fl.saturasi !== undefined && (!isFiniteNumber(fl.saturasi) || fl.saturasi < 0 || fl.saturasi > 5)) {
      return failAt(rawJson, `${fp}.saturasi`, `"${fp}.saturasi" harus angka antara 0 hingga 5.`, 'saturasi');
    }
    if (
      fl.cahaya_pendar !== undefined &&
      (!isFiniteNumber(fl.cahaya_pendar) || fl.cahaya_pendar < 0 || fl.cahaya_pendar > 2)
    ) {
      return failAt(
        rawJson,
        `${fp}.cahaya_pendar`,
        `"${fp}.cahaya_pendar" harus angka antara 0 hingga 2.`,
        'cahaya_pendar',
      );
    }
  }

  // partikel
  if (gayaVal.partikel !== undefined) {
    const pp = `${path}.partikel`;
    if (!Array.isArray(gayaVal.partikel)) {
      return failAt(rawJson, pp, `"${pp}" harus berupa array.`, 'partikel');
    }
    for (let j = 0; j < gayaVal.partikel.length; j++) {
      const item = gayaVal.partikel[j];
      const ip = `${pp}[${j}]`;
      if (!isPlainObject(item)) {
        return failAt(rawJson, ip, `"${ip}" harus berupa objek.`, 'partikel');
      }
      if (
        item.jenis !== undefined &&
        !VALID_PARTICLE_KINDS.includes(item.jenis as (typeof VALID_PARTICLE_KINDS)[number])
      ) {
        return failAt(
          rawJson,
          `${ip}.jenis`,
          `"${ip}.jenis" hanya boleh ${VALID_PARTICLE_KINDS.map((v) => `"${v}"`).join(' atau ')}.`,
          'jenis',
        );
      }
      if (item.warna !== undefined && !isValidHexColor(item.warna)) {
        return failAt(rawJson, `${ip}.warna`, `"${ip}.warna" harus berupa warna hex seperti "#ffd27a".`, 'warna');
      }
      if (item.jumlah !== undefined && (!isFiniteNumber(item.jumlah) || item.jumlah < 0 || item.jumlah > 2000)) {
        return failAt(rawJson, `${ip}.jumlah`, `"${ip}.jumlah" harus angka antara 0 hingga 2000.`, 'jumlah');
      }
      if (item.arah !== undefined) {
        if (
          !Array.isArray(item.arah) ||
          item.arah.length !== 3 ||
          !item.arah.every(isFiniteNumber)
        ) {
          return failAt(rawJson, `${ip}.arah`, `"${ip}.arah" harus berupa array 3 angka [x, y, z].`, 'arah');
        }
      }
      if (item.kecepatan !== undefined && (!isFiniteNumber(item.kecepatan) || item.kecepatan < 0 || item.kecepatan > 20)) {
        return failAt(rawJson, `${ip}.kecepatan`, `"${ip}.kecepatan" harus angka antara 0 hingga 20.`, 'kecepatan');
      }
    }
  }

  // teks
  if (gayaVal.teks !== undefined) {
    const tk = gayaVal.teks;
    const tp = `${path}.teks`;
    if (!isPlainObject(tk)) {
      return failAt(rawJson, tp, `"${tp}" harus berupa objek.`, 'teks');
    }
    if (tk.font !== undefined && (typeof tk.font !== 'string' || tk.font.trim().length === 0)) {
      return failAt(rawJson, `${tp}.font`, `"${tp}.font" harus berupa teks nama font yang tidak kosong.`, 'font');
    }
    if (tk.warna !== undefined && !isValidHexColor(tk.warna)) {
      return failAt(rawJson, `${tp}.warna`, `"${tp}.warna" harus berupa warna hex seperti "#ffffff".`, 'warna');
    }
    if (tk.tepi !== undefined && !isValidHexColor(tk.tepi)) {
      return failAt(rawJson, `${tp}.tepi`, `"${tp}.tepi" harus berupa warna hex seperti "#1b0d05".`, 'tepi');
    }
    if (tk.ukuran !== undefined && (!isFiniteNumber(tk.ukuran) || tk.ukuran <= 0 || tk.ukuran > 300)) {
      return failAt(rawJson, `${tp}.ukuran`, `"${tp}.ukuran" harus angka lebih dari 0 hingga 300.`, 'ukuran');
    }
    if (tk.posisi_y !== undefined && (!isFiniteNumber(tk.posisi_y) || tk.posisi_y < 0 || tk.posisi_y > 1)) {
      return failAt(rawJson, `${tp}.posisi_y`, `"${tp}.posisi_y" harus angka antara 0 hingga 1.`, 'posisi_y');
    }
  }

  return null;
}

export function parseAndValidateStory(rawJson: string): StoryValidationResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: {
        message: 'Isi editor masih kosong. Masukkan objek JSON cerita atau unggah file cerita.json.',
        location: 'Baris 1, kolom 1',
        line: 1,
        column: 1,
      },
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      error: parseJsonSyntaxError(rawJson, err),
    };
  }

  if (!isPlainObject(parsed)) {
    return failAt(rawJson, 'Akar JSON', 'Akar JSON harus berupa objek ({ ... }).');
  }

  // ukuran
  if (parsed.ukuran !== undefined) {
    if (
      !Array.isArray(parsed.ukuran) ||
      parsed.ukuran.length !== 2 ||
      !isFiniteNumber(parsed.ukuran[0]) ||
      !isFiniteNumber(parsed.ukuran[1]) ||
      parsed.ukuran[0] < 120 ||
      parsed.ukuran[1] < 120
    ) {
      return failAt(
        rawJson,
        'ukuran',
        '"ukuran" harus berupa array [lebar, tinggi] berupa angka minimal 120.',
        'ukuran',
      );
    }
  }

  // fps
  if (!isFiniteNumber(parsed.fps) || parsed.fps <= 0 || parsed.fps > 120) {
    return failAt(
      rawJson,
      'fps',
      '"fps" wajib diisi angka positif antara 1 hingga 120.',
      'fps',
    );
  }

  // optional scalar metadata
  if (
    parsed.part !== undefined &&
    parsed.part !== null &&
    typeof parsed.part !== 'number' &&
    typeof parsed.part !== 'string'
  ) {
    return failAt(rawJson, 'part', '"part" harus berupa angka, teks, atau null.', 'part');
  }

  if (parsed.judul !== undefined && typeof parsed.judul !== 'string') {
    return failAt(rawJson, 'judul', '"judul" harus berupa teks.', 'judul');
  }

  if (parsed.bersambung !== undefined && typeof parsed.bersambung !== 'boolean') {
    return failAt(rawJson, 'bersambung', '"bersambung" harus berupa true atau false.', 'bersambung');
  }

  if (parsed.watermark !== undefined && typeof parsed.watermark !== 'string') {
    return failAt(rawJson, 'watermark', '"watermark" harus berupa teks.', 'watermark');
  }

  if (
    parsed.latar !== undefined &&
    (typeof parsed.latar !== 'string' || !VALID_LATAR.includes(parsed.latar as LatarId))
  ) {
    return failAt(
      rawJson,
      'latar',
      `"latar" tidak dikenal. Pilihan: ${VALID_LATAR.join(', ')}.`,
      'latar',
    );
  }

  if (parsed.gaya !== undefined) {
    const gayaErr = validateGaya(rawJson, parsed.gaya, 'gaya');
    if (gayaErr) return gayaErr;
  }

  // shots
  if (!Array.isArray(parsed.shots) || parsed.shots.length === 0) {
    return failAt(
      rawJson,
      'shots',
      '"shots" wajib berupa array berisi minimal 1 adegan.',
      'shots',
    );
  }

  for (let i = 0; i < parsed.shots.length; i++) {
    const shot: unknown = parsed.shots[i];
    const loc = `shots[${i}]`;

    if (!isPlainObject(shot)) {
      return failAt(rawJson, loc, `Adegan ke-${i + 1} harus berupa objek.`, 'shots');
    }

    if (shot.tipe !== undefined && shot.tipe !== 'ketik_kode') {
      return failAt(
        rawJson,
        `${loc}.tipe`,
        `"tipe" tidak dikenal pada adegan ke-${i + 1}. Pilihan: ketik_kode (atau kosongkan untuk adegan 3D standar).`,
        'tipe',
      );
    }

    const isTypingOrBeatShot =
      shot.tipe === 'ketik_kode' ||
      (shot.tipe === undefined && shot.angle === undefined && Array.isArray(shot.baris));

    if (isTypingOrBeatShot) {
      const hasBeatField = shot.beat !== undefined;
      if (hasBeatField) {
        if (
          !Array.isArray(shot.beat) ||
          shot.beat.some((b) => !isFiniteNumber(b) || b < 0)
        ) {
          return failAt(
            rawJson,
            `${loc}.beat`,
            `"beat" pada adegan ke-${i + 1} harus berupa array angka detik >= 0.`,
            'beat',
          );
        }
        for (let bIdx = 1; bIdx < shot.beat.length; bIdx++) {
          if ((shot.beat[bIdx] as number) < (shot.beat[bIdx - 1] as number)) {
            return failAt(
              rawJson,
              `${loc}.beat`,
              `"beat" pada adegan ke-${i + 1} harus urut naik (elemen ke-${bIdx + 1} lebih kecil dari sebelumnya).`,
              'beat',
            );
          }
        }
      }

      const allowEmptyBaris =
        shot.tipe === undefined && hasBeatField;
      if (
        !Array.isArray(shot.baris) ||
        (!allowEmptyBaris && shot.baris.length === 0) ||
        shot.baris.some((line) => typeof line !== 'string')
      ) {
        return failAt(
          rawJson,
          `${loc}.baris`,
          `"baris" pada adegan ketik_kode ke-${i + 1} wajib berupa array teks${allowEmptyBaris ? '' : ' minimal 1 baris'}.`,
          'baris',
        );
      }

      if (
        shot.kecepatan_ketik !== undefined &&
        (!isFiniteNumber(shot.kecepatan_ketik) ||
          shot.kecepatan_ketik <= 0 ||
          shot.kecepatan_ketik > 200)
      ) {
        return failAt(
          rawJson,
          `${loc}.kecepatan_ketik`,
          `"kecepatan_ketik" pada adegan ke-${i + 1} harus angka antara 1 hingga 200 karakter/detik.`,
          'kecepatan_ketik',
        );
      }

      if (
        shot.jeda_akhir !== undefined &&
        (!isFiniteNumber(shot.jeda_akhir) || shot.jeda_akhir < 0 || shot.jeda_akhir > 60)
      ) {
        return failAt(
          rawJson,
          `${loc}.jeda_akhir`,
          `"jeda_akhir" pada adegan ke-${i + 1} harus angka antara 0 hingga 60 detik.`,
          'jeda_akhir',
        );
      }

      if (
        shot.durasi !== undefined &&
        (!isFiniteNumber(shot.durasi) || shot.durasi <= 0)
      ) {
        return failAt(
          rawJson,
          `${loc}.durasi`,
          `Durasi pada adegan ke-${i + 1} wajib angka lebih dari 0 detik.`,
          'durasi',
        );
      }

      if (
        shot.ukuran_font !== undefined &&
        (!isFiniteNumber(shot.ukuran_font) || shot.ukuran_font < 12 || shot.ukuran_font > 120)
      ) {
        return failAt(
          rawJson,
          `${loc}.ukuran_font`,
          `"ukuran_font" pada adegan ke-${i + 1} harus angka antara 12 hingga 120.`,
          'ukuran_font',
        );
      }

      if (
        shot.warna_latar !== undefined &&
        (typeof shot.warna_latar !== 'string' || !HEX_COLOR_RE.test(shot.warna_latar))
      ) {
        return failAt(
          rawJson,
          `${loc}.warna_latar`,
          `"warna_latar" pada adegan ke-${i + 1} harus kode warna hex (#RGB atau #RRGGBB).`,
          'warna_latar',
        );
      }

      if (
        shot.warna_aksen !== undefined &&
        (typeof shot.warna_aksen !== 'string' || !HEX_COLOR_RE.test(shot.warna_aksen))
      ) {
        return failAt(
          rawJson,
          `${loc}.warna_aksen`,
          `"warna_aksen" pada adegan ke-${i + 1} harus kode warna hex (#RGB atau #RRGGBB).`,
          'warna_aksen',
        );
      }

      if (shot.label !== undefined && typeof shot.label !== 'string') {
        return failAt(rawJson, `${loc}.label`, `"label" pada adegan ke-${i + 1} harus berupa teks.`, 'label');
      }

      if (shot.teks !== undefined) {
        if (!Array.isArray(shot.teks) || shot.teks.some((t) => typeof t !== 'string')) {
          return failAt(
            rawJson,
            `${loc}.teks`,
            `"teks" pada adegan ke-${i + 1} harus berupa array teks.`,
            'teks',
          );
        }
      }

      if (shot.gaya !== undefined) {
        const shotGayaErr = validateGaya(rawJson, shot.gaya, `${loc}.gaya`);
        if (shotGayaErr) return shotGayaErr;
      }

      if (shot.waktu !== undefined) {
        if (
          !Array.isArray(shot.waktu) ||
          shot.waktu.length !== (shot.baris as string[]).length ||
          shot.waktu.some((t) => !isFiniteNumber(t) || t < 0)
        ) {
          return failAt(
            rawJson,
            `${loc}.waktu`,
            `"waktu" pada adegan ketik_kode ke-${i + 1} harus array angka >= 0 dengan jumlah sama seperti "baris".`,
            'waktu',
          );
        }
        for (let wIdx = 1; wIdx < shot.waktu.length; wIdx++) {
          if ((shot.waktu[wIdx] as number) < (shot.waktu[wIdx - 1] as number)) {
            return failAt(
              rawJson,
              `${loc}.waktu`,
              `"waktu" pada adegan ketik_kode ke-${i + 1} harus urut naik (baris ke-${wIdx + 1} lebih kecil dari baris ke-${wIdx}).`,
              'waktu',
            );
          }
        }
      }

      if (shot.durasi === undefined) {
        shot.durasi = computeKetikKodeDuration({
          baris: shot.baris as string[],
          waktu: shot.waktu as number[] | undefined,
          kecepatan_ketik: shot.kecepatan_ketik as number | undefined,
          jeda_akhir: shot.jeda_akhir as number | undefined,
        });
      }
      continue;
    }

    if (typeof shot.angle !== 'string' || !VALID_ANGLES.includes(shot.angle as CameraAngle)) {
      return failAt(
        rawJson,
        `${loc}.angle`,
        `Angle tidak dikenal pada adegan ke-${i + 1}. Pilihan: ${VALID_ANGLES.join(', ')}.`,
        'angle',
      );
    }

    if (!isFiniteNumber(shot.durasi) || shot.durasi <= 0) {
      return failAt(
        rawJson,
        `${loc}.durasi`,
        `Durasi pada adegan ke-${i + 1} wajib angka lebih dari 0 detik.`,
        'durasi',
      );
    }

    if (shot.kartu !== undefined && !VALID_CARDS.includes(shot.kartu as (typeof VALID_CARDS)[number])) {
      return failAt(
        rawJson,
        `${loc}.kartu`,
        `"kartu" pada adegan ke-${i + 1} hanya boleh "intro" atau "outro".`,
        'kartu',
      );
    }

    if (shot.label !== undefined && typeof shot.label !== 'string') {
      return failAt(rawJson, `${loc}.label`, `"label" pada adegan ke-${i + 1} harus berupa teks.`, 'label');
    }

    if (shot.fokus !== undefined && !VALID_ACTORS.includes(shot.fokus as ActorId)) {
      return failAt(
        rawJson,
        `${loc}.fokus`,
        `"fokus" pada adegan ke-${i + 1} harus "karso" atau "sari".`,
        'fokus',
      );
    }

    if (shot.bicara !== undefined && !VALID_ACTORS.includes(shot.bicara as ActorId)) {
      return failAt(
        rawJson,
        `${loc}.bicara`,
        `"bicara" pada adegan ke-${i + 1} harus "karso" atau "sari".`,
        'bicara',
      );
    }

    if (shot.pusat !== undefined) {
      if (
        !Array.isArray(shot.pusat) ||
        shot.pusat.length !== 2 ||
        !isFiniteNumber(shot.pusat[0]) ||
        !isFiniteNumber(shot.pusat[1])
      ) {
        return failAt(
          rawJson,
          `${loc}.pusat`,
          `"pusat" pada adegan ke-${i + 1} harus berupa [x, z].`,
          'pusat',
        );
      }
    }

    if (shot.teks !== undefined) {
      if (!Array.isArray(shot.teks) || shot.teks.some((t) => typeof t !== 'string')) {
        return failAt(
          rawJson,
          `${loc}.teks`,
          `"teks" pada adegan ke-${i + 1} harus berupa array teks.`,
          'teks',
        );
      }
    }

    if (shot.aktor !== undefined) {
      const actorErr = validateActorMap(rawJson, shot.aktor, `${loc}.aktor`, i + 1, 'aktor');
      if (actorErr) return actorErr;
    }

    if (shot.pantulan !== undefined) {
      const reflErr = validateActorMap(rawJson, shot.pantulan, `${loc}.pantulan`, i + 1, 'pantulan');
      if (reflErr) return reflErr;
    }

    if (
      shot.latar !== undefined &&
      (typeof shot.latar !== 'string' || !VALID_LATAR.includes(shot.latar as LatarId))
    ) {
      return failAt(
        rawJson,
        `${loc}.latar`,
        `"latar" pada adegan ke-${i + 1} tidak dikenal. Pilihan: ${VALID_LATAR.join(', ')}.`,
        'latar',
      );
    }

    if (shot.gaya !== undefined) {
      const shotGayaErr = validateGaya(rawJson, shot.gaya, `${loc}.gaya`);
      if (shotGayaErr) return shotGayaErr;
    }

    // engine.js camera('bahu') reads a[sh.lihat].pos directly
    if (shot.angle === 'bahu') {
      const actors = isPlainObject(shot.aktor) ? shot.aktor : {};
      const lihat = shot.lihat;
      if (typeof lihat !== 'string' || !VALID_ACTORS.includes(lihat as ActorId) || !actors[lihat]) {
        return failAt(
          rawJson,
          `${loc}.lihat`,
          `Angle "bahu" pada adegan ke-${i + 1} wajib mengisi "lihat" yang ada di "aktor" (karso/sari).`,
          'lihat',
        );
      }
    }
  }

  return { ok: true, story: parsed as unknown as Story };
}
