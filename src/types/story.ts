export type ActorId = 'karso' | 'sari';

export type CameraAngle =
  | 'drone'
  | 'hero_rendah'
  | 'bahu'
  | 'makro'
  | 'miring'
  | 'sejajar'
  | 'atas'
  | 'naik';

export type ActorAction = 'diam' | 'jalan' | 'tanam' | 'tunjuk' | 'lambai';

export type ActorExpression = 'senang' | 'tawa' | 'kaget' | 'mikir';

export type LatarId =
  | 'sawah'
  | 'rumah'
  | 'dalam_rumah'
  | 'dapur'
  | 'hutan'
  | 'pantai'
  | 'kota'
  | 'kosong';

export interface ActorState {
  pos: [number, number, number];
  ke?: [number, number];
  aksi?: ActorAction;
  ekspresi?: ActorExpression;
  angguk?: number;
  toleh?: number;
}

export type GayaColorMode = 'asli' | 'satu_warna';
export type GayaShadowMode = 'lembut' | 'datar' | 'mati';
export type GayaParticleKind = 'bola' | 'garis';

export interface GayaWarna {
  mode?: GayaColorMode;
  gelap?: string;
  terang?: string;
}

export interface GayaGarisTepi {
  tebal?: number;
  warna?: string;
}

export interface GayaLangit {
  gradasi?: [string, string];
}

export interface GayaAir {
  aktif?: boolean;
  tinggi?: number;
  pantulan?: number;
  riak?: number;
}

export interface GayaFilter {
  vinyet?: number;
  butiran?: number;
  kontras?: number;
  saturasi?: number;
  cahaya_pendar?: number;
}

export interface GayaPartikelItem {
  jenis?: GayaParticleKind;
  warna?: string;
  jumlah?: number;
  arah?: [number, number, number];
  kecepatan?: number;
}

export interface GayaTeks {
  font?: string;
  warna?: string;
  tepi?: string;
  ukuran?: number;
  posisi_y?: number;
}

export interface Gaya {
  warna?: GayaWarna;
  garis_tepi?: GayaGarisTepi;
  bayangan?: GayaShadowMode;
  wajah?: boolean;
  langit?: GayaLangit;
  air?: GayaAir;
  filter?: GayaFilter;
  partikel?: GayaPartikelItem[];
  teks?: GayaTeks;
}

export type ShotType = 'ketik_kode';

export interface Shot {
  tipe?: ShotType;
  angle?: CameraAngle;
  durasi: number;
  fokus?: ActorId;
  lihat?: ActorId;
  pusat?: [number, number];
  label?: string;
  kartu?: 'intro' | 'outro';
  bicara?: ActorId;
  teks?: string[];
  aktor?: Partial<Record<ActorId, ActorState>>;
  pantulan?: Partial<Record<ActorId, ActorState>>;
  latar?: LatarId;
  gaya?: Gaya;
  // Optional fields for tipe: 'ketik_kode' / synced-lyric beat shots
  baris?: string[];
  waktu?: number[];
  beat?: number[];
  kecepatan_ketik?: number;
  jeda_akhir?: number;
  ukuran_font?: number;
  warna_latar?: string;
  warna_aksen?: string;
}

export interface Story {
  ukuran?: [number, number];
  fps: number;
  part?: number | null;
  judul?: string;
  bersambung?: boolean;
  watermark?: string;
  latar?: LatarId;
  gaya?: Gaya;
  shots: Shot[];
}

export type FontLoadStatus = 'loading' | 'loaded' | 'fallback' | 'error';

export interface RawCapabilities {
  webgl2: boolean;
  canvas2d: boolean;
  fontApi: boolean;
  webCodecsVideo: boolean;
  webCodecsAudio: boolean;
  isMobileViewport?: boolean;
}

export interface CapabilityItem {
  id: 'webgl2' | 'canvas2d' | 'font' | 'webcodecs';
  label: string;
  status: 'ok' | 'warning' | 'error';
  detail: string;
}

export interface CapabilityReport {
  canRunStage1: boolean;
  blockingErrors: string[];
  warnings: string[];
  items: CapabilityItem[];
}

export interface EngineWindow extends Window {
  init?: (w: number, h: number) => void;
  setStory?: (story: Story) => number;
  renderFrame?: (index: number) => void;
  __unimateEngineLoaded?: boolean;
}

export interface StoryTimeline {
  starts: number[];
  totalSeconds: number;
  totalFrames: number;
  width: number;
  height: number;
  fps: number;
}
