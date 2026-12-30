import type { EngineWindow, FontLoadStatus, RawCapabilities } from '../types/story';

const ENGINE_SCRIPT_URL = './engine.js';
let engineLoadPromise: Promise<EngineWindow> | null = null;

export function detectBrowserCapabilities(): RawCapabilities {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      webgl2: false,
      canvas2d: false,
      fontApi: false,
      webCodecsVideo: false,
      webCodecsAudio: false,
    };
  }

  let webgl2 = false;
  let canvas2d = false;

  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2');
    webgl2 = Boolean(gl);
    if (gl) {
      const loseExt = gl.getExtension('WEBGL_lose_context');
      loseExt?.loseContext();
    }
  } catch {
    webgl2 = false;
  }

  try {
    const test2d = document.createElement('canvas');
    canvas2d = Boolean(test2d.getContext('2d'));
  } catch {
    canvas2d = false;
  }

  const w = window as unknown as Record<string, unknown>;
  const fontApi = typeof document.fonts !== 'undefined' && typeof document.fonts.load === 'function';
  const webCodecsVideo = typeof w.VideoEncoder === 'function';
  const webCodecsAudio = typeof w.AudioEncoder === 'function';

  return {
    webgl2,
    canvas2d,
    fontApi,
    webCodecsVideo,
    webCodecsAudio,
  };
}

export async function loadMontserrat800(timeoutMs = 5000): Promise<FontLoadStatus> {
  if (typeof document === 'undefined' || !document.fonts?.load) {
    return 'fallback';
  }

  const sampleText = 'PART 1 BERSAMBUNG UNIMATESTUDIO Kumbang Penjaga Sawah';

  try {
    const timeoutPromise = new Promise<'timeout'>((resolve) => {
      window.setTimeout(() => resolve('timeout'), timeoutMs);
    });

    const loadTask = document.fonts
      .load('800 50px Montserrat', sampleText)
      .then(() => document.fonts.ready)
      .then(() => 'done' as const);

    const outcome = await Promise.race([loadTask, timeoutPromise]);

    const isLoaded =
      document.fonts.check('800 50px Montserrat', 'PART 1') ||
      Array.from(document.fonts).some(
        (face) =>
          face.family.replace(/['"]/g, '').toLowerCase() === 'montserrat' &&
          face.weight === '800' &&
          face.status === 'loaded',
      );

    if (isLoaded) return 'loaded';
    return outcome === 'timeout' ? 'fallback' : 'fallback';
  } catch {
    return 'error';
  }
}

export function loadEngineScript(): Promise<EngineWindow> {
  const win = window as EngineWindow;
  if (win.init && win.setStory && win.renderFrame) {
    return Promise.resolve(win);
  }

  if (engineLoadPromise) {
    return engineLoadPromise;
  }

  engineLoadPromise = new Promise<EngineWindow>((resolve, reject) => {
    const outCanvas = document.getElementById('out');
    if (!outCanvas) {
      engineLoadPromise = null;
      reject(new Error('Elemen canvas "out" belum tersedia di halaman.'));
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-engine="unimate"]');
    if (existing && win.__unimateEngineLoaded) {
      resolve(win);
      return;
    }

    const script = document.createElement('script');
    script.src = ENGINE_SCRIPT_URL;
    script.async = false;
    script.dataset.engine = 'unimate';

    script.onload = () => {
      win.__unimateEngineLoaded = true;
      if (typeof win.init === 'function' && typeof win.setStory === 'function' && typeof win.renderFrame === 'function') {
        resolve(win);
      } else {
        engineLoadPromise = null;
        reject(new Error('Fungsi mesin animasi (init, setStory, renderFrame) tidak ditemukan.'));
      }
    };

    script.onerror = () => {
      engineLoadPromise = null;
      reject(new Error('Gagal memuat berkas mesin animasi (./engine.js).'));
    };

    document.body.appendChild(script);
  });

  return engineLoadPromise;
}
