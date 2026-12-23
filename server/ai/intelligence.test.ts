import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHumanUnderstandingPrompt,
  classifyTaskIntent,
  compactConversationHistory,
  retrieveRelevantMemories,
} from './intelligence.ts';
import { AIGateway } from './gateway.ts';

test('classifyTaskIntent detects vision, document, coding, reasoning, creative, and chat', () => {
  assert.equal(
    classifyTaskIntent('What is this?', [
      { name: 'shot.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,abc' },
    ]),
    'vision',
  );
  assert.equal(
    classifyTaskIntent('Summarize this file', [
      { name: 'notes.md', mimeType: 'text/markdown', textExcerpt: 'hello world' },
    ]),
    'document',
  );
  assert.equal(classifyTaskIntent('Help me debug this TypeScript React bug'), 'coding');
  assert.equal(classifyTaskIntent('Compare the architecture trade-offs of SQL vs Firestore'), 'reasoning');
  assert.equal(classifyTaskIntent('Brainstorm a tagline and brand name for my studio'), 'creative');
  assert.equal(classifyTaskIntent('hey good morning how are you'), 'chat');
});

test('retrieveRelevantMemories prioritizes matching scope/content and skips disabled items', () => {
  const memories = [
    { category: 'fact', scope: 'travel', content: 'Lives near Tokyo', enabled: true },
    { category: 'project', scope: 'arkvoid', content: 'Building ARK.VOID with React and Three.js', enabled: true },
    { category: 'instruction', scope: 'style', content: 'Always answer concisely with concrete steps', enabled: true },
    { category: 'fact', scope: 'secret', content: 'Disabled secret memory about React', enabled: false },
  ];

  const results = retrieveRelevantMemories(memories, 'Can you help with my React project?', 2);
  assert.equal(results.length, 2);
  assert.ok(results.some((m) => m.scope === 'arkvoid'));
  assert.ok(!results.some((m) => m.scope === 'secret'));
});

test('compactConversationHistory summarizes older user goals while keeping recent turns intact', () => {
  const longHistory = Array.from({ length: 20 }, (_, i) => ({
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    content: i % 2 === 0 ? `User question number ${i}` : `Assistant answer ${i}`,
  }));

  const shortRes = compactConversationHistory(longHistory.slice(0, 6), 14);
  assert.equal(shortRes.earlierSummary, null);
  assert.equal(shortRes.recentMessages.length, 6);

  const res = compactConversationHistory(longHistory, 10);
  assert.equal(res.recentMessages.length, 10);
  assert.ok(res.earlierSummary?.includes('10 messages compacted'));
  assert.ok(res.earlierSummary?.includes('User question number 0'));
});

test('buildHumanUnderstandingPrompt embeds core philosophy, intent, summary, and context', () => {
  const prompt = buildHumanUnderstandingPrompt({
    persona: 'architect',
    toolsEnabled: true,
    intent: 'coding',
    earlierSummary: 'Earlier user asked about API routing.',
    systemContext: 'User prefers TypeScript strict mode.',
  });
  assert.ok(prompt.includes('Understand the human, not just the sentence.'));
  assert.ok(prompt.includes('principal systems architect'));
  assert.ok(prompt.includes('Detected request focus: coding.'));
  assert.ok(prompt.includes('Earlier user asked about API routing.'));
  assert.ok(prompt.includes('TypeScript strict mode'));
});

test('AIGateway exposes all expected providers and honors explicit locked model without silent swapping', () => {
  const gateway = new AIGateway({});
  const providers = gateway.getProviderSummaries().map((p) => p.id);
  for (const id of ['gemini', 'openai', 'anthropic', 'deepseek', 'ark-native', 'custom-http'] as const) {
    assert.ok(providers.includes(id), `Expected provider ${id}`);
  }

  // Locked model must NOT be auto-routed
  const locked = gateway.resolveModelRoute('ark-native-v1', {
    autoRoute: false,
    latestUserText: 'debug my react typescript api code',
  });
  assert.equal(locked.autoRouted, false);
  assert.equal(locked.modelId, 'ark-native-v1');
  assert.equal(locked.adapter.id, 'ark-native');

  // Auto-route selects a ready provider and sets autoRouted=true with reason
  const auto = gateway.resolveModelRoute('auto', {
    autoRoute: true,
    latestUserText: 'debug my react typescript api code',
  });
  assert.equal(auto.autoRouted, true);
  assert.ok(Boolean(auto.routingReason));
  assert.ok(auto.modelId.length > 0);
});
