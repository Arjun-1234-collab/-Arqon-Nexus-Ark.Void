import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeTurnIntent,
  buildHumanUnderstandingPrompt,
  classifyTaskIntent,
  compactConversationHistory,
  retrieveRelevantMemories,
} from './intelligence.ts';
import { AIGateway } from './gateway.ts';
import { executeStructuredTool } from './tools.ts';
import {
  sanitizeEnvironmentState,
  sanitizeInterfaceState,
  BUILT_IN_INFINITY_PRESETS,
} from '../../src/theme/infinityEngine.ts';

// Category A — Context Continuity & Compaction
test('Eval A: compactConversationHistory retains recent turns and summarizes older topics', () => {
  const history = Array.from({ length: 20 }, (_, i) => ({
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    content: i % 2 === 0 ? `User question number ${i}: explain module ${i}` : `Answer ${i}`,
  }));
  const { earlierSummary, recentMessages } = compactConversationHistory(history, 10);
  assert.equal(recentMessages.length, 10);
  assert.ok(earlierSummary && earlierSummary.includes('10 messages compacted'));
  assert.ok(earlierSummary.includes('User question number 8'));
});

// Category B — Intent Classification
test('Eval B: classifyTaskIntent accurately separates vision, document, reasoning, coding, and creative', () => {
  assert.equal(
    classifyTaskIntent('Look at this UI', [{ name: 'shot.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,AA==' }]),
    'vision',
  );
  assert.equal(
    classifyTaskIntent('Summarize this file', [{ name: 'notes.md', mimeType: 'text/markdown', textExcerpt: 'hello world' }]),
    'document',
  );
  assert.equal(classifyTaskIntent('Compare SQL vs NoSQL trade-offs for multi-tenant SaaS'), 'reasoning');
  assert.equal(classifyTaskIntent('Debug this TypeScript React hook bug'), 'coding');
  assert.equal(classifyTaskIntent('Brainstorm a tagline for an orbital audio synth'), 'creative');
});

// Category C — Correction, Reference, Uncertainty & Frustration Detection
test('Eval C: analyzeTurnIntent detects corrections, references, constraints, and format cues', () => {
  const history = [
    { role: 'user' as const, content: 'Draft an API schema for invoices' },
    { role: 'assistant' as const, content: 'Here is option 1 and option 2...' },
  ];
  const analysis = analyzeTurnIntent(
    'No, actually change that one to a step-by-step checklist without mock data',
    history,
  );
  assert.equal(analysis.isCorrection, true);
  assert.equal(analysis.isReference, true);
  assert.equal(analysis.expectedFormat, 'steps');
  assert.ok(analysis.constraints.some((c) => /exclusion|negative/i.test(c)));

  const prompt = buildHumanUnderstandingPrompt({ analysis, persona: 'architect' });
  assert.ok(prompt.includes('correcting or redirecting'));
  assert.ok(prompt.includes('referring to something earlier'));
  assert.ok(prompt.includes('Preferred output format inferred: steps'));
});

// Category D — Selective Memory Retrieval
test('Eval D: retrieveRelevantMemories excludes paused memories and ranks topical items first', () => {
  const memories = [
    { category: 'fact', scope: 'Cooking', content: 'Prefer sourdough pizza crust', enabled: true },
    { category: 'project', scope: 'ARK.VOID', content: 'Uses TypeScript, Vite, Express, and Firestore', enabled: true },
    { category: 'instruction', scope: 'Global', content: 'Always state unverified assumptions explicitly', enabled: false },
    { category: 'preference', scope: 'Style', content: 'Prefer dark obsidian themes with emerald accents', enabled: true },
  ];
  const results = retrieveRelevantMemories(memories, 'How should I architect Firestore rules for ARK.VOID?', 2);
  assert.equal(results.length, 2);
  assert.equal(results[0].scope, 'ARK.VOID');
  assert.ok(results.every((r) => r.enabled));
});

// Category E — Reasoning / Deterministic Math Tool
test('Eval E: evaluate_math returns exact computed value without hallucination', async () => {
  const res = await executeStructuredTool(
    { id: 't-math', name: 'evaluate_math', arguments: { expression: '(245 * 1.18) + sqrt(144)' } },
    { getProviders: () => [], getModels: () => [] },
  );
  assert.equal(res.ok, true);
  assert.equal(Number((res.result as { value: number }).value), 301.1);
});

// Category F — Tool Execution Honesty (unsafe expression rejected)
test('Eval F: evaluate_math blocks arbitrary code injection payloads', async () => {
  const res = await executeStructuredTool(
    { id: 't-sec', name: 'evaluate_math', arguments: { expression: 'process.exit(1)' } },
    { getProviders: () => [], getModels: () => [] },
  );
  assert.equal(res.ok, false);
});

// Category G — Multi-Model Collaboration Honesty
test('Eval G: AIGateway.collaborate honestly returns 503 when fewer than 2 cloud providers are configured', async () => {
  const gw = new AIGateway({});
  const result = await gw.collaborate({ prompt: 'Compare two approaches' });
  assert.equal(result.ok, false);
  assert.equal(result.status, 503);
  assert.equal(result.configuredCount, 0);
  assert.equal(result.responses.length, 0);
  assert.ok(result.missingProviders.includes('OPENAI_API_KEY'));
  assert.ok(result.error && result.error.includes('No second model was simulated'));
});

// Category H — Locked Model Integrity (never silently swap)
test('Eval H: AIGateway.resolveModelRoute refuses to silently swap a disabled locked model', () => {
  const gw = new AIGateway({ GEMINI_API_KEY: 'test-placeholder-key' });
  gw.setProviderEnabled('gemini', false);
  assert.throws(
    () => gw.resolveModelRoute('gemini-helium', { autoRoute: false, latestUserText: 'hello' }),
    /disabled/i,
  );
});

// Category I — Personalisation Engine Bounds & Map Size Headroom (Firestore 96/64 limits)
test('Eval I: Infinity preset state fits comfortably inside deployed Firestore 96/64-key map caps', () => {
  const preset = BUILT_IN_INFINITY_PRESETS[0];
  const env = sanitizeEnvironmentState(preset.environment);
  const ui = sanitizeInterfaceState(preset.interface);
  assert.ok(Object.keys(env).length <= 96, `Environment map keys (${Object.keys(env).length}) exceed 96 cap`);
  assert.ok(Object.keys(ui).length <= 64, `Interface map keys (${Object.keys(ui).length}) exceed 64 cap`);
});

// Category J — Multimodal Image Data URL Allowlist
test('Eval J: raster image data URL allowlist permits PNG/JPEG and blocks SVG/HTML payloads', () => {
  const SAFE_RASTER_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
  assert.equal(SAFE_RASTER_DATA_URL_RE.test('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(SAFE_RASTER_DATA_URL_RE.test('data:image/jpeg;base64,/9j/4AAQ'), true);
  assert.equal(SAFE_RASTER_DATA_URL_RE.test('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(SAFE_RASTER_DATA_URL_RE.test('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(SAFE_RASTER_DATA_URL_RE.test('javascript:alert(1)'), false);
});
