import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CONTOH_KARTUN_2D } from '../data/sampleKartun2dStory';
import {
  computeKartun2DCamera,
  deterministicHash,
  findShotAtTime,
} from './kartun2dEngine';
import { runKartun2DPipeline } from './kartun2dPipeline';
import {
  computeKartun2DTimeline,
  getSafeKartun2DPreviewFrame,
  parseAndValidateKartun2DStory,
} from './kartun2dValidator';
import { buildJsonTemplateForEngine, buildSkillRulesTemplate } from './jsonTemplate';

describe('kartun2dValidator', () => {
  it('validates the built-in CONTOH_KARTUN_2D sample story and computes safe preview frames', () => {
    const raw = JSON.stringify(CONTOH_KARTUN_2D, null, 2);
    const res = parseAndValidateKartun2DStory(raw);
    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.equal(res.story.mesin, 'kartun2d');
    assert.equal(res.story.shots.length, 4);
    assert.equal(res.timeline.width, 720);
    assert.equal(res.timeline.height, 1280);
    assert.equal(res.timeline.fps, 24);
    assert.ok(res.timeline.totalSeconds > 12);
    assert.equal(res.timeline.starts.length, 4);

    const safeIntro = getSafeKartun2DPreviewFrame(res.story, res.timeline, 0);
    assert.ok(safeIntro > 0, 'intro safe preview frame should skip opening fade-in');
    assert.ok(safeIntro < res.timeline.totalFrames);
  });

  it('normalizes odd dimensions to even numbers for H.264 and applies defaults safely', () => {
    const res = parseAndValidateKartun2DStory(
      JSON.stringify({
        ukuran: [721, 1281],
        fps: 24,
        shots: [
          {
            durasi: 2.5,
            latar: 'taman',
            kamera: 'lebar',
            aktor: [{ id: 'baru', x: 0.5 }],
          },
        ],
      }),
    );
    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.deepEqual(res.story.ukuran, [720, 1280]);
    assert.ok(res.story.tokoh.baru, 'auto-registers default profile for undeclared character id');
    assert.equal(res.story.shots[0].aktor[0].y, 0.74);
  });

  it('rejects empty JSON, malformed syntax, empty shots, zero duration, and bad hex colors', () => {
    assert.equal(parseAndValidateKartun2DStory('').ok, false);
    assert.equal(parseAndValidateKartun2DStory('{broken').ok, false);
    assert.equal(parseAndValidateKartun2DStory('[]').ok, false);
    assert.equal(parseAndValidateKartun2DStory(JSON.stringify({ shots: [] })).ok, false);
    assert.equal(
      parseAndValidateKartun2DStory(
        JSON.stringify({ shots: [{ durasi: 0, latar: 'taman', kamera: 'lebar', aktor: [] }] }),
      ).ok,
      false,
    );
    assert.equal(
      parseAndValidateKartun2DStory(
        JSON.stringify({
          gaya: { aksen: 'kuning' },
          shots: [{ durasi: 2, latar: 'taman', kamera: 'lebar', aktor: [] }],
        }),
      ).ok,
      false,
    );
  });
});

describe('kartun2dEngine pure helpers', () => {
  it('produces deterministic hash values, camera transforms, and shot slices', () => {
    assert.equal(deterministicHash(42.5), deterministicHash(42.5));
    const h = deterministicHash(12.34);
    assert.ok(h >= 0 && h < 1);

    const cam0 = computeKartun2DCamera('zoom_masuk', 0, 720, 1280);
    const cam1 = computeKartun2DCamera('zoom_masuk', 1, 720, 1280);
    assert.ok(cam1.scale > cam0.scale);

    const sliceStart = findShotAtTime(CONTOH_KARTUN_2D, 0.2);
    assert.equal(sliceStart.index, 0);
    const tl = computeKartun2DTimeline(CONTOH_KARTUN_2D);
    const sliceLast = findShotAtTime(CONTOH_KARTUN_2D, tl.totalSeconds - 0.1);
    assert.equal(sliceLast.index, CONTOH_KARTUN_2D.shots.length - 1);
  });
});

describe('runKartun2DPipeline', () => {
  it('repairs invalid JSON once and applies valid visual review updates', async () => {
    let callCount = 0;
    const mockFetch: typeof fetch = async (input) => {
      callCount++;
      const url = String(input);
      if (url.includes('/api/ai/generate') && callCount === 1) {
        return new Response(JSON.stringify({ text: '{"shots": []}' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/ai/generate')) {
        return new Response(
          JSON.stringify({
            text: JSON.stringify(CONTOH_KARTUN_2D),
            providerUsed: 'gemini',
            providerLabel: 'Gemini',
            modelUsed: 'gemini-3.5-flash-lite',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      // Visual review endpoint
      const updated = {
        ...CONTOH_KARTUN_2D,
        judul: 'Lentera Malam Cerah',
      };
      return new Response(
        JSON.stringify({
          text: JSON.stringify({
            perlu_perbaikan: true,
            ringkasan: 'Menyesuaikan judul agar lebih jelas.',
            perubahan: [{ shot: 1, masalah: 'judul', tindakan: 'Perjelas judul kartu' }],
            story: updated,
          }),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await runKartun2DPipeline({
      script: 'Bima dan Lina menemukan lentera ajaib di taman saat senja.',
      fetchImpl: mockFetch,
      maxReviewRounds: 1,
      captureFrames: () => [
        { shotIndex: 0, frameIndex: 12, mimeType: 'image/jpeg', data: 'AAA=' },
      ],
    });

    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.repairCount, 1);
    assert.equal(res.visualReviewRounds, 1);
    assert.equal(res.story.judul, 'Lentera Malam Cerah');
    assert.ok(res.preVisualReviewJson);
  });
});

describe('buildJsonTemplateForEngine', () => {
  it('sends concise rules (no literal sample JSON code blocks) for kartun2d, webgl2, and skill', () => {
    const k2dTemplate = buildJsonTemplateForEngine({ kind: 'kartun2d' });
    assert.ok(!k2dTemplate.includes('```json'), 'kartun2d template should send rules, not literal JSON');
    assert.ok(k2dTemplate.includes('"kartun2d"'));
    assert.ok(k2dTemplate.includes('"sekolah"'));
    assert.ok(k2dTemplate.includes('"kunang"'));

    const glTemplate = buildJsonTemplateForEngine({ kind: 'webgl2' });
    assert.ok(!glTemplate.includes('```json'), 'webgl2 template should send rules, not literal JSON');
    assert.ok(glTemplate.includes('"hero_rendah"'));
    assert.ok(glTemplate.includes('"karso"'));
    assert.ok(glTemplate.includes('"ketik_kode"'));
    assert.ok(glTemplate.includes('kecepatan_ketik'));
    assert.ok(glTemplate.includes('jeda_akhir'));

    const skillTemplate = buildJsonTemplateForEngine({
      kind: 'skill',
      skillName: 'Mesin Uji',
      skillMd: '# Panduan Uji',
    });
    assert.ok(!skillTemplate.includes('```json'), 'skill template should send rules, not literal JSON');
    assert.ok(skillTemplate.includes('Mesin Uji'));
    assert.ok(skillTemplate.includes('# Panduan Uji'));
    assert.ok(skillTemplate.includes('Aturan Wajib JSON Skill'));

    const rules = buildSkillRulesTemplate();
    assert.ok(!rules.includes('```json'), 'skill rules should not include literal JSON code blocks');
    assert.ok(rules.includes('SKILL.md'));
    assert.ok(rules.includes('manifest.json'));
    assert.ok(rules.includes('siapkan'));
    assert.ok(rules.includes('gambar'));
    assert.ok(rules.includes('allow-scripts'));
    assert.ok(rules.includes("connect-src 'none'"));
  });
});
