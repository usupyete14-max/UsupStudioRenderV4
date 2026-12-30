import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AiProviderError,
  buildAttemptPlan,
  formatUpstreamError,
  listProvidersWithStatus,
  runWithFallback,
} from '../../server/aiProviders.ts';
import { computeMiddleShotFrames } from './frameCapture';
import {
  AI_GENERATE_ENDPOINT,
  AI_PLAN_ENDPOINT,
  AI_REVIEW_ENDPOINT,
  parseReviewResponse,
  runFullStoryPipeline,
  summarizeFallbackTrail,
} from './geminiStory';
import type { Story } from '../types/story';

const VALID_STORY: Story = {
  ukuran: [720, 1280],
  fps: 24,
  judul: 'Malam di Dapur',
  latar: 'dapur',
  shots: [
    {
      angle: 'sejajar',
      durasi: 2,
      fokus: 'sari',
      teks: ['Siapa yang mengetuk pintu?'],
      aktor: {
        sari: { pos: [2.2, -0.2, 0], aksi: 'diam', ekspresi: 'kaget' },
      },
    },
    {
      angle: 'drone',
      durasi: 4,
      fokus: 'karso',
      teks: ['Jangan dibuka, Sari!'],
      aktor: {
        karso: { pos: [2.0, 0.2, 0], aksi: 'tunjuk', ekspresi: 'kaget' },
      },
    },
  ],
};

function makeMockResponse(body: unknown, status = 200): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('listProvidersWithStatus returns boolean configured status without leaking secret values', () => {
  const secretValue = 'sk-super-secret-value-12345';
  const providers = listProvidersWithStatus({
    GEMINI_API_KEY: secretValue,
    OPENROUTER_API_KEY: '',
    GROQ_API_KEY: 'gsk-secret-key',
    OPENAI_API_KEY: undefined,
  });

  assert.equal(providers.length, 4);
  assert.deepEqual(
    providers.map((p) => [p.id, p.configured]),
    [
      ['gemini', true],
      ['openrouter', false],
      ['groq', true],
      ['openai', false],
    ],
  );
  const serialized = JSON.stringify(providers);
  assert.equal(serialized.includes(secretValue), false);
  assert.equal(serialized.includes('gsk-secret-key'), false);
});

test('buildAttemptPlan adds gemini-3.5-flash-lite fallback for gemini-helium and appends configured providers', () => {
  const env = {
    GEMINI_API_KEY: 'g-key',
    OPENROUTER_API_KEY: 'or-key',
    GROQ_API_KEY: 'groq-key',
    OPENAI_API_KEY: 'oa-key',
  };

  const plan = buildAttemptPlan('gemini', 'gemini-helium', env, false);
  assert.deepEqual(plan, [
    { provider: 'gemini', model: 'gemini-helium' },
    { provider: 'gemini', model: 'gemini-3.5-flash-lite' },
    { provider: 'openrouter', model: 'openai/gpt-4o-mini' },
    { provider: 'groq', model: 'openai/gpt-oss-120b' },
    { provider: 'groq', model: 'openai/gpt-oss-20b' },
    { provider: 'openai', model: 'gpt-4o-mini' },
  ]);
});

test('buildAttemptPlan skips unconfigured providers and upgrades text-only defaults for vision', () => {
  const env = {
    GROQ_API_KEY: 'groq-key',
    OPENROUTER_API_KEY: 'or-key',
  };

  const visionPlan = buildAttemptPlan('groq', 'llama-3.3-70b-versatile', env, true);
  assert.deepEqual(visionPlan, [
    { provider: 'groq', model: 'meta-llama/llama-4-scout-17b-16e-instruct' },
    { provider: 'openrouter', model: 'openai/gpt-4o-mini' },
  ]);

  const orVisionPlan = buildAttemptPlan(
    'openrouter',
    'meta-llama/llama-3.3-70b-instruct',
    env,
    true,
  );
  assert.equal(orVisionPlan[0].model, 'openai/gpt-4o-mini');
});

test('runWithFallback automatically recovers from 503 and 429 and records fallbackTrail', async () => {
  const attempts = [
    { provider: 'gemini' as const, model: 'gemini-helium' },
    { provider: 'gemini' as const, model: 'gemini-3.5-flash-lite' },
    { provider: 'groq' as const, model: 'llama-3.3-70b-versatile' },
  ];

  const result = await runWithFallback(attempts, async (attempt) => {
    if (attempt.model === 'gemini-helium') {
      throw new AiProviderError('gemini', 503, 'Gemini sedang padat (503).');
    }
    if (attempt.model === 'gemini-3.5-flash-lite') {
      throw new AiProviderError('gemini', 429, 'Kuota Gemini habis (429).');
    }
    return '{"ok":true}';
  });

  assert.equal(result.providerUsed, 'groq');
  assert.equal(result.modelUsed, 'llama-3.3-70b-versatile');
  assert.equal(result.fallbackTrail.length, 2);
  assert.equal(result.fallbackTrail[0].status, 503);
  assert.equal(result.fallbackTrail[1].status, 429);

  const note = summarizeFallbackTrail(
    result.fallbackTrail,
    result.providerLabel,
    result.modelUsed,
  );
  assert.match(note ?? '', /gemini-helium.*503.*Groq/i);
});

test('formatUpstreamError returns friendly Indonesian message for 503 high demand', () => {
  const formatted = formatUpstreamError(
    'gemini',
    503,
    '503 gemini-helium is currently experiencing high demand, spikes in demand are usually temporary.',
  );
  assert.equal(formatted.status, 503);
  assert.match(formatted.message, /padat\/sibuk/i);
  assert.match(formatted.message, /503/);
});

test('computeMiddleShotFrames computes exact middle frame index for each shot', () => {
  const frames = computeMiddleShotFrames(VALID_STORY);
  // Shot 0: 0..2s -> mid 1.0s * 24fps = frame 24
  // Shot 1: 2..6s -> mid 4.0s * 24fps = frame 96
  assert.deepEqual(frames, [24, 96]);
});

test('parseReviewResponse parses valid fix, no-fix, and rejects invalid JSON', () => {
  const fixedStory: Story = {
    ...VALID_STORY,
    shots: [
      {
        ...VALID_STORY.shots[0],
        angle: 'drone',
      },
      VALID_STORY.shots[1],
    ],
  };

  const fixRes = parseReviewResponse(
    JSON.stringify({
      perlu_perbaikan: true,
      ringkasan: 'Kamera shot 1 dimundurkan agar kepala tidak terpotong.',
      perubahan: [
        {
          shot: 1,
          masalah: 'tokoh terpotong',
          tindakan: 'Ubah angle dari sejajar ke drone.',
        },
      ],
      story: fixedStory,
    }),
  );
  assert.equal(fixRes.ok, true);
  if (fixRes.ok) {
    assert.equal(fixRes.needsFix, true);
    assert.equal(fixRes.changes.length, 1);
    assert.equal(fixRes.story.shots[0].angle, 'drone');
  }

  const okRes = parseReviewResponse(
    JSON.stringify({
      perlu_perbaikan: false,
      ringkasan: 'Semua shot aman.',
      perubahan: [],
      story: VALID_STORY,
    }),
  );
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.needsFix, false);
    assert.equal(okRes.changes.length, 0);
  }

  const badRes = parseReviewResponse('bukan json');
  assert.equal(badRes.ok, false);
});

test('runFullStoryPipeline executes plan -> generate -> repair -> capture -> review (2 rounds) with undo snapshot', async () => {
  const endpointsCalled: string[] = [];
  const phasesSeen: string[] = [];
  let genCount = 0;
  let reviewCount = 0;
  let captureCount = 0;

  const fixedOnce: Story = {
    ...VALID_STORY,
    shots: [
      { ...VALID_STORY.shots[0], angle: 'drone' },
      VALID_STORY.shots[1],
    ],
  };

  const result = await runFullStoryPipeline({
    script: 'Malam hari di dalam dapur rumah. Sari kaget mendengar ketukan.',
    provider: 'gemini',
    model: 'gemini-helium',
    onProgress: (p) => phasesSeen.push(p.phase),
    captureFrames: async (story) => {
      captureCount++;
      return story.shots.map((_, i) => ({
        shotIndex: i,
        frameIndex: i * 24 + 12,
        mimeType: 'image/jpeg' as const,
        data: 'ZmFrZS1qcGVn',
      }));
    },
    fetchImpl: async (url) => {
      const u = String(url);
      endpointsCalled.push(u);

      if (u === AI_PLAN_ENDPOINT) {
        return makeMockResponse({
          text: JSON.stringify({
            ringkasan: 'Ketukan di dapur',
            latar_utama: 'dapur',
            adegan: [],
          }),
          providerUsed: 'gemini',
          providerLabel: 'Gemini',
          modelUsed: 'gemini-3.5-flash-lite',
          fallbackTrail: [
            {
              provider: 'gemini',
              model: 'gemini-helium',
              status: 503,
              reason: 'Gemini sedang padat/sibuk sementara (503).',
            },
          ],
        });
      }

      if (u === AI_GENERATE_ENDPOINT) {
        genCount++;
        if (genCount === 1) {
          // Force validator repair
          return makeMockResponse({
            text: JSON.stringify({ fps: 24, shots: [{ angle: 'ngawur', durasi: 2 }] }),
          });
        }
        return makeMockResponse({
          text: JSON.stringify(VALID_STORY),
        });
      }

      if (u === AI_REVIEW_ENDPOINT) {
        reviewCount++;
        if (reviewCount === 1) {
          return makeMockResponse({
            text: JSON.stringify({
              perlu_perbaikan: true,
              ringkasan: 'Shot 1 terlalu dekat.',
              perubahan: [
                {
                  shot: 1,
                  masalah: 'tokoh terpotong',
                  tindakan: 'Ganti angle shot 1 ke drone.',
                },
              ],
              story: fixedOnce,
            }),
          });
        }
        return makeMockResponse({
          text: JSON.stringify({
            perlu_perbaikan: false,
            ringkasan: 'Semua shot sudah jelas setelah perbaikan.',
            perubahan: [],
            story: fixedOnce,
          }),
        });
      }

      throw new Error(`Unexpected URL: ${u}`);
    },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(endpointsCalled, [
    AI_PLAN_ENDPOINT,
    AI_GENERATE_ENDPOINT,
    AI_GENERATE_ENDPOINT,
    AI_REVIEW_ENDPOINT,
    AI_REVIEW_ENDPOINT,
  ]);
  assert.equal(captureCount, 2);
  assert.deepEqual(phasesSeen, [
    'planning',
    'generating',
    'repairing',
    'capturing',
    'reviewing',
    'capturing',
    'reviewing',
  ]);

  if (result.ok) {
    assert.equal(result.repairCount, 1);
    assert.equal(result.visualReviewRounds, 2);
    assert.equal(result.visualReviewChanges?.length, 1);
    assert.equal(result.story.shots[0].angle, 'drone');
    assert.ok(result.preVisualReviewJson);
    const reverted = JSON.parse(result.preVisualReviewJson!) as Story;
    assert.equal(reverted.shots[0].angle, 'sejajar');
    assert.match(result.fallbackNote ?? '', /gemini-helium.*503.*gemini-3\.5-flash-lite/i);
  }
});
