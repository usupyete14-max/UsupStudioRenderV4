/**
 * Exact sandbox srcdoc contract for v1 ES-module engine packages.
 * Runs inside <iframe sandbox="allow-scripts"> (NO allow-same-origin, NO network).
 * engine.js source code is sent via postMessage ("kode") rather than via URL.
 */
export const ENGINE_PACKAGE_SANDBOX_SRCDOC = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; img-src data: blob:; font-src data: blob:">
<script>
let M;
onmessage = async e => {
  if (e.source !== parent) return;
  const d = e.data;
  try {
    if (d.cmd === 'muat') {
      if (!M) M = await import(URL.createObjectURL(new Blob([d.kode], {type: 'text/javascript'})));
      const r = await M.siapkan(d.cerita);
      parent.postMessage({id: d.id, ok: true, durasi: r.durasi}, '*');
    }
    if (d.cmd === 'frame') {
      const bitmap = await createImageBitmap(M.gambar(d.t));
      parent.postMessage({id: d.id, ok: true, bitmap}, '*', [bitmap]);
    }
  } catch (x) { parent.postMessage({id: d.id, error: x.message}, '*'); }
};
</script>`;

export const ENGINE_PACKAGE_TIMEOUT_MS = 60_000;

interface PendingEntry {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: number;
}

/**
 * Host controller for a v1 sandboxed engine iframe.
 * - Matches every reply by request id
 * - Strictly checks event.source === iframe.contentWindow
 * - Uses 60-second timeout per command
 * - Sends engine.js code text via postMessage on first load
 * - Serializes frame requests so only one frame is in flight at a time
 */
export class EnginePackageSandboxClient {
  private iframe: HTMLIFrameElement;
  private engineCode: string;
  private hasSentCode = false;
  private nextId = 1;
  private pending = new Map<number, PendingEntry>();
  private frameChain: Promise<unknown> = Promise.resolve();
  private disposed = false;
  private handleMessageBound: (event: MessageEvent) => void;

  constructor(iframe: HTMLIFrameElement, engineCode: string) {
    this.iframe = iframe;
    this.engineCode = engineCode;
    this.handleMessageBound = this.handleMessage.bind(this);
    window.addEventListener('message', this.handleMessageBound);
  }

  private handleMessage(event: MessageEvent): void {
    if (this.disposed) return;
    if (event.source !== this.iframe.contentWindow) return;
    const data = event.data as Record<string, unknown> | null;
    if (!data || typeof data !== 'object') return;

    const id = typeof data.id === 'number' ? data.id : undefined;
    if (id === undefined) return;
    const entry = this.pending.get(id);
    if (!entry) return;

    this.pending.delete(id);
    window.clearTimeout(entry.timer);

    if (typeof data.error === 'string') {
      // Display the engine's exact error message verbatim
      entry.reject(new Error(data.error || 'Terjadi kesalahan pada engine.'));
      return;
    }
    if (data.ok === true) {
      entry.resolve(data);
      return;
    }
    entry.reject(new Error('Respons dari sandbox mesin tidak valid.'));
  }

  private send<T>(payload: Record<string, unknown>, timeoutMs = ENGINE_PACKAGE_TIMEOUT_MS): Promise<T> {
    if (this.disposed) {
      return Promise.reject(new Error('Sandbox mesin sudah ditutup.'));
    }
    const win = this.iframe.contentWindow;
    if (!win) {
      return Promise.reject(new Error('Iframe sandbox mesin belum siap.'));
    }

    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Waktu tunggu mesin habis (melebihi 60 detik).'));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        timer,
      });

      win.postMessage({ ...payload, id }, '*');
    });
  }

  async waitForLoad(timeoutMs = 15_000): Promise<void> {
    if (this.disposed) throw new Error('Sandbox mesin sudah ditutup.');
    if (this.iframe.dataset.loaded === 'true' && this.iframe.contentWindow) {
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.iframe.removeEventListener('load', onLoad);
        reject(new Error('Iframe sandbox mesin gagal dimuat dalam batas waktu.'));
      }, timeoutMs);

      const onLoad = () => {
        window.clearTimeout(timer);
        this.iframe.dataset.loaded = 'true';
        resolve();
      };

      this.iframe.addEventListener('load', onLoad, { once: true });
    });
  }

  async muat(cerita: unknown): Promise<{ durasi: number }> {
    await this.waitForLoad();
    const payload: Record<string, unknown> = {
      cmd: 'muat',
      cerita,
    };
    if (!this.hasSentCode) {
      payload.kode = this.engineCode;
      this.hasSentCode = true;
    }
    const res = await this.send<{ ok: true; durasi: number }>(
      payload,
      ENGINE_PACKAGE_TIMEOUT_MS,
    );
    const durasi = Number(res.durasi);
    if (!Number.isFinite(durasi) || durasi <= 0) {
      throw new Error('Mesin mengembalikan durasi yang tidak valid (harus > 0 detik).');
    }
    return { durasi };
  }

  /**
   * Requests a single frame sequentially: waits for any previous frame request
   * to settle before dispatching the next one.
   */
  renderAt(tSeconds: number): Promise<ImageBitmap> {
    const task = this.frameChain.then(async () => {
      if (this.disposed) {
        throw new Error('Sandbox mesin sudah ditutup.');
      }
      const res = await this.send<{ ok: true; bitmap: ImageBitmap }>(
        { cmd: 'frame', t: tSeconds },
        ENGINE_PACKAGE_TIMEOUT_MS,
      );
      if (!res.bitmap) {
        throw new Error('Frame bitmap dari sandbox mesin kosong.');
      }
      return res.bitmap;
    });
    // Keep the queue alive even if an individual frame errors
    this.frameChain = task.catch(() => undefined);
    return task;
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('message', this.handleMessageBound);
    for (const entry of this.pending.values()) {
      window.clearTimeout(entry.timer);
      entry.reject(new Error('Sandbox mesin ditutup.'));
    }
    this.pending.clear();
  }
}
