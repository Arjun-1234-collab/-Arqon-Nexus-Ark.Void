import type {
  AIProviderAdapter,
  NormalizedModelSpec,
  StreamChatRequest,
  UnifiedStreamEvent,
  UnifiedToolCall,
  UnifiedToolDescriptor,
  UnifiedToolResult,
} from '../types.ts';

interface KnowledgeDoc {
  id: string;
  title: string;
  keywords: string[];
  body: string;
}

const ARK_KNOWLEDGE_BASE: KnowledgeDoc[] = [
  {
    id: 'kb-overview',
    title: 'ARK.VOID Architecture',
    keywords: ['ark', 'ark.void', 'arqon', 'nexus', 'platform', 'architecture', 'overview', 'unified'],
    body: 'ARK.VOID is a unified AI platform built by Arqon Nexus with one account, one modular theme engine, and a provider-independent backend AI gateway that supports streaming responses, structured tool calling, and zero client-side key exposure.',
  },
  {
    id: 'kb-themes',
    title: 'Modular Theme Engine',
    keywords: ['theme', 'morphism', 'glassmorphism', 'aurora', 'minimal', 'flat', 'obsidian', 'emerald', 'accent', 'dark', 'light', 'color', 'colour'],
    body: 'The ARK.VOID theme engine uses typed TypeScript color tokens and Tailwind CSS variables supporting Light, Dark, and Auto modes, 15 surface morphisms (including Glassmorphism, Aurora Gradients, and Minimal Flat), and dynamic custom accents like Obsidian Black and Emerald Green with live WCAG contrast calculation.',
  },
  {
    id: 'kb-native-bot',
    title: 'ARK.VOID Native Chatbot Engine',
    keywords: ['chatbot', 'native', 'scratch', 'custom', 'engine', 'bot', 'local', 'company', 'provider', 'independent'],
    body: 'ARK.VOID Native v1 is built from scratch inside ARK.VOID with zero third-party company chatbot dependency. It combines a custom intent router, workspace knowledge/memory retriever, safe math parser, unit converter, WCAG palette token builder, and project outliner with token-by-token SSE streaming.',
  },
  {
    id: 'kb-security',
    title: 'Security & Sandboxing',
    keywords: ['security', 'key', 'api', 'sandbox', 'secret', 'firestore', 'approval', 'safe', 'privacy'],
    body: 'All AI keys stay strictly on the backend server inside environment variables and never reach the browser. Generated code runs only inside a sandboxed iframe after explicit user approval, and cloud data is isolated per user through owner-only Firestore security rules.',
  },
  {
    id: 'kb-video-audio',
    title: 'Video & Audio Studios',
    keywords: ['video', 'audio', 'music', 'scene', 'storyboard', '10-minute', 'timeline', 'creative'],
    body: 'Video Production plans multi-scene timelines targeting up to 10 minutes with transitions, voiceover cues, and scene prompts. Music & Audio crafts structured BPM, key signature, and section arrangements ready for synthesis models once billing-enabled keys are attached.',
  },
  {
    id: 'kb-agents',
    title: 'Autonomous Agents',
    keywords: ['agent', 'workflow', 'approval', 'checkpoint', 'automation', 'steps'],
    body: 'The Agents workspace breaks high-level objectives into auditable multi-step workflows and enforces explicit human-approval checkpoints before any consequential action such as sending messages, publishing, purchasing, or modifying important files.',
  },
];

function retrieveRelevantDocs(query: string): KnowledgeDoc[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9.#\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  return ARK_KNOWLEDGE_BASE.map((doc) => {
    let score = 0;
    for (const tok of tokens) {
      if (doc.keywords.some((k) => k === tok)) score += 3;
      else if (doc.keywords.some((k) => k.includes(tok) || tok.includes(k))) score += 1.5;
      else if (doc.body.toLowerCase().includes(tok)) score += 0.5;
    }
    return { doc, score };
  })
    .filter((entry) => entry.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((entry) => entry.doc);
}

function extractMatchingMemoryLines(query: string, systemContext?: string): string[] {
  if (!systemContext) return [];
  const lines = systemContext
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- ['));
  if (lines.length === 0) return [];
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);
  if (tokens.length === 0) return lines.slice(0, 2);
  const scored = lines
    .map((line) => ({
      line,
      hits: tokens.filter((tok) => line.toLowerCase().includes(tok)).length,
    }))
    .sort((a, b) => b.hits - a.hits);
  return scored.filter((s) => s.hits > 0).slice(0, 2).map((s) => s.line);
}

function detectToolIntent(text: string): UnifiedToolCall | null {
  const trimmed = text.trim();

  // Slash commands
  if (/^\/math\s+(.+)/i.test(trimmed)) {
    const expr = trimmed.replace(/^\/math\s+/i, '').trim();
    return { id: `ark-call-${Date.now()}`, name: 'evaluate_math', arguments: { expression: expr } };
  }
  if (/^\/color\s+(#[0-9a-fA-F]{6})/i.test(trimmed)) {
    const m = trimmed.match(/#[0-9a-fA-F]{6}/);
    if (m) return { id: `ark-call-${Date.now()}`, name: 'build_color_palette', arguments: { hex: m[0] } };
  }
  if (/^\/units\s+([0-9.-]+)\s*([a-zA-Z°]+)\s+(?:to|in|->)\s*([a-zA-Z°]+)/i.test(trimmed)) {
    const m = trimmed.match(/^\/units\s+([0-9.-]+)\s*([a-zA-Z°]+)\s+(?:to|in|->)\s*([a-zA-Z°]+)/i);
    if (m) {
      return {
        id: `ark-call-${Date.now()}`,
        name: 'convert_units',
        arguments: { value: Number(m[1]), fromUnit: m[2], toUnit: m[3] },
      };
    }
  }
  if (/^\/outline\s+(.+)/i.test(trimmed)) {
    const goal = trimmed.replace(/^\/outline\s+/i, '').trim();
    return { id: `ark-call-${Date.now()}`, name: 'create_structured_outline', arguments: { goal, phases: 4 } };
  }
  if (/^\/tools\b/i.test(trimmed) || /\b(what tools|list tools|configured providers|model status|capabilities)\b/i.test(trimmed)) {
    return { id: `ark-call-${Date.now()}`, name: 'inspect_ark_capabilities', arguments: {} };
  }

  // Natural language color palette builder
  const hexMatch = trimmed.match(/#[0-9a-fA-F]{6}/);
  if (hexMatch && /\b(color|colour|palette|contrast|accent|wcag|theme|swatch)\b/i.test(trimmed)) {
    return { id: `ark-call-${Date.now()}`, name: 'build_color_palette', arguments: { hex: hexMatch[0] } };
  }

  // Natural language unit conversion
  const unitMatch = trimmed.match(
    /(?:convert\s+)?(-?[0-9]+(?:\.[0-9]+)?)\s*(mm|cm|m|km|in|ft|yd|mi|mg|g|kg|oz|lbs?|°?c|°?f|celsius|fahrenheit|kelvin|b|kb|mb|gb|tb|ms|s|sec|min|hr|h|days?|miles?|kilometers?|meters?|pounds?|kilograms?)\s+(?:to|in|into)\s*(mm|cm|m|km|in|ft|yd|mi|mg|g|kg|oz|lbs?|°?c|°?f|celsius|fahrenheit|kelvin|b|kb|mb|gb|tb|ms|s|sec|min|hr|h|days?|miles?|kilometers?|meters?|pounds?|kilograms?)/i,
  );
  if (unitMatch) {
    return {
      id: `ark-call-${Date.now()}`,
      name: 'convert_units',
      arguments: {
        value: Number(unitMatch[1]),
        fromUnit: unitMatch[2],
        toUnit: unitMatch[3],
      },
    };
  }

  // Natural language math
  const mathPrefix = trimmed.match(/(?:calculate|compute|solve|evaluate|what(?:'s| is))\s+(.+?)\??$/i);
  const candidateExpr = mathPrefix ? mathPrefix[1].trim() : trimmed;
  if (/^[0-9\s+\-*/%^().,a-z]+$/i.test(candidateExpr) && /[0-9]/.test(candidateExpr) && /[+\-*/%^]|sqrt|sin|cos|tan|log|ln/.test(candidateExpr)) {
    // Exclude ordinary prose words that happen to contain digits or hyphens
    if (!/\b(and|the|for|with|from|that|this|into|about|build|make|create|plan)\b/i.test(candidateExpr)) {
      return { id: `ark-call-${Date.now()}`, name: 'evaluate_math', arguments: { expression: candidateExpr } };
    }
  }

  // Natural language outline
  if (/\b(outline|roadmap|plan|milestones|phases)\b/i.test(trimmed) && trimmed.length >= 12) {
    return {
      id: `ark-call-${Date.now()}`,
      name: 'create_structured_outline',
      arguments: { goal: trimmed.replace(/^(create|build|make|generate|draft)\s+(an?\s+)?(outline|roadmap|plan)\s+(for\s+)?/i, '').trim() || trimmed, phases: 4 },
    };
  }

  return null;
}

function formatToolResponse(tool: UnifiedToolResult, persona: StreamChatRequest['persona']): string {
  if (!tool.ok) {
    return `I ran **${tool.name}**, and it returned an input error:\n\n> ${String(tool.result.error || 'Unable to execute tool.')}\n\nCheck the parameters and try again.`;
  }

  switch (tool.name) {
    case 'evaluate_math':
      return persona === 'concise'
        ? `\`${tool.result.expression}\` = **${tool.result.value}**`
        : `Evaluated safely with ARK.VOID's built-in recursive-descent math engine (zero \`eval\`):\n\n- **Expression:** \`${tool.result.expression}\`\n- **Result:** **${tool.result.value}**`;
    case 'convert_units':
      return persona === 'concise'
        ? `**${tool.result.result} ${tool.result.unit}**`
        : `Unit conversion complete:\n\n- **Converted value:** **${tool.result.result} ${tool.result.unit}**\n- **Formula:** \`${tool.result.formula}\``;
    case 'build_color_palette':
      return `### Accent Token Analysis for \`${tool.result.accent}\`\n\n| Token | Value |\n| --- | --- |\n| Soft surface | \`${tool.result.softSurface}\` |\n| Border tint | \`${tool.result.borderTint}\` |\n| Recommended ink | \`${tool.result.recommendedInk}\` |\n| Contrast vs Obsidian | \`${tool.result.contrastVsObsidian}:1\` |\n| Contrast vs White | \`${tool.result.contrastVsWhite}:1\` |\n| WCAG AA Pass | ${tool.result.wcagAA ? 'Yes' : 'Adjust luminance for small text'} |\n\nOpen **Personalisation Studio** to apply this accent across Light, Dark, Glassmorphism, Aurora, or Minimal Flat surfaces.`;
    case 'create_structured_outline': {
      const milestones = Array.isArray(tool.result.milestones)
        ? (tool.result.milestones as Array<{ step: number; phase: string; deliverable: string; estimateDays: number }>)
        : [];
      const rows = milestones
        .map((m) => `${m.step}. **${m.phase}** (~${m.estimateDays}d) — ${m.deliverable}`)
        .join('\n');
      return `### Structured Outline: ${tool.result.goal}\n\nTotal estimated horizon: **${tool.result.totalEstimatedDays} days**\n\n${rows}`;
    }
    case 'inspect_ark_capabilities': {
      const providers = Array.isArray(tool.result.readyProviders)
        ? (tool.result.readyProviders as Array<{ id: string; label: string; kind: string }>)
        : [];
      const models = Array.isArray(tool.result.availableModels)
        ? (tool.result.availableModels as Array<{ id: string; name: string; provider: string }>)
        : [];
      return `### Live ARK.VOID Gateway Status\n\n**Ready Providers**\n${providers.map((p) => `- **${p.label}** (\`${p.id}\` · ${p.kind})`).join('\n')}\n\n**Active Models (${models.length} of ${tool.result.totalModelsRegistered} registered)**\n${models.map((m) => `- **${m.name}** (\`${m.id}\` via \`${m.provider}\`)`).join('\n')}`;
    }
    default:
      return `Tool **${tool.name}** finished:\n\n\`\`\`json\n${JSON.stringify(tool.result, null, 2)}\n\`\`\``;
  }
}

async function streamTextChunks(
  text: string,
  emit: (event: UnifiedStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const words = text.split(/(\s+)/);
  let chunk = '';
  for (let i = 0; i < words.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    chunk += words[i];
    if (chunk.length >= 18 || i === words.length - 1) {
      emit({ type: 'delta', text: chunk });
      chunk = '';
      await new Promise((resolve) => setTimeout(resolve, 14));
    }
  }
}

/**
 * 100% from-scratch ARK.VOID Native Chatbot Engine.
 * Runs locally on the backend with zero third-party company dependency.
 */
export class ArkNativeAdapter implements AIProviderAdapter {
  readonly id = 'ark-native' as const;
  readonly label = 'ARK.VOID Native';
  readonly kind = 'from-scratch-local' as const;
  readonly description = 'From-scratch custom intent router, knowledge retriever, and tool-executing engine with zero third-party API dependency.';

  isConfigured(): boolean {
    return true;
  }

  listModels(): NormalizedModelSpec[] {
    return [
      {
        id: 'ark-native-v1',
        name: 'ARK.VOID Native v1',
        provider: this.id,
        providerLabel: this.label,
        capability: 'From-scratch local engine, slash commands, safe math, units, WCAG palettes, workspace memory Q&A',
        tier: 'native',
        status: 'ready',
        supportsStreaming: true,
        supportsTools: true,
        supportsVision: false,
        supportsJsonSchema: false,
        description: 'Built from scratch inside ARK.VOID. No external company chatbot or third-party key required.',
      },
    ];
  }

  async streamChat(
    req: StreamChatRequest,
    _tools: UnifiedToolDescriptor[],
    executeTool: (call: UnifiedToolCall) => Promise<UnifiedToolResult>,
    emit: (event: UnifiedStreamEvent) => void,
  ): Promise<void> {
    const startMs = Date.now();
    const latest = req.messages[req.messages.length - 1]?.content?.trim() ?? '';
    const toolsEnabled = req.toolsEnabled !== false;
    let toolCalls = 0;

    emit({
      type: 'meta',
      provider: this.id,
      providerLabel: this.label,
      model: 'ark-native-v1',
      toolsEnabled,
    });

    // Greeting handling
    if (/^(hi|hello|hey|yo|good\s+(morning|afternoon|evening)|greetings)[!.?]*$/i.test(latest)) {
      const greeting =
        `Hello — you are talking directly to **ARK.VOID Native v1**, built from scratch inside your workspace with zero third-party chatbot widgets.\n\nTry a quick command or question:\n- \`/math (245 * 1.18) + sqrt(144)\`\n- \`/color #10b981\`\n- \`/units 12.5 km to mi\`\n- \`/outline Launch Arqon Nexus beta\`\n- \`/tools\` to inspect live backend providers & tools\n\nSwitch the model selector anytime if you want open-ended synthesis via another registered backend adapter.`;
      await streamTextChunks(greeting, emit, req.signal);
      emit({ type: 'done', provider: this.id, model: 'ark-native-v1', durationMs: Date.now() - startMs, toolCalls });
      return;
    }

    // Memory recall check
    if (/\b(my memory|what do you remember|saved instructions|my preferences)\b/i.test(latest)) {
      const memLines = extractMatchingMemoryLines(latest, req.systemContext);
      const reply =
        memLines.length > 0
          ? `Here is what you currently have enabled in your ARK.VOID memory context:\n\n${memLines.join('\n')}\n\nYou can edit, pause, or delete these entries anytime in **Memory & Notes**.`
          : `No active memory items matched right now. Enable or add preferences in **Memory & Notes** and toggle **Memory on** in the chat toolbar.`;
      await streamTextChunks(reply, emit, req.signal);
      emit({ type: 'done', provider: this.id, model: 'ark-native-v1', durationMs: Date.now() - startMs, toolCalls });
      return;
    }

    // Attachment acknowledgment
    if (req.attachments && req.attachments.length > 0) {
      const names = req.attachments.map((a) => `\`${a.name}\``).join(', ');
      const textFiles = req.attachments.filter((a) => a.textExcerpt);
      let reply = `Received attachment(s): ${names}.\n\n`;
      if (textFiles.length > 0) {
        for (const f of textFiles) {
          const lineCount = (f.textExcerpt ?? '').split('\n').length;
          const wordCount = (f.textExcerpt ?? '').split(/\s+/).filter(Boolean).length;
          reply += `- **${f.name}**: ${lineCount} lines, ~${wordCount} words indexed locally.\n`;
        }
        reply += `\nFor deep semantic Q&A over uploaded prose, switch to a connected LLM adapter in the model menu.`;
      } else {
        reply += `Image attachments require a vision-capable model adapter. Select **Helium Fast** when you want multimodal visual understanding.`;
      }
      await streamTextChunks(reply, emit, req.signal);
      emit({ type: 'done', provider: this.id, model: 'ark-native-v1', durationMs: Date.now() - startMs, toolCalls });
      return;
    }

    // Structured tool dispatch
    if (toolsEnabled) {
      const call = detectToolIntent(latest);
      if (call) {
        toolCalls = 1;
        emit({ type: 'tool_call', call });
        const result = await executeTool(call);
        emit({ type: 'tool_result', result });
        const formatted = formatToolResponse(result, req.persona);
        await streamTextChunks(formatted, emit, req.signal);
        emit({ type: 'done', provider: this.id, model: 'ark-native-v1', durationMs: Date.now() - startMs, toolCalls });
        return;
      }
    }

    // Local platform knowledge retrieval
    const matchedDocs = retrieveRelevantDocs(latest);
    const matchedMemories = extractMatchingMemoryLines(latest, req.systemContext);
    if (matchedDocs.length > 0) {
      const sections = matchedDocs.map((d) => `### ${d.title}\n${d.body}`).join('\n\n');
      const memNote =
        matchedMemories.length > 0
          ? `\n\n**Related workspace memory**\n${matchedMemories.join('\n')}`
          : '';
      const reply = `${sections}${memNote}`;
      await streamTextChunks(reply, emit, req.signal);
      emit({ type: 'done', provider: this.id, model: 'ark-native-v1', durationMs: Date.now() - startMs, toolCalls });
      return;
    }

    // Honest local boundary response (no fake neural hallucination)
    const fallback = [
      `I processed your message inside **ARK.VOID Native v1** (our from-scratch local engine, ${req.messages.length} turn(s) in context).`,
      ``,
      `Right now, this request goes beyond my deterministic local knowledge base and tools. I never fabricate neural answers when running purely offline.`,
      ``,
      `**What I can execute right now natively:**`,
      `- Safe arithmetic & scientific math — \`/math (120 * 1.15) + sqrt(81)\``,
      `- Unit conversion — \`/units 42 km to mi\``,
      `- WCAG accent palette tokens — \`/color #10b981\``,
      `- Project milestone outlines — \`/outline Build Arqon Nexus portal\``,
      `- Live backend provider & tool status — \`/tools\``,
      ``,
      `To get open-ended reasoning, code synthesis, or web-grounded research, switch the model selector at the top of chat to **Helium Fast** or configure your own self-hosted endpoint in \`CUSTOM_AI_BASE_URL\`.`,
    ].join('\n');

    await streamTextChunks(fallback, emit, req.signal);
    emit({ type: 'done', provider: this.id, model: 'ark-native-v1', durationMs: Date.now() - startMs, toolCalls });
  }
}
