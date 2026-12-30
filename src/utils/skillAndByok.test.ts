import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import JSZip from 'jszip';
import {
  mergeEnvWithUserKeys,
  sanitizeUserApiKeys,
} from '../../server/aiProviders.ts';
import {
  CUSTOM_MODELS_STORAGE,
  USER_API_KEYS_STORAGE,
  buildUserKeyHeaders,
  loadCustomModels,
  loadUserApiKeys,
  maskApiKey,
  runSkillStoryPipeline,
  saveCustomModels,
  saveUserApiKeys,
  type StorageLike,
} from './geminiStory.ts';
import {
  parseSkillZipBuffer,
  validateBasicSkillStory,
} from './skillPackage.ts';
import {
  SKILL_IFRAME_CSP,
  buildSkillSandboxSrcDoc,
  escapeScriptContent,
} from './skillSandbox.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

async function buildZipBuffer(entries: Record<string, string>): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(entries)) {
    zip.file(path, content);
  }
  return zip.generateAsync({ type: 'uint8array' });
}

describe('BYOK API keys & custom models', () => {
  it('sanitizes user API keys and rejects invalid/oversized/non-ASCII values', () => {
    const sanitized = sanitizeUserApiKeys({
      gemini: '  AIzaTestKey123  ',
      openrouter: 'sk-or-v1-abc\nnewline',
      groq: '',
      openai: 'x'.repeat(600),
      unknown: 'should-be-ignored',
    });
    assert.deepEqual(sanitized, { gemini: 'AIzaTestKey123' });
  });

  it('merges user keys into a fresh env copy without mutating baseEnv', () => {
    const baseEnv = {
      GEMINI_API_KEY: 'server-gemini-key',
      GROQ_API_KEY: 'server-groq-key',
    };
    const merged = mergeEnvWithUserKeys(baseEnv, {
      gemini: 'user-gemini-key',
      openai: 'user-openai-key',
    });

    assert.equal(merged.GEMINI_API_KEY, 'user-gemini-key');
    assert.equal(merged.GROQ_API_KEY, 'server-groq-key');
    assert.equal(merged.OPENAI_API_KEY, 'user-openai-key');
    assert.equal(baseEnv.GEMINI_API_KEY, 'server-gemini-key');
    assert.equal('OPENAI_API_KEY' in baseEnv, false);
  });

  it('persists user keys and custom models in storage and builds masked display + header', () => {
    const storage = createMemoryStorage();
    assert.equal(maskApiKey(''), '');
    assert.equal(maskApiKey('short'), '••••');
    assert.equal(maskApiKey('AIzaSy1234567890wxyz'), 'AIza••••wxyz');

    saveUserApiKeys({ gemini: '  AIzaTest999  ', groq: '   ' }, storage);
    assert.deepEqual(loadUserApiKeys(storage), { gemini: 'AIzaTest999' });
    assert.deepEqual(buildUserKeyHeaders({ gemini: 'AIzaTest999' }), {
      'x-user-api-keys': JSON.stringify({ gemini: 'AIzaTest999' }),
    });
    assert.deepEqual(buildUserKeyHeaders({}), {});

    saveUserApiKeys({}, storage);
    assert.equal(storage.getItem(USER_API_KEYS_STORAGE), null);

    saveCustomModels(
      {
        openrouter: [
          {
            id: 'anthropic/claude-3.5-sonnet',
            label: 'Claude 3.5 Sonnet',
            description: 'Custom model',
          },
        ],
      },
      storage,
    );
    assert.ok(storage.getItem(CUSTOM_MODELS_STORAGE));
    const loaded = loadCustomModels(storage);
    assert.equal(loaded.openrouter?.[0]?.id, 'anthropic/claude-3.5-sonnet');
    assert.equal(loaded.openrouter?.[0]?.label, 'Claude 3.5 Sonnet');
  });
});

describe('validateBasicSkillStory', () => {
  it('accepts valid JSON, sums durasi across shots, and applies default ukuran/fps', () => {
    const result = validateBasicSkillStory(
      JSON.stringify({
        judul: 'Demo',
        shots: [{ durasi: 2.5 }, { durasi: 1.5, teks: ['Halo'] }],
      }),
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.totalSeconds, 4);
      assert.equal(result.width, 720);
      assert.equal(result.height, 1280);
      assert.equal(result.fps, 24);
      assert.equal(result.totalFrames, 96);
    }
  });

  it('rejects empty, malformed, non-object, empty shots, and zero duration', () => {
    assert.equal(validateBasicSkillStory('').ok, false);
    assert.equal(validateBasicSkillStory('{bad json').ok, false);
    assert.equal(validateBasicSkillStory('[]').ok, false);
    assert.equal(validateBasicSkillStory('{"shots": []}').ok, false);
    assert.equal(validateBasicSkillStory('{"shots": [{"durasi": 0}]}').ok, false);
  });
});

describe('parseSkillZipBuffer', () => {
  const validMd = '# Skill Neon Demo\n\nDeskripsi singkat.';
  const validEngine = 'async function siapkan(cerita, []) {} function gambar(t) {}';
  const validSample = JSON.stringify({
    judul: 'Contoh',
    shots: [{ durasi: 2 }, { durasi: 3 }],
  });

  it('parses a valid root-level zip', async () => {
    const buf = await buildZipBuffer({
      'SKILL.md': validMd,
      'engine.js': validEngine,
      'contoh.json': validSample,
    });
    const res = await parseSkillZipBuffer(buf, 'neon_demo.zip');
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.skill.name, 'Skill Neon Demo');
      assert.equal(res.skill.fileName, 'neon_demo.zip');
      assert.equal(res.skill.skillMd, validMd);
      assert.equal(res.skill.engineJs, validEngine);
    }
  });

  it('parses a valid nested single-folder zip and ignores __MACOSX', async () => {
    const buf = await buildZipBuffer({
      '__MACOSX/._SKILL.md': 'junk',
      'my-skill/SKILL.md': validMd,
      'my-skill/engine.js': validEngine,
      'my-skill/contoh.json': validSample,
    });
    const res = await parseSkillZipBuffer(buf, 'nested.zip');
    assert.equal(res.ok, true);
  });

  it('rejects missing required files, invalid contoh.json, and path traversal', async () => {
    const missingBuf = await buildZipBuffer({
      'SKILL.md': validMd,
      'engine.js': validEngine,
    });
    const missingRes = await parseSkillZipBuffer(missingBuf, 'missing.zip');
    assert.equal(missingRes.ok, false);
    if (!missingRes.ok) {
      assert.match(missingRes.message, /contoh\.json/);
    }

    const badSampleBuf = await buildZipBuffer({
      'SKILL.md': validMd,
      'engine.js': validEngine,
      'contoh.json': '{"shots": []}',
    });
    const badSampleRes = await parseSkillZipBuffer(badSampleBuf, 'bad.zip');
    assert.equal(badSampleRes.ok, false);

    const rawTraversalZip = await buildZipBuffer({
      'aa/evil.js': 'alert(1)',
      'SKILL.md': validMd,
      'engine.js': validEngine,
      'contoh.json': validSample,
    });
    // Rewrite "aa/evil.js" -> "../evil.js" directly on raw bytes (equal length: 10 bytes)
    const traversalBuf = Uint8Array.from(rawTraversalZip);
    const needle = new TextEncoder().encode('aa/evil.js');
    const replacement = new TextEncoder().encode('../evil.js');
    for (let i = 0; i <= traversalBuf.length - needle.length; i++) {
      let match = true;
      for (let j = 0; j < needle.length; j++) {
        if (traversalBuf[i + j] !== needle[j]) {
          match = false;
          break;
        }
      }
      if (match) {
        traversalBuf.set(replacement, i);
      }
    }
    const traversalRes = await parseSkillZipBuffer(traversalBuf, 'evil.zip');
    assert.equal(traversalRes.ok, false);
    if (!traversalRes.ok) {
      assert.match(traversalRes.message, /tidak aman/);
    }
  });
});

describe('skillSandbox', () => {
  it('escapes closing script tags and includes strict CSP and canvas/bridge contract', () => {
    const escaped = escapeScriptContent('const s = "</SCRIPT><script>";');
    assert.equal(escaped.toLowerCase().includes('</script'), false);

    const doc = buildSkillSandboxSrcDoc(
      'async function siapkan(cerita) {} function gambar(t) { /* </script> */ }',
    );
    assert.ok(SKILL_IFRAME_CSP.includes("default-src 'none'"));
    assert.ok(SKILL_IFRAME_CSP.includes("connect-src 'none'"));
    assert.ok(doc.includes(SKILL_IFRAME_CSP));
    assert.ok(doc.includes('<canvas id="c"'));
    assert.ok(doc.includes("resolveEntry('siapkan')"));
    assert.ok(doc.includes("resolveEntry('gambar')"));
    assert.ok(doc.includes('await fnSiapkan(msg.story, [])'));
    assert.ok(doc.includes('await fnGambar(t)'));
    assert.ok(doc.includes('createImageBitmap(canvas)'));
    assert.ok(doc.includes('skill:frame'));
    assert.ok(!doc.includes('/* </script> */'));
  });
});

describe('runSkillStoryPipeline', () => {
  it('sends skillContext + user key header and retries repair on invalid JSON/shots', async () => {
    const calls: Array<{ body: Record<string, unknown>; headers: Record<string, string> }> = [];
    const mockFetch: typeof fetch = async (_input, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      calls.push({ body, headers });

      if (calls.length === 1) {
        return new Response(JSON.stringify({ text: '{"shots": []}' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(
        JSON.stringify({
          text: JSON.stringify({ shots: [{ durasi: 2 }, { durasi: 3 }] }),
          providerUsed: 'gemini',
          providerLabel: 'Gemini',
          modelUsed: 'gemini-3.5-flash-lite',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await runSkillStoryPipeline({
      script: 'Pagi hari di kota hujan.',
      skill: {
        name: 'Skill Hujan',
        skillMd: '# Skill Hujan\nBuat animasi hujan.',
        sampleJson: '{"shots":[{"durasi":2}]}',
      },
      userApiKeys: { gemini: 'user-key-123' },
      fetchImpl: mockFetch,
    });

    assert.equal(res.ok, true);
    assert.equal(calls.length, 2);
    assert.equal(
      calls[0].headers['x-user-api-keys'],
      JSON.stringify({ gemini: 'user-key-123' }),
    );
    const skillContext = calls[0].body.skillContext as Record<string, string>;
    assert.equal(skillContext.name, 'Skill Hujan');
    assert.match(skillContext.skillMd, /Skill Hujan/);
    assert.match(skillContext.sampleJson, /durasi/);
    assert.equal(calls[1].body.repairAttempt, 1);
    if (res.ok) {
      assert.equal(res.repairCount, 1);
      assert.equal(res.story.shots.length, 2);
    }
  });
});
