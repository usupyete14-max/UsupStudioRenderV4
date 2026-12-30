import type { StoryTimeline } from './story';

export type BuiltinEngineId = 'webgl2' | 'kartun2d';

export type Kartun2DBackgroundId =
  | 'taman'
  | 'desa'
  | 'kota'
  | 'sekolah'
  | 'rumah'
  | 'kamar'
  | 'dapur'
  | 'hutan'
  | 'pantai'
  | 'malam'
  | 'pasar'
  | 'langit';

export type Kartun2DMoodId = 'pagi' | 'siang' | 'senja' | 'malam' | 'hujan' | 'hangat';

export type Kartun2DCameraId =
  | 'lebar'
  | 'sedang'
  | 'dekat'
  | 'zoom_masuk'
  | 'zoom_keluar'
  | 'geser_kiri'
  | 'geser_kanan'
  | 'pan_atas';

export type Kartun2DHairStyle =
  | 'pendek'
  | 'panjang'
  | 'kuncir'
  | 'hijab'
  | 'peci'
  | 'topi';

export type Kartun2DOutfitStyle =
  | 'kaos'
  | 'kemeja'
  | 'gamis'
  | 'jaket'
  | 'seragam';

export type Kartun2DAccessory = 'tidak_ada' | 'tas' | 'syal' | 'kacamata' | 'selempang';

export type Kartun2DExpression =
  | 'senang'
  | 'tawa'
  | 'kaget'
  | 'mikir'
  | 'sedih'
  | 'marah';

export type Kartun2DAction =
  | 'diam'
  | 'jalan'
  | 'lari'
  | 'tunjuk'
  | 'lambai'
  | 'duduk';

export type Kartun2DPropKind =
  | 'bangku'
  | 'lampu_taman'
  | 'pohon'
  | 'meja'
  | 'kursi'
  | 'buku'
  | 'sepeda'
  | 'rumah_kecil'
  | 'papan_tulis'
  | 'lentera'
  | 'tenda'
  | 'perahu'
  | 'bunga'
  | 'kotak'
  | 'jendela'
  | 'rak_buku';

export type Kartun2DParticleKind =
  | 'tidak_ada'
  | 'kunang'
  | 'daun'
  | 'hujan'
  | 'debu'
  | 'bintang'
  | 'salju'
  | 'kelopak';

export const KARTUN2D_BACKGROUNDS: readonly Kartun2DBackgroundId[] = [
  'taman',
  'desa',
  'kota',
  'sekolah',
  'rumah',
  'kamar',
  'dapur',
  'hutan',
  'pantai',
  'malam',
  'pasar',
  'langit',
];

export const KARTUN2D_MOODS: readonly Kartun2DMoodId[] = [
  'pagi',
  'siang',
  'senja',
  'malam',
  'hujan',
  'hangat',
];

export const KARTUN2D_CAMERAS: readonly Kartun2DCameraId[] = [
  'lebar',
  'sedang',
  'dekat',
  'zoom_masuk',
  'zoom_keluar',
  'geser_kiri',
  'geser_kanan',
  'pan_atas',
];

export const KARTUN2D_HAIR_STYLES: readonly Kartun2DHairStyle[] = [
  'pendek',
  'panjang',
  'kuncir',
  'hijab',
  'peci',
  'topi',
];

export const KARTUN2D_OUTFIT_STYLES: readonly Kartun2DOutfitStyle[] = [
  'kaos',
  'kemeja',
  'gamis',
  'jaket',
  'seragam',
];

export const KARTUN2D_ACCESSORIES: readonly Kartun2DAccessory[] = [
  'tidak_ada',
  'tas',
  'syal',
  'kacamata',
  'selempang',
];

export const KARTUN2D_EXPRESSIONS: readonly Kartun2DExpression[] = [
  'senang',
  'tawa',
  'kaget',
  'mikir',
  'sedih',
  'marah',
];

export const KARTUN2D_ACTIONS: readonly Kartun2DAction[] = [
  'diam',
  'jalan',
  'lari',
  'tunjuk',
  'lambai',
  'duduk',
];

export const KARTUN2D_PROPS: readonly Kartun2DPropKind[] = [
  'bangku',
  'lampu_taman',
  'pohon',
  'meja',
  'kursi',
  'buku',
  'sepeda',
  'rumah_kecil',
  'papan_tulis',
  'lentera',
  'tenda',
  'perahu',
  'bunga',
  'kotak',
  'jendela',
  'rak_buku',
];

export const KARTUN2D_PARTICLES: readonly Kartun2DParticleKind[] = [
  'tidak_ada',
  'kunang',
  'daun',
  'hujan',
  'debu',
  'bintang',
  'salju',
  'kelopak',
];

export interface Kartun2DCharacter {
  nama: string;
  kulit: string;
  rambut: string;
  modelRambut: Kartun2DHairStyle;
  baju: string;
  modelBaju: Kartun2DOutfitStyle;
  celana: string;
  aksesori?: Kartun2DAccessory;
  warnaAksesori?: string;
  tinggi?: number;
}

export interface Kartun2DParticleConfig {
  jenis: Kartun2DParticleKind;
  warna?: string;
  jumlah?: number;
}

export interface Kartun2DStyle {
  suasana?: Kartun2DMoodId;
  langitAtas?: string;
  langitBawah?: string;
  tanah?: string;
  aksen?: string;
  garisTinta?: string;
  teksWarna?: string;
  teksTepi?: string;
  teksY?: number;
  vinyet?: number;
  butiranKertas?: number;
  partikel?: Kartun2DParticleConfig;
}

export interface Kartun2DActorPlacement {
  id: string;
  x: number;
  keX?: number;
  y?: number;
  skala?: number;
  arah?: 1 | -1;
  aksi?: Kartun2DAction;
  ekspresi?: Kartun2DExpression;
  bicara?: boolean;
  balon?: string;
}

export interface Kartun2DPropPlacement {
  jenis: Kartun2DPropKind;
  x: number;
  y?: number;
  skala?: number;
  warna?: string;
  arah?: 1 | -1;
}

export interface Kartun2DShot {
  durasi: number;
  latar: Kartun2DBackgroundId;
  suasana?: Kartun2DMoodId;
  kamera: Kartun2DCameraId;
  kartu?: 'intro' | 'outro';
  judulKartu?: string;
  subjudulKartu?: string;
  label?: string;
  aktor: Kartun2DActorPlacement[];
  properti?: Kartun2DPropPlacement[];
  partikel?: Kartun2DParticleConfig;
  teks?: string[];
  fokus?: string;
}

export interface Kartun2DStory {
  mesin?: 'kartun2d';
  ukuran: [number, number];
  fps: number;
  part?: number | null;
  judul?: string;
  bersambung?: boolean;
  watermark?: string;
  gaya?: Kartun2DStyle;
  tokoh: Record<string, Kartun2DCharacter>;
  shots: Kartun2DShot[];
}

export interface Kartun2DValidationError {
  location: string;
  message: string;
  snippet?: string;
}

export type Kartun2DValidationResult =
  | {
      ok: true;
      story: Kartun2DStory;
      timeline: StoryTimeline;
    }
  | {
      ok: false;
      error: Kartun2DValidationError;
    };
