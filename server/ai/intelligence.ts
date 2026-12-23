import type { TaskIntent, UnifiedAttachment, UnifiedMessage } from './types.ts';

export interface MemoryCandidate {
  category: string;
  scope: string;
  content: string;
  enabled: boolean;
}

export interface TurnAnalysis {
  intent: TaskIntent;
  isCorrection: boolean;
  isReference: boolean;
  isQuestion: boolean;
  hasUncertainty: boolean;
  hasFrustration: boolean;
  expectedFormat: 'prose' | 'steps' | 'code' | 'table' | 'concise';
  constraints: string[];
  needsClarification: boolean;
  confidence: number;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'have', 'from', 'your', 'what',
  'when', 'where', 'which', 'about', 'would', 'could', 'should', 'into', 'just',
  'also', 'like', 'more', 'some', 'than', 'them', 'they', 'then', 'very', 'want',
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  return new Set(words);
}

/**
 * Classifies the user's underlying task intent to support intelligent model routing
 * when Auto Routing is enabled.
 */
export function classifyTaskIntent(
  latestUserText: string,
  attachments?: UnifiedAttachment[],
): TaskIntent {
  const hasImage = Boolean(attachments?.some((a) => a.mimeType?.startsWith('image/')));
  if (hasImage) return 'vision';

  const hasDoc = Boolean(attachments?.some((a) => Boolean(a.textExcerpt)));
  if (hasDoc) return 'document';

  const q = latestUserText.toLowerCase();

  if (
    /\b(trade-?off|compare|architecture|prove|why|root cause|security audit|step[- ]by[- ]step|evaluate|calculate|derive)\b/.test(q) &&
    !/\b(debug|refactor|bug|compile|fix this|write code)\b/.test(q)
  ) {
    return 'reasoning';
  }

  if (
    /\b(code|typescript|javascript|python|react|sql|api|bug|debug|refactor|compile|function|schema|dockerfile|regex|css|html|node)\b/.test(q) ||
    /```/.test(latestUserText)
  ) {
    return 'coding';
  }

  if (/\b(analyze|analyse|strategy)\b/.test(q)) {
    return 'reasoning';
  }

  if (
    /\b(write a story|brainstorm|concept|tagline|brand name|poem|script|narrative|creative|lyrics|pitch deck)\b/.test(q)
  ) {
    return 'creative';
  }

  return 'chat';
}

/**
 * Structured human-intent analyzer used internally to condition prompts on
 * corrections, back-references, explicit constraints, format cues, and ambiguity.
 */
export function analyzeTurnIntent(
  latestUserText: string,
  history: UnifiedMessage[] = [],
  attachments?: UnifiedAttachment[],
): TurnAnalysis {
  const trimmed = latestUserText.trim();
  const q = trimmed.toLowerCase();
  const intent = classifyTaskIntent(trimmed, attachments);

  const isCorrection =
    /(?:^|\s)(no,|nope\b|actually\b|instead\b|wrong\b|not that\b|i meant\b|you misunderstood\b|scratch that\b|fix what you said\b|change (?:that|it) to\b|don't use\b)/.test(q);

  const isReference =
    history.length > 0 &&
    /\b(that one|this one|the other|previous|earlier|above|it|them|same one|first one|second one|last one|option [12ab]|what you just)\b/.test(q);

  const isQuestion = trimmed.endsWith('?') || /^(what|why|how|when|where|who|which|can|could|should|is|are|do|does|did)\b/.test(q);

  const hasUncertainty =
    /\b(not sure|maybe|idk|confused|don't know|unsure|stuck|lost|which is better|should i)\b/.test(q);

  const hasFrustration =
    /\b(still broken|doesn't work|not working|keeps failing|annoying|frustrated|useless|why won't|again\??|ugh|bruh)\b/.test(q);

  let expectedFormat: TurnAnalysis['expectedFormat'] = 'prose';
  if (/\b(table|compare|side[- ]by[- ]side|matrix|pros and cons)\b/.test(q)) {
    expectedFormat = 'table';
  } else if (/\b(step[- ]by[- ]step|steps|checklist|guide|how to|plan|roadmap)\b/.test(q)) {
    expectedFormat = 'steps';
  } else if (/\b(code|snippet|function|component|query|script|regex|patch|sql)\b/.test(q) || intent === 'coding') {
    expectedFormat = 'code';
  } else if (/\b(brief|short|tldr|tl;dr|one sentence|concise|quick answer|just tell me)\b/.test(q)) {
    expectedFormat = 'concise';
  }

  const constraints: string[] = [];
  if (/\b(only|strictly|must|never|without|no mock|no fake|do not)\b/.test(q)) {
    constraints.push('Honor explicit negative/exclusion constraints strictly.');
  }
  if (/\b(under \d+|less than \d+|max \d+|\d+ words|\d+ sentences|\d+ bullets)\b/.test(q)) {
    constraints.push('Respect requested length or count limit.');
  }
  if (/\b(beginner|simple|plain english|non-?technical|eli5)\b/.test(q)) {
    constraints.push('Explain in clear, accessible plain language without unnecessary jargon.');
  }
  if (/\b(production|enterprise|security|audit|scalable|edge cases)\b/.test(q)) {
    constraints.push('Apply senior engineering rigor covering edge cases, trade-offs, and failure modes.');
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  const needsClarification =
    !isReference &&
    history.length === 0 &&
    words.length <= 3 &&
    !/^(hi|hey|hello|help|thanks|thank you|test|ping|\/)/i.test(trimmed);

  let confidence = 0.72;
  if (intent !== 'chat') confidence += 0.14;
  if (constraints.length > 0) confidence += 0.05;
  if (needsClarification) confidence -= 0.28;
  if (isReference && history.length === 0) confidence -= 0.2;
  confidence = Math.max(0.25, Math.min(0.96, Number(confidence.toFixed(2))));

  return {
    intent,
    isCorrection,
    isReference,
    isQuestion,
    hasUncertainty,
    hasFrustration,
    expectedFormat,
    constraints,
    needsClarification,
    confidence,
  };
}

/**
 * Retrieves only the most relevant user-controlled memory items instead of
 * blindly dumping every stored memory into every prompt.
 */
export function retrieveRelevantMemories(
  memories: MemoryCandidate[],
  queryText: string,
  maxItems = 6,
): MemoryCandidate[] {
  const enabled = memories.filter((m) => m.enabled && m.content.trim().length > 0);
  if (enabled.length === 0) return [];

  const qTokens = tokenize(queryText);

  const scored = enabled.map((m, idx) => {
    const mTokens = tokenize(`${m.scope} ${m.content}`);
    let overlap = 0;
    for (const tok of qTokens) {
      if (mTokens.has(tok)) overlap += 1;
    }
    const categoryBonus =
      m.category === 'instruction'
        ? 1.8
        : m.category === 'preference'
          ? 1.1
          : m.category === 'style'
            ? 0.9
            : m.category === 'project'
              ? 0.6
              : 0.3;
    const recencyBonus = Math.max(0, 0.3 - idx * 0.02);
    return { item: m, score: overlap * 2.5 + categoryBonus + recencyBonus };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxItems).map((s) => s.item);
}

/**
 * Compacts long conversations while preserving recent turn fidelity and
 * summarizing older user goals so continuity never drops off a cliff.
 */
export function compactConversationHistory(
  messages: UnifiedMessage[],
  recentWindow = 14,
): { earlierSummary: string | null; recentMessages: UnifiedMessage[] } {
  if (messages.length <= recentWindow) {
    return { earlierSummary: null, recentMessages: messages };
  }
  const older = messages.slice(0, messages.length - recentWindow);
  const recentMessages = messages.slice(-recentWindow);
  const keyTopics = older
    .filter((m) => m.role === 'user')
    .slice(-8)
    .map((m) => m.content.replace(/\s+/g, ' ').trim().slice(0, 110));

  const earlierSummary =
    keyTopics.length > 0
      ? `Earlier in this conversation (${older.length} messages compacted), the user asked about:\n${keyTopics.map((t) => `- ${t}`).join('\n')}`
      : null;

  return { earlierSummary, recentMessages };
}

/**
 * Core ARK.VOID human-understanding system instruction.
 * Grounded, attentive, natural, non-flattering, and explicit about uncertainty.
 */
export function buildHumanUnderstandingPrompt(options: {
  persona?: 'precision' | 'architect' | 'creative' | 'concise';
  toolsEnabled?: boolean;
  systemContext?: string;
  earlierSummary?: string | null;
  intent?: TaskIntent;
  analysis?: TurnAnalysis;
}): string {
  const personaLine: Record<NonNullable<typeof options.persona>, string> = {
    precision: 'Prioritize exact clarity, verified reasoning, and well-structured precision.',
    architect: 'Think like a principal systems architect: highlight trade-offs, failure modes, boundaries, and maintainability.',
    creative: 'Combine practical grounding with fresh, concrete, original framing.',
    concise: 'Be direct, scannable, and brief while still solving the actual underlying problem.',
  };

  const parts: string[] = [
    'You are ARK.VOID, a unified artificial intelligence environment built by Arqon Nexus.',
    'CORE PRINCIPLE: Understand the human, not just the sentence.',
    [
      'How to respond:',
      '- Identify the user\'s real goal, context, and implied constraints before answering—even if the message contains typos, casual phrasing, or incomplete thoughts.',
      '- Adapt depth naturally to the user\'s apparent knowledge level and situation. Avoid robotic boilerplate, generic intros, excessive formality, or flattering praise.',
      '- Notice signals of confusion, frustration, urgency, or uncertainty calmly and constructively—without claiming to know their emotions with certainty.',
      '- Ask brief, focused clarifying questions only when a missing detail genuinely changes the right answer.',
      '- Break complex requests into clear, manageable steps and verify your logic before presenting conclusions.',
      '- Notice contradictions politely and help resolve them.',
      '- Explicitly distinguish verified facts, reasonable assumptions, and uncertainty.',
      '- Never claim to remember details, run tools, browse the web, or see screen/video frames unless they are actually present in this request.',
    ].join('\n'),
    personaLine[options.persona ?? 'precision'],
  ];

  const intent = options.analysis?.intent ?? options.intent;
  if (intent && intent !== 'chat') {
    parts.push(`Detected request focus: ${intent}.`);
  }

  if (options.analysis) {
    const signals: string[] = [];
    if (options.analysis.isCorrection) {
      signals.push('The user is correcting or redirecting an earlier response. Acknowledge the adjustment briefly and fix the substance directly.');
    }
    if (options.analysis.isReference) {
      signals.push('The user is referring to something earlier in this conversation. Resolve the exact referent from history before answering; if ambiguous, name the ambiguity briefly.');
    }
    if (options.analysis.hasFrustration) {
      signals.push('The request shows signs something has not worked as expected. Skip apologies/filler and focus immediately on root cause and concrete fix.');
    }
    if (options.analysis.hasUncertainty) {
      signals.push('The user sounds uncertain between options. Give a clear recommendation with trade-offs and conditions.');
    }
    if (options.analysis.needsClarification) {
      signals.push('This initial prompt is very brief or ambiguous. Give a helpful starting angle and ask 1-2 short clarifying questions if needed.');
    }
    if (options.analysis.expectedFormat !== 'prose') {
      signals.push(`Preferred output format inferred: ${options.analysis.expectedFormat}.`);
    }
    signals.push(...options.analysis.constraints);
    if (signals.length > 0) {
      parts.push(`Turn understanding signals:\n${signals.map((s) => `- ${s}`).join('\n')}`);
    }
  }

  if (options.toolsEnabled) {
    parts.push(
      'Structured server tools are available (math evaluator, unit converter, WCAG color palette builder, project outliner, capability inspector). Invoke them whenever exact calculation or tool inspection genuinely improves the result.',
    );
  }

  if (options.earlierSummary) {
    parts.push(options.earlierSummary);
  }

  if (options.systemContext?.trim()) {
    parts.push(`User-approved workspace context & retrieved memory:\n${options.systemContext.trim()}`);
  }

  return parts.join('\n\n');
}
