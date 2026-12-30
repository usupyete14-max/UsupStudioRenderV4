import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AI_VO_SCRIPT_ENDPOINT,
  countWordsWithoutTags,
  estimateVoDurationSeconds,
  extractAudioTags,
  generateVoScript,
  parseVoScriptResponse,
  stripSsmlAndMarkdown,
} from './voScript';

describe('voScript helpers', () => {
  it('strips SSML tags and markdown while keeping ElevenLabs v4 bracket audio tags', () => {
    const raw = '```text\n# Judul\n[whispers] Malam itu <break time="1s"/> **sangat** sunyi.\n```';
    const cleaned = stripSsmlAndMarkdown(raw);
    assert.equal(cleaned.includes('<break'), false);
    assert.equal(cleaned.includes('**'), false);
    assert.equal(cleaned.includes('# '), false);
    assert.ok(cleaned.includes('[whispers]'));
    assert.ok(cleaned.includes('Malam itu'));
    assert.ok(cleaned.includes('sangat'));
  });

  it('counts spoken words excluding inline audio tags and extracts unique tags', () => {
    const vo = '[curious] Apakah kereta terakhir sudah tiba? [short pause] [curious] Aku menunggu lama.';
    assert.equal(countWordsWithoutTags(vo), 8);
    assert.deepEqual(extractAudioTags(vo), ['[curious]', '[short pause]']);
  });

  it('estimates duration from spoken words plus pause tag allowances', () => {
    const plain = Array.from({ length: 135 }, () => 'kata').join(' ');
    assert.equal(estimateVoDurationSeconds(plain, 135), 60);

    const withPauses = `${plain} [short pause] [pause] [long pause]`;
    const est = estimateVoDurationSeconds(withPauses, 135);
    assert.ok(est > 62 && est < 63.5);
  });
});

describe('parseVoScriptResponse', () => {
  it('parses valid ElevenLabs v4 JSON response with segments and cleans accidental SSML', () => {
    const res = parseVoScriptResponse(
      JSON.stringify({
        judul: 'Hujan di Stasiun Tua',
        gaya_suara: 'Narator pria hangat, tempo tenang',
        script_vo: '[softly] Malam turun di stasiun tua. <break time="0.5s"/> [short pause] Ardi menatap jam.',
        segmen: [
          { adegan: 1, durasi: 3.0, teks_vo: '[softly] Malam turun di stasiun tua.' },
          { adegan: 2, durasi: 2.5, teks_vo: '[short pause] Ardi menatap jam.' },
        ],
      }),
    );

    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.data.judul, 'Hujan di Stasiun Tua');
    assert.equal(res.data.scriptVo.includes('<break'), false);
    assert.ok(res.data.scriptVo.includes('[softly]'));
    assert.equal(res.data.segmen.length, 2);
    assert.deepEqual(res.data.audioTags, ['[softly]', '[short pause]']);
    assert.equal(res.data.wordCount, 8);
  });

  it('rejects empty script_vo or malformed JSON', () => {
    assert.equal(parseVoScriptResponse('{"judul":"Kosong","script_vo":"   "}').ok, false);
    assert.equal(parseVoScriptResponse('bukan json').ok, false);
  });
});

describe('generateVoScript', () => {
  it('rejects empty script client-side without calling fetch', async () => {
    let called = false;
    const res = await generateVoScript({
      script: '   ',
      fetchImpl: async () => {
        called = true;
        return new Response('{}');
      },
    });
    assert.equal(called, false);
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.reason, 'validation');
  });

  it('posts main script and options to /api/ai/vo-script and returns parsed VO data', async () => {
    let seenUrl = '';
    let seenBody: Record<string, unknown> = {};
    const res = await generateVoScript({
      script: 'Ardi menunggu kereta terakhir di stasiun hujan.',
      voiceStyle: 'sinematik',
      voMode: 'narasi',
      fetchImpl: async (url, init) => {
        seenUrl = String(url);
        seenBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            text: JSON.stringify({
              judul: 'Kereta Terakhir',
              gaya_suara: 'Narator bariton sinematik',
              script_vo: '[low, steady voice] Ardi menunggu kereta terakhir... [short pause] di stasiun yang basah hujan.',
              segmen: [
                { adegan: 1, durasi: 4, teks_vo: '[low, steady voice] Ardi menunggu kereta terakhir...' },
              ],
            }),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });

    assert.equal(seenUrl, AI_VO_SCRIPT_ENDPOINT);
    assert.equal(seenBody.voiceStyle, 'sinematik');
    assert.equal(seenBody.voMode, 'narasi');
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.ok(res.data.scriptVo.includes('[low, steady voice]'));
      assert.equal(res.data.segmen.length, 1);
    }
  });
});
