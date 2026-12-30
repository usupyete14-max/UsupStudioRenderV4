import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BEBAS_SKILL_TEMPLATE } from '../../server/bebasSkillTemplate.ts';
import {
  AI_AUTO_CREATE_SKILL_ENDPOINT,
  AI_AUTO_REVIEW_ENDPOINT,
  AI_AUTO_REVISE_ENDPOINT,
  AI_AUTO_STUDY_ENDPOINT,
  buildSkillPackageFromAuto,
  parseAutoReviewResponse,
  parseAutoRevisionResponse,
  parseAutoSkillResponse,
  parseAutoStudyResponse,
  runAutoModePipeline,
  runAutoRevision,
  slugifySkillName,
  validateEngineJsContract,
} from './autoMode';
import { AI_GENERATE_ENDPOINT } from './geminiStory';
import {
  exportSkillToZipBlob,
  parseSkillZipBuffer,
  validateBasicSkillStory,
} from './skillPackage';
import { computeSkillMiddleShotTimes } from './skillSandboxCapture';

const VALID_ENGINE_JS = `
async function siapkan(cerita, fonts) {
  window.__ready = Boolean(cerita);
}
function gambar(t) {
  var c = document.getElementById('c');
  var ctx = c.getContext('2d');
  ctx.fillStyle = '#1d3557';
  ctx.fillRect(0, 0, c.width, c.height);
}
`;

const SAMPLE_STUDY = {
  judul: 'Hujan di Stasiun Tua',
  ringkasan: 'Ardi menunggu kereta terakhir lalu bertemu Nisa.',
  suasana: 'Misterius hangat saat hujan malam',
  gaya_visual: {
    nama: 'Ilustrasi flat sinematik',
    palet: ['#101828', '#1d3557', '#f4a261', '#ffd23f'],
    pencahayaan: 'Lampu peron hangat kontras dengan langit biru gelap',
    efek: 'Hujan halus dan pendar lampu',
  },
  tokoh: [
    {
      id: 'ardi',
      nama: 'Ardi',
      peran: 'Penumpang',
      ciri_tetap: 'Jaket kuning, koper merah, rambut hitam pendek',
    },
    {
      id: 'nisa',
      nama: 'Nisa',
      peran: 'Pendatang',
      ciri_tetap: 'Payung biru, mantel abu-abu gelap, rambut panjang dikuncir',
    },
  ],
  tempat: [
    {
      id: 'peron',
      nama: 'Peron Stasiun Tua',
      deskripsi: 'Atap seng berkarat, bangku kayu, lampu gantung kuning, rel basah',
    },
  ],
  benda: [
    {
      id: 'koper_merah',
      nama: 'Koper Merah',
      deskripsi: 'Koper kulit merah tua dengan pegangan cokelat',
    },
  ],
  adegan: [
    {
      nomor: 1,
      durasi: 3,
      tempat: 'peron',
      tokoh: ['ardi'],
      benda: ['koper_merah'],
      kamera: 'lebar',
      aksi: 'Ardi berdiri menunggu kereta di bawah lampu peron.',
      dialog: ['Kereta terakhir belum juga tiba.'],
    },
    {
      nomor: 2,
      durasi: 3.5,
      tempat: 'peron',
      tokoh: ['ardi', 'nisa'],
      benda: ['koper_merah'],
      kamera: 'zoom_masuk',
      aksi: 'Nisa datang membawa payung biru.',
      dialog: ['Kau masih menunggu di sini?'],
    },
  ],
};

function mockJsonRes(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('BEBAS_SKILL_TEMPLATE', () => {
  it('satisfies sandbox contract and valid sample JSON without network or Math.random', () => {
    const engineCheck = validateEngineJsContract(BEBAS_SKILL_TEMPLATE.engineJs);
    assert.equal(engineCheck.ok, true);
    assert.equal(BEBAS_SKILL_TEMPLATE.engineJs.includes('Math.random'), false);
    assert.ok(BEBAS_SKILL_TEMPLATE.engineJs.includes("getElementById('c')"));

    const sampleCheck = validateBasicSkillStory(BEBAS_SKILL_TEMPLATE.sampleJson);
    assert.equal(sampleCheck.ok, true);
    if (sampleCheck.ok) {
      assert.ok(sampleCheck.story.shots.length >= 2);
      assert.ok(sampleCheck.totalSeconds > 0);
    }
  });

  it('accepts window.siapkan/window.gambar and const arrow declarations in validateEngineJsContract', () => {
    const windowForm = `
      window.siapkan = async function (cerita, fonts) { window.__c = cerita; };
      window.gambar = function (t) { return t; };
    `;
    const constForm = `
      const siapkan = async (cerita, fonts) => { window.__c = cerita; };
      const gambar = (t) => t;
    `;
    assert.equal(validateEngineJsContract(windowForm).ok, true);
    assert.equal(validateEngineJsContract(constForm).ok, true);
    assert.equal(validateEngineJsContract('window.siapkan = () => {};').ok, false);
  });
});

describe('validateEngineJsContract', () => {
  it('accepts valid engine.js and rejects missing functions, fetch, script close tag, and syntax errors', () => {
    assert.equal(validateEngineJsContract(VALID_ENGINE_JS).ok, true);
    assert.equal(validateEngineJsContract('function gambar(t) {}').ok, false);
    assert.equal(validateEngineJsContract('async function siapkan(c) {}').ok, false);
    assert.equal(
      validateEngineJsContract(
        'async function siapkan(c) { fetch("https://x"); } function gambar(t) {}',
      ).ok,
      false,
    );
    assert.equal(
      validateEngineJsContract(
        'async function siapkan(c) {} function gambar(t) { /* </script> */ }',
      ).ok,
      false,
    );
    assert.equal(
      validateEngineJsContract(
        'async function siapkan(c) { function gambar(t) { {{{',
      ).ok,
      false,
    );
  });
});

describe('autoMode parsers & zip round-trip', () => {
  it('parses study JSON and rejects missing adegan', () => {
    const okRes = parseAutoStudyResponse(JSON.stringify(SAMPLE_STUDY));
    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      assert.equal(okRes.study.tokoh.length, 2);
      assert.equal(okRes.study.tempat.length, 1);
      assert.equal(okRes.study.benda.length, 1);
      assert.equal(okRes.study.adegan.length, 2);
    }
    assert.equal(parseAutoStudyResponse('{"judul":"Kosong","adegan":[]}').ok, false);
    assert.equal(parseAutoStudyResponse('bukan json').ok, false);
  });

  it('parses skill response, builds SkillPackage, and round-trips through exportSkillToZipBlob', async () => {
    const parsed = parseAutoSkillResponse(
      JSON.stringify({
        nama: 'Stasiun Hujan!',
        skillMd: '# Stasiun Hujan\n\nSkill khusus.',
        engineJs: VALID_ENGINE_JS,
        sampleJson: { ukuran: [720, 1280], fps: 24, shots: [{ durasi: 2 }, { durasi: 3 }] },
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.equal(slugifySkillName(parsed.draft.name), 'stasiun_hujan');
    const pkg = buildSkillPackageFromAuto(parsed.draft);
    assert.equal(pkg.fileName, 'stasiun_hujan.zip');
    assert.ok(pkg.sizeBytes > 0);

    const zipBlob = await exportSkillToZipBlob(pkg);
    const buf = new Uint8Array(await zipBlob.arrayBuffer());
    const reParsed = await parseSkillZipBuffer(buf, pkg.fileName);
    assert.equal(reParsed.ok, true);
    if (reParsed.ok) {
      assert.equal(reParsed.skill.engineJs, pkg.engineJs);
      assert.equal(reParsed.skill.skillMd, pkg.skillMd);
    }
  });

  it('computes middle timestamps for sandbox frame capture', () => {
    const times = computeSkillMiddleShotTimes({
      shots: [{ durasi: 2 }, { durasi: 4 }, { durasi: 1 }],
    });
    assert.deepEqual(times, [1, 4, 6.5]);
  });

  it('safely ignores invalid engineJs patches inside review response', () => {
    const story = { shots: [{ durasi: 3 }] };
    const res = parseAutoReviewResponse(
      JSON.stringify({
        perlu_perbaikan: true,
        ringkasan: 'Menyesuaikan adegan 1.',
        perubahan: [{ shot: 1, masalah: 'terlalu gelap', tindakan: 'Terangkan latar' }],
        story: { shots: [{ durasi: 3.5 }] },
        engineJs: 'function broken() {{{',
      }),
      story,
      VALID_ENGINE_JS,
    );
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.engineUpdated, false);
      assert.equal(res.engineJs, VALID_ENGINE_JS);
      assert.equal(res.story.shots[0].durasi, 3.5);
      assert.match(res.warning ?? '', /diabaikan/i);
    }
  });
});

describe('runAutoModePipeline & runAutoRevision', () => {
  it('runs all 5 stages with up to 3 sandbox review rounds and updates engineJs', async () => {
    const endpoints: string[] = [];
    let reviewCount = 0;

    const result = await runAutoModePipeline({
      script: 'Malam hujan di stasiun tua. Ardi menunggu kereta lalu Nisa datang.',
      captureFrames: async ({ story }) =>
        story.shots.map((_, i) => ({
          shotIndex: i,
          frameIndex: i * 24 + 12,
          mimeType: 'image/jpeg' as const,
          data: 'ZmFrZQ==',
        })),
      fetchImpl: async (url) => {
        const u = String(url);
        endpoints.push(u);

        if (u === AI_AUTO_STUDY_ENDPOINT) {
          return mockJsonRes({ text: JSON.stringify(SAMPLE_STUDY) });
        }
        if (u === AI_AUTO_CREATE_SKILL_ENDPOINT) {
          return mockJsonRes({
            text: JSON.stringify({
              nama: 'Stasiun Tua',
              skillMd: '# Stasiun Tua\nDokumentasi',
              engineJs: VALID_ENGINE_JS,
              sampleJson: { shots: [{ durasi: 2 }, { durasi: 2 }] },
            }),
          });
        }
        if (u === AI_GENERATE_ENDPOINT) {
          return mockJsonRes({
            text: JSON.stringify({
              ukuran: [720, 1280],
              fps: 24,
              judul: 'Hujan di Stasiun Tua',
              shots: [{ durasi: 3 }, { durasi: 3.5 }],
            }),
          });
        }
        if (u === AI_AUTO_REVIEW_ENDPOINT) {
          reviewCount++;
          if (reviewCount === 1) {
            return mockJsonRes({
              text: JSON.stringify({
                perlu_perbaikan: true,
                ringkasan: 'Lampu kurang terang.',
                perubahan: [{ shot: 1, masalah: 'gelap', tindakan: 'Terangkan warna latar' }],
                story: {
                  ukuran: [720, 1280],
                  fps: 24,
                  judul: 'Hujan di Stasiun Tua',
                  shots: [{ durasi: 3.2 }, { durasi: 3.5 }],
                },
                engineJs: VALID_ENGINE_JS.replace('#1d3557', '#264653'),
              }),
            });
          }
          return mockJsonRes({
            text: JSON.stringify({
              perlu_perbaikan: false,
              ringkasan: 'Sudah cerah dan konsisten.',
              perubahan: [],
            }),
          });
        }
        throw new Error(`Unexpected endpoint: ${u}`);
      },
    });

    assert.equal(result.ok, true);
    assert.deepEqual(endpoints, [
      AI_AUTO_STUDY_ENDPOINT,
      AI_AUTO_CREATE_SKILL_ENDPOINT,
      AI_GENERATE_ENDPOINT,
      AI_AUTO_REVIEW_ENDPOINT,
      AI_AUTO_REVIEW_ENDPOINT,
    ]);
    if (result.ok) {
      assert.equal(result.reusedExistingSkill, false);
      assert.equal(result.reviewRounds, 2);
      assert.equal(result.reviewChanges.length, 1);
      assert.equal(result.story.shots[0].durasi, 3.2);
      assert.ok(result.skill.engineJs.includes('#264653'));
    }
  });

  it('reuses existing skill for Bagian 2 and skips stage 2 creation', async () => {
    const endpoints: string[] = [];
    const existingSkill = buildSkillPackageFromAuto({
      name: 'Stasiun Tua Bagian 1',
      skillMd: '# Stasiun Tua',
      engineJs: VALID_ENGINE_JS,
      sampleJson: JSON.stringify({ shots: [{ durasi: 2 }] }),
    });

    const res = await runAutoModePipeline({
      script: 'Bagian 2: Kereta tiba di peron, Ardi dan Nisa naik bersama.',
      reuseSkill: existingSkill,
      fetchImpl: async (url, init) => {
        const u = String(url);
        endpoints.push(u);
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        if (u === AI_AUTO_STUDY_ENDPOINT) {
          assert.ok(body.reusedSkill);
          return mockJsonRes({ text: JSON.stringify(SAMPLE_STUDY) });
        }
        if (u === AI_GENERATE_ENDPOINT) {
          return mockJsonRes({
            text: JSON.stringify({ shots: [{ durasi: 3 }, { durasi: 4 }] }),
          });
        }
        throw new Error(`Should not call ${u} in Bagian 2 without captureFrames`);
      },
    });

    assert.equal(res.ok, true);
    assert.deepEqual(endpoints, [AI_AUTO_STUDY_ENDPOINT, AI_GENERATE_ENDPOINT]);
    if (res.ok) {
      assert.equal(res.reusedExistingSkill, true);
      assert.equal(res.skill.id, existingSkill.id);
    }
  });

  it('applies natural-language revision updating story JSON and engine.js', async () => {
    const skill = buildSkillPackageFromAuto({
      name: 'Stasiun Tua',
      skillMd: '# Stasiun Tua',
      engineJs: VALID_ENGINE_JS,
      sampleJson: JSON.stringify({ shots: [{ durasi: 2 }] }),
    });
    const revParsed = parseAutoRevisionResponse(
      JSON.stringify({
        ringkasan: 'Latar diubah lebih hangat dan durasi shot 1 ditambah.',
        ubahEngine: true,
        story: { shots: [{ durasi: 5 }] },
        engineJs: VALID_ENGINE_JS.replace('#1d3557', '#e76f51'),
      }),
      skill.engineJs,
    );
    assert.equal(revParsed.ok, true);

    const revRes = await runAutoRevision({
      instruction: 'Ubah langit jadi jingga hangat dan perlambat adegan 1',
      script: 'Malam di stasiun',
      studyJson: JSON.stringify(SAMPLE_STUDY),
      skill,
      currentStoryJson: JSON.stringify({ shots: [{ durasi: 3 }] }),
      fetchImpl: async (url) => {
        assert.equal(String(url), AI_AUTO_REVISE_ENDPOINT);
        return mockJsonRes({
          text: JSON.stringify({
            ringkasan: 'Langit diubah menjadi jingga hangat dan durasi adegan 1 menjadi 5 detik.',
            ubahEngine: true,
            story: { shots: [{ durasi: 5 }] },
            engineJs: VALID_ENGINE_JS.replace('#1d3557', '#e76f51'),
          }),
        });
      },
    });

    assert.equal(revRes.ok, true);
    if (revRes.ok) {
      assert.equal(revRes.engineUpdated, true);
      assert.equal(revRes.story.shots[0].durasi, 5);
      assert.ok(revRes.engineJs.includes('#e76f51'));
    }
  });
});
