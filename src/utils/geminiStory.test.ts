import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractJsonText,
  fetchAvailableGeminiModels,
  formatApiError,
  GEMINI_GENERATE_ENDPOINT,
  GEMINI_MODELS_ENDPOINT,
  generateStoryFromScript,
  loadSavedModel,
  saveModel,
  type StorageLike,
} from './geminiStory';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function makeMockResponse(body: unknown, status = 200): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const VALID_JSON = JSON.stringify({
  ukuran: [720, 1280],
  fps: 24,
  judul: 'Hujan di Sawah',
  shots: [
    {
      angle: 'drone',
      durasi: 2.5,
      kartu: 'intro',
      aktor: {
        karso: { pos: [1.6, 0.2, 0.4], aksi: 'diam', ekspresi: 'senang' },
      },
    },
    {
      angle: 'hero_rendah',
      durasi: 3,
      fokus: 'karso',
      teks: ['Hujan mulai turun di desa.'],
      aktor: {
        karso: { pos: [1.8, 0.1, 0.35], aksi: 'lambai', ekspresi: 'senang' },
      },
    },
  ],
});

test('model storage saves, loads, and strips models/ prefix', () => {
  const storage = createMemoryStorage();
  assert.equal(loadSavedModel(storage), 'gemini-3.5-flash-lite');
  assert.equal(saveModel('models/gemini-4-neon', storage), true);
  assert.equal(loadSavedModel(storage), 'gemini-4-neon');
});

test('extractJsonText strips markdown fences cleanly', () => {
  assert.equal(extractJsonText('```json\n{"fps":24}\n```'), '{"fps":24}');
  assert.equal(extractJsonText('  {"fps":24}  '), '{"fps":24}');
});

test('formatApiError returns server JSON error message or clean fallback', () => {
  assert.equal(
    formatApiError(404, JSON.stringify({ error: { message: 'Model tidak ditemukan.' } })),
    'Model tidak ditemukan.',
  );
  assert.match(formatApiError(429, ''), /429/);
  assert.match(formatApiError(500, ''), /500/);
});

test('fetchAvailableGeminiModels calls server endpoint without API key headers', async () => {
  let calledUrl = '';
  let hadApiKeyHeader = false;
  const result = await fetchAvailableGeminiModels(async (url, init) => {
    calledUrl = String(url);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    hadApiKeyHeader = 'x-goog-api-key' in headers;
    return makeMockResponse({
      models: [
        {
          id: 'gemini-helium',
          label: 'Gemini Helium',
          description: 'Cepat dan akurat.',
        },
      ],
    });
  });

  assert.equal(calledUrl, GEMINI_MODELS_ENDPOINT);
  assert.equal(hadApiKeyHeader, false);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.models[0].id, 'gemini-helium');
  }
});

test('generateStoryFromScript calls server endpoint without client API key', async () => {
  const calls: Array<{ url: string; body: Record<string, unknown>; headers: Record<string, string> }> = [];
  const fetchMock: typeof fetch = async (input, init) => {
    calls.push({
      url: String(input),
      body: JSON.parse(String(init?.body)),
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return makeMockResponse({ text: VALID_JSON });
  };

  const result = await generateStoryFromScript({
    script: 'Pagi hari Pak Karso menyapa di sawah.',
    model: 'gemini-helium',
    fetchImpl: fetchMock,
  });

  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, GEMINI_GENERATE_ENDPOINT);
  assert.equal('x-goog-api-key' in calls[0].headers, false);
  assert.equal('apiKey' in calls[0].body, false);
  assert.equal(calls[0].body.model, 'gemini-helium');
  if (result.ok) {
    assert.equal(result.repairCount, 0);
    assert.equal(result.story.judul, 'Hujan di Sawah');
  }
});

test('generateStoryFromScript retries via server with validator error and succeeds after repair', async () => {
  const requestBodies: Array<Record<string, unknown>> = [];
  const responses = [
    { text: JSON.stringify({ fps: 24, shots: [{ angle: 'terbang', durasi: 2 }] }) },
    { text: VALID_JSON },
  ];
  let idx = 0;

  const result = await generateStoryFromScript({
    script: 'Naskah uji perbaikan.',
    fetchImpl: async (_url, init) => {
      requestBodies.push(JSON.parse(String(init?.body)));
      return makeMockResponse(responses[idx++]);
    },
  });

  assert.equal(result.ok, true);
  assert.equal(requestBodies.length, 2);
  assert.equal(requestBodies[1].repairAttempt, 1);
  assert.equal(requestBodies[1].maxRepairs, 3);
  const sentError = requestBodies[1].validationError as { location: string; message: string };
  assert.match(sentError.location, /shots\[0\]\.angle/);
  if (result.ok) {
    assert.equal(result.repairCount, 1);
  }
});

test('generateStoryFromScript stops after 3 repair attempts (4 server calls total)', async () => {
  let count = 0;
  const result = await generateStoryFromScript({
    script: 'Naskah selalu error.',
    maxRepairs: 3,
    fetchImpl: async () => {
      count++;
      return makeMockResponse({
        text: JSON.stringify({ fps: 0, shots: [] }),
      });
    },
  });

  assert.equal(count, 4);
  assert.equal(result.ok, false);
  if (!result.ok && result.reason === 'validation') {
    assert.equal(result.repairCount, 3);
    assert.match(result.error.location, /fps/);
    assert.ok(result.lastJsonText.length > 0);
  } else {
    assert.fail('Expected validation failure result after max retries');
  }
});

test('generateStoryFromScript handles empty script and server HTTP errors cleanly', async () => {
  const noScript = await generateStoryFromScript({
    script: '   ',
  });
  assert.equal(noScript.ok, false);

  const serverErr = await generateStoryFromScript({
    script: 'Cerita pendek',
    fetchImpl: async () =>
      makeMockResponse({ error: { message: 'API key Gemini belum dikonfigurasi di Settings > Secrets.' } }, 503),
  });
  assert.equal(serverErr.ok, false);
  if (!serverErr.ok && serverErr.reason === 'api') {
    assert.match(serverErr.message, /Settings > Secrets/);
  }
});
