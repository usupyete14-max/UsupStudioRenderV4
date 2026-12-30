import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  computeVisualCheckTimes,
  detectZipPackageFormat,
  parseEnginePackageZipBuffer,
} from './enginePackage';
import { ENGINE_PACKAGE_SANDBOX_SRCDOC } from './enginePackageSandbox';

async function buildZip(files: Record<string, string>): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(files)) {
    zip.file(path, content);
  }
  return zip.generateAsync({ type: 'uint8array' });
}

test('detectZipPackageFormat detects new format ONLY when manifest.json has mesin and api', async () => {
  const v1 = await buildZip({
    'manifest.json': JSON.stringify({
      nama: 'Mesin 3D Demo',
      versi: 1,
      mesin: 'engine.js',
      contoh: 'contoh.json',
      format: 'references/format.md',
      lebar: 720,
      tinggi: 1280,
      fps: 24,
      api: ['info', 'siapkan', 'gambar'],
      jaringan: false,
    }),
    'engine.js': 'export const info = {versi:1};',
    'contoh.json': '{"adegan":[{"durasi":3}]}',
    'references/format.md': '# Format',
  });
  assert.equal(await detectZipPackageFormat(v1), 'engine-v1');

  // Manifest missing "api" must stay legacy
  const missingApi = await buildZip({
    'manifest.json': JSON.stringify({ nama: 'Legacy', mesin: 'engine.js' }),
    'SKILL.md': '# Old',
    'engine.js': 'function siapkan(){}',
    'contoh.json': '{"shots":[{"durasi":2}]}',
  });
  assert.equal(await detectZipPackageFormat(missingApi), 'legacy');

  // Manifest missing "mesin" must stay legacy
  const missingMesin = await buildZip({
    'manifest.json': JSON.stringify({ nama: 'Legacy', api: ['siapkan'] }),
    'SKILL.md': '# Old',
    'engine.js': 'function siapkan(){}',
    'contoh.json': '{"shots":[{"durasi":2}]}',
  });
  assert.equal(await detectZipPackageFormat(missingMesin), 'legacy');

  // Classic legacy zip stays legacy
  const legacy = await buildZip({
    'SKILL.md': '# Old Skill',
    'engine.js': 'function siapkan(){}',
    'contoh.json': '{"shots":[{"durasi":2}]}',
  });
  assert.equal(await detectZipPackageFormat(legacy), 'legacy');
});

test('parseEnginePackageZipBuffer reads custom filenames and dimensions from manifest (root and single wrapper folder)', async () => {
  const engineCode = '/* verbatim */\nexport const info = { versi: 1, lebar: 540, tinggi: 960, fps: 30 };\n';
  const wrappedZip = await buildZip({
    'paket_custom/manifest.json': JSON.stringify({
      nama: 'Mesin Kertas 3D',
      versi: 1,
      mesin: 'src/mesin_utama.mjs',
      contoh: 'data/demo_cerita.json',
      format: 'docs/panduan.md',
      lebar: 540,
      tinggi: 960,
      fps: 30,
      api: ['info', 'siapkan', 'gambar'],
      jaringan: false,
    }),
    'paket_custom/src/mesin_utama.mjs': engineCode,
    'paket_custom/data/demo_cerita.json': '{"judul":"Uji","babak":[{"durasi":4}]}',
    'paket_custom/docs/panduan.md': '# Panduan format',
    'paket_custom/SKILL.md': 'ignored',
    'paket_custom/assets/logo.png': 'ignored',
  });

  assert.equal(await detectZipPackageFormat(wrappedZip), 'engine-v1');
  const res = await parseEnginePackageZipBuffer(wrappedZip, 'paket_custom.zip');
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.pkg.name, 'Mesin Kertas 3D');
  assert.equal(res.pkg.manifest.lebar, 540);
  assert.equal(res.pkg.manifest.tinggi, 960);
  assert.equal(res.pkg.manifest.fps, 30);
  assert.equal(res.pkg.engineJs, engineCode);
  assert.equal(res.pkg.formatMd, '# Panduan format');
  assert.match(res.pkg.sampleJson, /"judul": "Uji"/);
});

test('parseEnginePackageZipBuffer names exact missing files from manifest', async () => {
  const incompleteZip = await buildZip({
    'manifest.json': JSON.stringify({
      nama: 'Kurang File',
      versi: 1,
      mesin: 'mesin.js',
      contoh: 'contoh_khusus.json',
      format: 'references/aturan.md',
      lebar: 720,
      tinggi: 1280,
      fps: 24,
      api: ['siapkan', 'gambar'],
      jaringan: false,
    }),
    'mesin.js': 'export async function siapkan(){}',
  });

  const res = await parseEnginePackageZipBuffer(incompleteZip, 'kurang.zip');
  assert.equal(res.ok, false);
  if (res.ok) return;
  assert.match(res.message, /contoh_khusus\.json/);
  assert.match(res.message, /references\/aturan\.md/);
});

test('computeVisualCheckTimes samples at 70% of each scene with 3s default duration', () => {
  const withAdegan = computeVisualCheckTimes(
    { adegan: [{ durasi: 2, label: 'Pembuka' }, { label: 'Konflik' }, { durasi: 5 }] },
    10,
  );
  assert.equal(withAdegan.length, 3);
  assert.equal(withAdegan[0].label, 'Pembuka');
  assert.equal(Number(withAdegan[0].sampleTimeSeconds.toFixed(2)), 1.4);
  // Second scene omits durasi -> defaults to 3s -> starts at 2, 70% = 4.1
  assert.equal(withAdegan[1].durationSeconds, 3);
  assert.equal(Number(withAdegan[1].sampleTimeSeconds.toFixed(2)), 4.1);
  // Third scene starts at 5, durasi 5 -> 70% = 8.5
  assert.equal(Number(withAdegan[2].sampleTimeSeconds.toFixed(2)), 8.5);

  const fallback = computeVisualCheckTimes({ kustom: true }, 9);
  assert.equal(fallback.length, 3);
  assert.equal(Number(fallback[0].sampleTimeSeconds.toFixed(2)), 2.1);
  assert.equal(Number(fallback[1].sampleTimeSeconds.toFixed(2)), 5.1);
  assert.equal(Number(fallback[2].sampleTimeSeconds.toFixed(2)), 8.1);
});

test('ENGINE_PACKAGE_SANDBOX_SRCDOC keeps strict CSP and exact postMessage protocol', () => {
  assert.match(
    ENGINE_PACKAGE_SANDBOX_SRCDOC,
    /default-src 'none'; script-src 'unsafe-inline' blob:; img-src data: blob:; font-src data: blob:/,
  );
  assert.match(ENGINE_PACKAGE_SANDBOX_SRCDOC, /e\.source !== parent/);
  assert.match(ENGINE_PACKAGE_SANDBOX_SRCDOC, /d\.cmd === 'muat'/);
  assert.match(ENGINE_PACKAGE_SANDBOX_SRCDOC, /d\.cmd === 'frame'/);
  assert.match(ENGINE_PACKAGE_SANDBOX_SRCDOC, /createImageBitmap\(M\.gambar\(d\.t\)\)/);
});
