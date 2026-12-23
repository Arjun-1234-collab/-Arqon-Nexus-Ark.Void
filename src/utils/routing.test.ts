import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConversationMarkdown,
  clampVideoTargetMinutes,
  formatDuration,
  routePromptToCapability,
  safeExternalUrl,
  sumSceneDurations,
  truncateTitle,
  validateEmail,
} from './routing';
import { buildThemeVariables, contrastInkForHex, isValidHexColor } from './themeEngine';
import { DEFAULT_PREFERENCES } from '../data/catalog';

test('prompt router directs requests accurately across capabilities', () => {
  assert.equal(routePromptToCapability('Create a video about space exploration').screen, 'video');
  assert.equal(routePromptToCapability('Generate an original music concept').screen, 'audio');
  assert.equal(routePromptToCapability('Build a personal finance dashboard').screen, 'dev');
  assert.equal(routePromptToCapability('Research solid-state batteries 2026').screen, 'research');
  assert.equal(routePromptToCapability('Plan a multi-step launch workflow agent').screen, 'agents');
  assert.equal(routePromptToCapability('Generate image of brutalist quartz tower').screen, 'creative');
  assert.equal(routePromptToCapability('Explain quantum computing clearly').screen, 'chat');
});

test('video timeline math clamps targets and formats durations', () => {
  assert.equal(clampVideoTargetMinutes(25), 10);
  assert.equal(clampVideoTargetMinutes(0), 1);
  assert.equal(clampVideoTargetMinutes(7.4), 7);
  assert.equal(sumSceneDurations([{ durationSec: 90 }, { durationSec: 120 }]), 210);
  assert.equal(formatDuration(210), '3:30');
  assert.equal(formatDuration(65), '1:05');
});

test('security and validation helpers enforce safe inputs', () => {
  assert.equal(validateEmail('founder@arqon.nexus'), true);
  assert.equal(validateEmail('invalid-email'), false);
  assert.equal(safeExternalUrl('https://example.com/docs'), 'https://example.com/docs');
  assert.equal(safeExternalUrl('javascript:alert(1)'), null);
  assert.equal(safeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
});

test('markdown export and title truncation format cleanly', () => {
  assert.equal(truncateTitle('Short title', 40), 'Short title');
  assert.ok(truncateTitle('A very long conversation title that exceeds maximum allowed length', 24).endsWith('…'));
  const md = buildConversationMarkdown('Test Thread', [
    { role: 'user', content: 'Hello', createdAt: '2026-12-21T00:00:00Z' },
    { role: 'assistant', content: 'Hi there', createdAt: '2026-12-21T00:00:01Z' },
  ]);
  assert.ok(md.includes('# Test Thread'));
  assert.ok(md.includes('## ARK.VOID'));
});

test('theme engine generates valid dark/light CSS tokens and contrast inks', () => {
  assert.equal(isValidHexColor('#10b981'), true);
  assert.equal(isValidHexColor('not-a-color'), false);
  assert.equal(contrastInkForHex('#ffffff'), '#070809');
  assert.equal(contrastInkForHex('#050506'), '#f8fafc');

  const dark = buildThemeVariables(DEFAULT_PREFERENCES, true);
  assert.equal(dark.mode, 'dark');
  assert.equal(dark.variables['--ark-accent'], '#10b981');

  const light = buildThemeVariables({ ...DEFAULT_PREFERENCES, themeMode: 'light' }, true);
  assert.equal(light.mode, 'light');
  assert.equal(light.variables['--ark-text'], '#090d11');

  const custom = buildThemeVariables(
    { ...DEFAULT_PREFERENCES, colorSystem: 'custom', customAccent: '#38bdf8' },
    true,
  );
  assert.equal(custom.variables['--ark-accent'], '#38bdf8');
});
