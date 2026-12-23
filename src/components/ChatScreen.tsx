import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  History,
  Layers,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PanelLeftClose,
  Paperclip,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { MODEL_CATALOG } from '../data/catalog';
import { fetchServerCapabilities, runMultiModelCollaboration, streamAiChat, type CollaborationResult } from '../lib/aiClient';
import { buildConversationMarkdown, truncateTitle } from '../utils/routing';
import { LiveMultimodalPanel } from './LiveMultimodalPanel';
import { MarkdownView } from './MarkdownView';
import { ModelSelectorPopover } from './ModelSelectorPopover';
import { ScreenSharePanel } from './ScreenSharePanel';
import type {
  ChatAppearance,
  ChatAttachment,
  ChatMessage,
  ChatPersona,
  Conversation,
  MemoryItem,
  ServerModelEntry,
  ToolDescriptor,
  ToolEventRecord,
} from '../types/arkvoid';

interface ChatScreenProps {
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  onCreateConversation: (initialModel?: string) => Conversation;
  onUpdateConversation: (conv: Conversation) => void;
  onDeleteConversation: (id: string) => void;
  memories: MemoryItem[];
  customInstructions: string;
  chatAppearance: ChatAppearance;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
  onInteractionEnergy?: (energy: number) => void;
}

interface MinimalSpeechRecognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

const SLASH_COMMANDS = [
  { cmd: '/math ', label: 'Evaluate math', hint: '/math (245 * 1.18) + sqrt(144)' },
  { cmd: '/color ', label: 'WCAG accent palette', hint: '/color #10b981' },
  { cmd: '/units ', label: 'Convert units', hint: '/units 12.5 km to mi' },
  { cmd: '/outline ', label: 'Project outline', hint: '/outline Launch Arqon Nexus beta' },
  { cmd: '/tools', label: 'Inspect gateway tools', hint: 'Show live providers & models' },
  { cmd: '/new', label: 'New conversation', hint: 'Start a fresh thread' },
  { cmd: '/export', label: 'Export Markdown', hint: 'Download this conversation' },
];

const STARTER_ACTIONS = [
  { label: 'Calculate (245 × 1.18) + √144', prompt: '/math (245 * 1.18) + sqrt(144)' },
  { label: 'WCAG palette for #10b981', prompt: '/color #10b981' },
  { label: 'Convert 12.5 km to miles', prompt: '/units 12.5 km to mi' },
  { label: 'Outline ARK.VOID v1 launch', prompt: '/outline Launch ARK.VOID platform v1' },
  { label: 'Inspect live tools', prompt: '/tools' },
];

function ToolEventCard({ event }: { event: ToolEventRecord }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-3 overflow-hidden border-l-2 border-[var(--ark-accent-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_90%,transparent)] pl-3 text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 py-2 pr-3 text-left transition-colors hover:text-[var(--ark-text)]"
      >
        <span className="flex items-center gap-2 font-mono-data text-[11px] text-[var(--ark-text)]">
          <Wrench className="h-3.5 w-3.5 text-[var(--ark-accent)]" />
          <span className="font-medium">{event.name}</span>
          <span className="text-[var(--ark-text-muted)]">
            {event.pending ? 'Running…' : event.ok === false ? 'Error' : 'Completed'}
          </span>
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-[var(--ark-text-muted)]" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-[var(--ark-text-muted)]" />
        )}
      </button>
      {open && (
        <div className="space-y-2.5 border-t border-[var(--ark-border)] py-3 pr-3 font-mono-data text-[11px]">
          <div>
            <div className="mb-1 text-[10px] tracking-[0.12em] text-[var(--ark-text-muted)] uppercase">
              Arguments
            </div>
            <pre className="overflow-x-auto rounded-lg bg-[color-mix(in_srgb,var(--ark-bg)_75%,transparent)] p-3 text-[var(--ark-text-secondary)]">
              {JSON.stringify(event.arguments, null, 2)}
            </pre>
          </div>
          {event.result && (
            <div>
              <div className="mb-1 text-[10px] tracking-[0.12em] text-[var(--ark-text-muted)] uppercase">
                Result
              </div>
              <pre className="overflow-x-auto rounded-lg bg-[color-mix(in_srgb,var(--ark-bg)_75%,transparent)] p-3 text-[var(--ark-text)]">
                {JSON.stringify(event.result, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ChatScreen({
  conversations,
  activeConversationId,
  onSelectConversation,
  onCreateConversation,
  onUpdateConversation,
  onDeleteConversation,
  memories,
  customInstructions,
  chatAppearance,
  pendingPrompt,
  onConsumePendingPrompt,
  onInteractionEnergy,
}: ChatScreenProps) {
  const activeConv =
    conversations.find((c) => c.id === activeConversationId) ?? conversations[0] ?? null;

  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [recording, setRecording] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [showToolsDrawer, setShowToolsDrawer] = useState(false);
  const [availableTools, setAvailableTools] = useState<ToolDescriptor[]>([]);
  const [serverModels, setServerModels] = useState<ServerModelEntry[]>([]);
  const [visionConfigured, setVisionConfigured] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [collaborationReady, setCollaborationReady] = useState(false);
  const [configuredCloudCount, setConfiguredCloudCount] = useState(0);
  const [comparing, setComparing] = useState(false);
  const [compareResult, setCompareResult] = useState<CollaborationResult | null>(null);
  const [interactionMode, setInteractionMode] = useState<'chat' | 'live' | 'screen'>('chat');

  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<MinimalSpeechRecognition | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const consumedRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchServerCapabilities()
      .then((cap) => {
        if (!active) return;
        if (Array.isArray(cap.tools)) setAvailableTools(cap.tools);
        if (Array.isArray(cap.models)) setServerModels(cap.models);
        setVisionConfigured(Boolean(cap.visionConfigured));
        setAiConfigured(Boolean(cap.aiConfigured));
        setCollaborationReady(Boolean(cap.collaborationReady));
        setConfiguredCloudCount(Number(cap.configuredCloudCount ?? 0));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const getDefaultModel = (): string => {
    if (activeConv?.model && activeConv.model !== 'ark-native-v1') return activeConv.model;
    if (aiConfigured) return 'auto';
    return 'ark-native-v1';
  };

  // Ensure streams, dictation microphone, and speech synthesis stop cleanly on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore already-stopped recognition
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Escape key closes transient drawers
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (showToolsDrawer) setShowToolsDrawer(false);
        else if (historyOpen) setHistoryOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showToolsDrawer, historyOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeConv?.messages.length, streaming]);

  // Reset consumedRef when pendingPrompt clears so identical follow-up prompts still trigger
  useEffect(() => {
    if (!pendingPrompt) {
      consumedRef.current = null;
      return;
    }
    if (consumedRef.current !== pendingPrompt) {
      consumedRef.current = pendingPrompt;
      onConsumePendingPrompt?.();
      void sendPrompt(pendingPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  const filteredConversations = conversations.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.preview.toLowerCase().includes(q) ||
      c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  });

  const matchingSlash =
    input.startsWith('/') && !input.includes(' ')
      ? SLASH_COMMANDS.filter((s) => s.cmd.toLowerCase().startsWith(input.toLowerCase()))
      : [];

  const buildSystemContext = (useMemory: boolean, latestQuery = ''): string => {
    const parts: string[] = [];
    if (customInstructions.trim()) {
      parts.push(`Custom instructions: ${customInstructions.trim()}`);
    }
    if (useMemory) {
      const enabledMemories = memories.filter((m) => m.enabled);
      if (enabledMemories.length > 0) {
        const queryTokens = latestQuery
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 3);
        const scored = enabledMemories
          .map((m) => {
            const hay = `${m.scope} ${m.category} ${m.content}`.toLowerCase();
            let score = m.category === 'preference' || m.category === 'instruction' ? 2 : 0;
            for (const tk of queryTokens) {
              if (hay.includes(tk)) score += 3;
            }
            return { m, score };
          })
          .filter((item) => item.score > 0 || enabledMemories.length <= 6)
          .sort((a, b) => b.score - a.score)
          .slice(0, 8)
          .map((x) => x.m);

        if (scored.length > 0) {
          parts.push(
            'Saved relevant user preferences & context:\n' +
              scored.map((m) => `- [${m.scope}] ${m.content}`).join('\n'),
          );
        }
      }
    }
    return parts.join('\n\n');
  };

  const appendMultimodalTurn = (
    userText: string,
    assistantText: string,
    meta: { provider: string; model: string; durationMs: number },
  ) => {
    const targetConv = activeConv ?? onCreateConversation(getDefaultModel());
    const nowIso = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: userText,
      createdAt: nowIso,
    };
    const asstMsg: ChatMessage = {
      id: `msg-a-${Date.now() + 1}`,
      role: 'assistant',
      content: assistantText,
      provider: meta.provider || 'Vision',
      model: meta.model || targetConv.model,
      usage: { durationMs: meta.durationMs, toolCalls: 0 },
      createdAt: nowIso,
    };
    const nextMessages = [...targetConv.messages, userMsg, asstMsg];
    onUpdateConversation({
      ...targetConv,
      title:
        targetConv.messages.length === 0 || targetConv.title === 'New conversation'
          ? truncateTitle(userText)
          : targetConv.title,
      preview: assistantText.slice(0, 140),
      messages: nextMessages,
      messageCount: nextMessages.length,
      updatedAt: nowIso,
    });
  };

  const handleExport = () => {
    if (!activeConv) return;
    const md = buildConversationMarkdown(activeConv.title, activeConv.messages);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConv.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'conversation'}.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSwitchConversation = (id: string) => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setStreaming(false);
    }
    onSelectConversation(id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
  };

  const sendPrompt = async (rawText: string, replaceFromIndex?: number) => {
    const text = rawText.trim();
    if (!text || streaming) return;

    if (text === '/new') {
      setInput('');
      onCreateConversation(getDefaultModel());
      return;
    }
    if (text === '/export') {
      setInput('');
      handleExport();
      return;
    }

    setError('');
    onInteractionEnergy?.(0.85);
    const targetConv = activeConv ?? onCreateConversation(getDefaultModel());
    const activePersona: ChatPersona = targetConv.persona ?? 'precision';
    const toolsEnabled = targetConv.toolsEnabled !== false;
    const nowIso = new Date().toISOString();

    const baseMessages =
      replaceFromIndex !== undefined
        ? targetConv.messages.slice(0, replaceFromIndex)
        : targetConv.messages;

    const userMessage: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: text,
      attachments: attachments.length > 0 ? attachments : undefined,
      createdAt: nowIso,
    };

    const assistantId = `msg-a-${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      model: targetConv.model,
      persona: activePersona,
      toolEvents: [],
      content: '',
      createdAt: nowIso,
    };

    const nextMessages = [...baseMessages, userMessage, assistantPlaceholder];
    const nextTitle =
      targetConv.messages.length === 0 || targetConv.title === 'New conversation'
        ? truncateTitle(text)
        : targetConv.title;

    let currentConv: Conversation = {
      ...targetConv,
      title: nextTitle,
      preview: text.slice(0, 140),
      messages: nextMessages,
      messageCount: nextMessages.length,
      updatedAt: nowIso,
    };

    onUpdateConversation(currentConv);
    const currentAttachments = [...attachments];
    setAttachments([]);
    setInput('');
    setEditingMsgId(null);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let accumulated = '';
    let toolEvents: ToolEventRecord[] = [];
    let resolvedProvider = '';
    let resolvedModel = currentConv.model;

    const patchAssistant = (patch: Partial<ChatMessage>) => {
      const updatedMsgs = currentConv.messages.map((m) =>
        m.id === assistantId ? { ...m, ...patch } : m,
      );
      currentConv = {
        ...currentConv,
        messages: updatedMsgs,
        preview: (patch.content ?? accumulated).slice(0, 140) || currentConv.preview,
        updatedAt: new Date().toISOString(),
      };
      onUpdateConversation(currentConv);
    };

    try {
      await streamAiChat({
        model: currentConv.model,
        autoRoute: currentConv.autoRoute ?? false,
        messages: [...baseMessages, userMessage].map((m) => ({
          role: m.role,
          content: m.content,
        })),
        systemContext: buildSystemContext(currentConv.useMemory, text),
        persona: activePersona,
        toolsEnabled,
        attachments: currentAttachments,
        signal: controller.signal,
        onMeta: (meta) => {
          resolvedProvider = meta.providerLabel || meta.provider;
          resolvedModel = meta.model || resolvedModel;
          patchAssistant({
            provider: resolvedProvider,
            model: resolvedModel,
            autoRouted: meta.autoRouted,
            routingReason: meta.routingReason,
          });
        },
        onToolCall: (call) => {
          toolEvents = [
            ...toolEvents,
            {
              callId: call.id,
              name: call.name,
              arguments: call.arguments,
              pending: true,
            },
          ];
          patchAssistant({ toolEvents });
        },
        onToolResult: (res) => {
          toolEvents = toolEvents.map((t) =>
            t.callId === res.callId
              ? { ...t, ok: res.ok, result: res.result, pending: false }
              : t,
          );
          patchAssistant({ toolEvents });
        },
        onDelta: (chunk) => {
          accumulated += chunk;
          patchAssistant({ content: accumulated, toolEvents });
        },
        onDone: (meta) => {
          patchAssistant({
            provider: resolvedProvider || meta.provider,
            model: meta.model || resolvedModel,
            autoRouted: meta.autoRouted,
            routingReason: meta.routingReason,
            toolEvents,
            usage: { durationMs: meta.durationMs, toolCalls: meta.toolCalls },
          });
        },
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        if (!accumulated) {
          accumulated = '_Response stopped by user._';
        }
      } else {
        const message = err instanceof Error ? err.message : 'Unable to stream response.';
        setError(message);
        accumulated = accumulated || `Error: ${message}`;
      }
      patchAssistant({ content: accumulated, toolEvents });
    } finally {
      abortRef.current = null;
      setStreaming(false);
      onInteractionEnergy?.(0);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleRegenerate = () => {
    if (!activeConv || streaming) return;
    const lastUserIdx = [...activeConv.messages].map((m) => m.role).lastIndexOf('user');
    if (lastUserIdx === -1) return;
    const lastPrompt = activeConv.messages[lastUserIdx].content;
    void sendPrompt(lastPrompt, lastUserIdx);
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
    } catch {
      setError('Clipboard permission denied.');
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const remainingSlots = Math.max(0, 3 - attachments.length);
    if (remainingSlots === 0) {
      setError('Maximum 3 attachments per message.');
      e.target.value = '';
      return;
    }
    const files = Array.from(e.target.files ?? []).slice(0, remainingSlots);
    for (const file of files) {
      if (file.size > 3_500_000) {
        setError(`"${file.name}" exceeds the 3.5 MB attachment limit.`);
        continue;
      }
      const reader = new FileReader();
      reader.onerror = () => {
        setError(`Could not read "${file.name}".`);
      };
      if (file.type.startsWith('image/')) {
        reader.onload = () => {
          setAttachments((prev) => {
            if (prev.length >= 3) return prev;
            return [
              ...prev,
              {
                id: `att-${Date.now()}-${file.name}`,
                name: file.name,
                mimeType: file.type,
                size: file.size,
                dataUrl: String(reader.result ?? ''),
              },
            ];
          });
        };
        reader.readAsDataURL(file);
      } else {
        reader.onload = () => {
          setAttachments((prev) => {
            if (prev.length >= 3) return prev;
            return [
              ...prev,
              {
                id: `att-${Date.now()}-${file.name}`,
                name: file.name,
                mimeType: file.type || 'text/plain',
                size: file.size,
                textExcerpt: String(reader.result ?? '').slice(0, 20_000),
              },
            ];
          });
        };
        reader.readAsText(file);
      }
    }
    e.target.value = '';
  };

  const handleVoiceToggle = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => MinimalSpeechRecognition;
      webkitSpeechRecognition?: new () => MinimalSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice input is not supported in this browser.');
      return;
    }
    if (recording) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
      setRecording(false);
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => {
      recognitionRef.current = null;
      setRecording(false);
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setRecording(false);
    };
    recognitionRef.current = recognition;
    setRecording(true);
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setRecording(false);
      setError('Could not start microphone dictation.');
    }
  };

  const handleSpeak = (msg: ChatMessage) => {
    if (!('speechSynthesis' in window)) {
      setError('Text-to-speech playback is not supported in this browser.');
      return;
    }
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.content);
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const selectableModels: ServerModelEntry[] =
    serverModels.length > 0
      ? serverModels
      : MODEL_CATALOG.map((m) => ({
          id: m.id,
          name: m.name,
          provider: m.provider.toLowerCase().includes('gemini') ? 'gemini' : 'ark-native',
          providerLabel: m.provider,
          capability: m.capability,
          description: m.summary,
          status: m.availableByDefault ? 'ready' : 'requires-paid-tier',
          tier: m.tier,
        }));
  const currentPersona: ChatPersona = activeConv?.persona ?? 'precision';
  const currentToolsEnabled = activeConv?.toolsEnabled !== false;
  const currentAutoRoute = activeConv?.autoRoute ?? false;
  const hasMessages = Boolean(activeConv && activeConv.messages.length > 0);

  return (
    <div className="relative mx-auto flex h-[calc(100dvh-148px)] min-h-[520px] w-full max-w-[var(--ark-workspace-max,1520px)] overflow-hidden">
      {/* Collapsible Conversation History Rail (Desktop pushes smoothly; Mobile overlays) */}
      {historyOpen && (
        <>
          <button
            type="button"
            aria-label="Close conversation history"
            onClick={() => setHistoryOpen(false)}
            className="fixed inset-0 z-30 bg-black/55 lg:hidden"
          />
          <aside className="fixed inset-y-14 left-0 z-40 flex w-[280px] flex-col border-r border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_96%,transparent)] lg:static lg:inset-auto lg:z-10 lg:mr-6 lg:w-[272px] lg:shrink-0 lg:bg-transparent">
            <div className="flex items-center justify-between border-b border-[var(--ark-border)] px-4 py-3">
              <span className="ark-eyebrow">History ({conversations.length})</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onCreateConversation(getDefaultModel());
                    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                      setHistoryOpen(false);
                    }
                  }}
                  aria-label="Start new conversation"
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--ark-accent)] px-2.5 text-[11px] font-semibold text-[var(--ark-accent-contrast)] transition-opacity hover:opacity-90"
                >
                  <Plus className="h-3 w-3" />
                  <span>New</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  aria-label="Collapse history rail"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="px-3 py-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--ark-text-muted)]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search threads…"
                  aria-label="Search conversations"
                  className="w-full rounded-full border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg)_60%,transparent)] py-1.5 pl-8 pr-3 text-xs text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
                />
              </div>
            </div>

            <ul className="flex-1 divide-y divide-[color-mix(in_srgb,var(--ark-border)_55%,transparent)] overflow-y-auto px-2 pb-4">
              {filteredConversations.map((conv) => {
                const active = activeConv?.id === conv.id;
                return (
                  <li key={conv.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => handleSwitchConversation(conv.id)}
                      className={`w-full px-3 py-3 pr-8 text-left transition-colors ${
                        active
                          ? 'text-[var(--ark-text)]'
                          : 'text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]'
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 bg-[var(--ark-accent)]" />
                      )}
                      <div className={`truncate text-[13px] ${active ? 'font-medium text-[var(--ark-accent)]' : ''}`}>
                        {conv.title}
                      </div>
                      <div className="mt-0.5 truncate font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                        {conv.messages.length} msgs · {conv.model === 'ark-native-v1' ? 'Native v1' : conv.model}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv.id)}
                      aria-label={`Delete conversation ${conv.title}`}
                      className="absolute right-1.5 top-3 rounded p-1 text-[var(--ark-text-muted)] opacity-0 transition-opacity hover:text-rose-500 group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
              {filteredConversations.length === 0 && (
                <li className="px-3 py-6 text-center text-xs text-[var(--ark-text-muted)]">
                  No matching conversations.
                </li>
              )}
            </ul>
          </aside>
        </>
      )}

      {/* Dominant Open Spatial Chat Workspace */}
      <section className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Ultra-minimal open conversation strip */}
        <div className="flex flex-nowrap items-center justify-between gap-2 overflow-x-auto border-b border-[color-mix(in_srgb,var(--ark-border)_65%,transparent)] pb-3">
          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:shrink sm:gap-2.5">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-label={historyOpen ? 'Hide conversation history' : 'Open conversation history'}
              aria-expanded={historyOpen}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors sm:px-3 ${
                historyOpen
                  ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-text)]'
                  : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_68%,transparent)] text-[var(--ark-text-secondary)] hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">History</span>
              {conversations.length > 0 && (
                <span className="font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                  {conversations.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onCreateConversation(getDefaultModel())}
              aria-label="New chat"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_68%,transparent)] px-2.5 text-xs text-[var(--ark-text-secondary)] transition-colors hover:border-[var(--ark-accent-border)] hover:text-[var(--ark-text)] sm:px-3"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>

            {/* CHAT / LIVE / SCREEN Interaction Mode Switcher */}
            <div
              role="tablist"
              aria-label="Interaction mode"
              className="ml-1 flex shrink-0 items-center rounded-full border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_68%,transparent)] p-0.5"
            >
              {([
                { id: 'chat', label: 'Chat', icon: MessageSquare },
                { id: 'live', label: 'Live', icon: Radio },
                { id: 'screen', label: 'Screen', icon: MonitorUp },
              ] as const).map((mode) => {
                const Icon = mode.icon;
                const active = interactionMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setInteractionMode(mode.id)}
                    className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--ark-accent)] text-[var(--ark-accent-contrast)]'
                        : 'text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span className="hidden sm:inline">{mode.label}</span>
                  </button>
                );
              })}
            </div>

            {hasMessages && interactionMode === 'chat' && (
              <h1 className="ml-1 hidden truncate font-display text-[15px] font-medium text-[var(--ark-text)] lg:block lg:text-[16px]">
                {activeConv?.title}
              </h1>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <label htmlFor="chat-persona-select" className="sr-only">
              Select response persona
            </label>
            <select
              id="chat-persona-select"
              value={currentPersona}
              onChange={(e) => {
                if (!activeConv) return;
                onUpdateConversation({ ...activeConv, persona: e.target.value as ChatPersona });
              }}
              className="rounded-full border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_76%,transparent)] px-3 py-1.5 text-[11px] capitalize text-[var(--ark-text)] focus:border-[var(--ark-accent-border)] focus:outline-none"
            >
              <option value="precision" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">Precision</option>
              <option value="architect" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">Architect</option>
              <option value="creative" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">Creative</option>
              <option value="concise" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">Concise</option>
            </select>

            <button
              type="button"
              onClick={() => {
                if (!activeConv) return;
                onUpdateConversation({ ...activeConv, toolsEnabled: !currentToolsEnabled });
              }}
              className={`rounded-full border px-3 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                currentToolsEnabled
                  ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-accent)]'
                  : 'border-[var(--ark-border)] text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]'
              }`}
            >
              Tools {currentToolsEnabled ? 'on' : 'off'}
            </button>

            <button
              type="button"
              onClick={() => setShowToolsDrawer((v) => !v)}
              aria-label="Inspect registered server tools"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--ark-border)] text-[var(--ark-text-secondary)] transition-colors hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
            >
              <Wrench className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!activeConv) return;
                onUpdateConversation({ ...activeConv, useMemory: !activeConv.useMemory });
              }}
              className={`hidden rounded-full border px-3 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:inline-flex ${
                activeConv?.useMemory
                  ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-accent)]'
                  : 'border-[var(--ark-border)] text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]'
              }`}
            >
              Memory {activeConv?.useMemory ? 'on' : 'off'}
            </button>

            <button
              type="button"
              disabled={comparing}
              onClick={async () => {
                const promptToCompare =
                  input.trim() ||
                  [...(activeConv?.messages ?? [])].reverse().find((m) => m.role === 'user')?.content ||
                  '';
                if (!promptToCompare) {
                  setError('Type a prompt first to compare configured cloud models side by side.');
                  return;
                }
                if (!collaborationReady) {
                  setCompareResult({
                    ok: false,
                    status: 503,
                    configuredCount: configuredCloudCount,
                    missingProviders: ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'DEEPSEEK_API_KEY'],
                    responses: [],
                    error: `Multi-model collaboration requires at least 2 configured cloud providers (${configuredCloudCount} currently active). Add at least one more server key (OPENAI_API_KEY, ANTHROPIC_API_KEY, or DEEPSEEK_API_KEY) in Settings > Secrets. No second model was simulated.`,
                  });
                  return;
                }
                setComparing(true);
                setError('');
                try {
                  const result = await runMultiModelCollaboration({
                    prompt: promptToCompare,
                    systemContext: buildSystemContext(activeConv?.useMemory ?? true, promptToCompare),
                    persona: currentPersona,
                  });
                  setCompareResult(result);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Multi-model compare failed.');
                } finally {
                  setComparing(false);
                }
              }}
              title={
                collaborationReady
                  ? `Compare ${configuredCloudCount} configured cloud models`
                  : 'Requires 2+ configured cloud API keys (honest status)'
              }
              className={`hidden h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium whitespace-nowrap transition-colors md:inline-flex ${
                collaborationReady
                  ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-accent)]'
                  : 'border-[var(--ark-border)] text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]'
              } disabled:opacity-50`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{comparing ? 'Comparing…' : 'Compare'}</span>
            </button>

            {hasMessages && (
              <button
                type="button"
                onClick={handleExport}
                aria-label="Export conversation as Markdown"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--ark-border)] px-3 text-[11px] text-[var(--ark-text-secondary)] transition-colors hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Export</span>
              </button>
            )}
          </div>
        </div>

        {/* Honest Multi-Model Collaboration Comparison Strip */}
        {compareResult && (
          <div className="border-b border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_92%,transparent)] px-4 py-4 sm:px-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="ark-eyebrow">
                Multi-Model Comparison ({compareResult.configuredCount} cloud provider{compareResult.configuredCount === 1 ? '' : 's'} active)
              </span>
              <button
                type="button"
                onClick={() => setCompareResult(null)}
                aria-label="Close comparison panel"
                className="text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {compareResult.error && (
              <p className="text-xs leading-relaxed text-[var(--ark-text-secondary)]">
                {compareResult.error}
              </p>
            )}
            {compareResult.responses.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {compareResult.responses.map((r) => (
                  <div key={`${r.provider}-${r.model}`} className="border-l-2 border-[var(--ark-accent-border)] pl-3 text-xs">
                    <div className="mb-1 flex items-center justify-between font-mono-data text-[10.5px] text-[var(--ark-accent)]">
                      <span>{r.providerLabel} · {r.model}</span>
                      <span className="text-[var(--ark-text-muted)]">{r.durationMs}ms</span>
                    </div>
                    {r.error ? (
                      <p className="text-rose-400">{r.error}</p>
                    ) : (
                      <div className="max-h-56 overflow-y-auto text-[13px] leading-relaxed">
                        <MarkdownView content={r.text} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Open Hairline Tools Registry Drawer */}
        {showToolsDrawer && (
          <div className="border-b border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_88%,transparent)] px-4 py-4 sm:px-6">
            <div className="mb-3 flex items-center justify-between">
              <span className="ark-eyebrow">
                Registered Backend Tools ({availableTools.length})
              </span>
              <button
                type="button"
                onClick={() => setShowToolsDrawer(false)}
                aria-label="Close tools drawer"
                className="text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              {availableTools.map((t) => (
                <div key={t.name} className="border-l border-[var(--ark-border-strong)] pl-3">
                  <div className="font-mono-data text-[11px] font-medium text-[var(--ark-accent)]">
                    {t.name}
                  </div>
                  <div className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--ark-text-secondary)]">
                    {t.description}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Mode-aware Workspace Content: CHAT, LIVE, or SCREEN */}
        {interactionMode === 'live' ? (
          <LiveMultimodalPanel
            messages={activeConv?.messages ?? []}
            visionConfigured={visionConfigured}
            selectedModel={activeConv?.model || 'gemini-helium'}
            systemContext={buildSystemContext(activeConv?.useMemory ?? true)}
            onAppendTurn={appendMultimodalTurn}
            onEndSession={() => setInteractionMode('chat')}
          />
        ) : interactionMode === 'screen' ? (
          <ScreenSharePanel
            messages={activeConv?.messages ?? []}
            visionConfigured={visionConfigured}
            selectedModel={activeConv?.model || 'gemini-helium'}
            systemContext={buildSystemContext(activeConv?.useMemory ?? true)}
            onAppendTurn={appendMultimodalTurn}
            onExitScreenMode={() => setInteractionMode('chat')}
          />
        ) : (
        <>
        {/* Spacious Borderless Editorial Message Canvas */}
        <div className="flex-1 overflow-y-auto px-2 py-6 sm:px-6 sm:py-8">
          {!hasMessages ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-end pb-6 text-center sm:pb-10">
              <p className="mb-2 text-[11px] font-medium tracking-[0.26em] text-[var(--ark-accent)] uppercase">
                ARK.VOID Intelligence
              </p>
              <h1 className="font-display text-balance text-[clamp(2rem,4.2vw,3.4rem)] font-light leading-[1.08] tracking-[-0.03em] text-[var(--ark-text)]">
                What would you like to build or explore?
              </h1>
              <p className="mt-3 max-w-lg text-[14.5px] leading-[1.65] text-[var(--ark-text-secondary)]">
                Ask anything directly, attach images or documents, dictate with voice, or run live backend slash tools.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-[var(--ark-text-secondary)]">
                {STARTER_ACTIONS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => void sendPrompt(s.prompt)}
                    className="border-b border-[color-mix(in_srgb,var(--ark-border-strong)_70%,transparent)] pb-0.5 transition-colors hover:border-[var(--ark-accent)] hover:text-[var(--ark-text)]"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-9 pb-4">
              {activeConv?.messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isEditing = editingMsgId === msg.id;

                return (
                  <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`${
                        isUser
                          ? chatAppearance === 'minimal'
                            ? 'max-w-[84%] border-b border-[var(--ark-accent-border)] pb-2.5 text-right'
                            : 'max-w-[84%] rounded-2xl border border-[var(--ark-accent-border)] bg-[color-mix(in_srgb,var(--ark-accent-soft)_90%,var(--ark-bg-elevated))] px-5 py-3.5'
                          : chatAppearance === 'structured'
                            ? 'w-full border-l-2 border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_62%,transparent)] py-4 pl-6 pr-5'
                            : 'w-full'
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-4 text-[11px] text-[var(--ark-text-muted)]">
                        <span className="flex flex-wrap items-center gap-1.5 font-medium tracking-[0.04em] text-[var(--ark-text-secondary)]">
                          <span>
                            {isUser
                              ? 'You'
                              : `${msg.provider || 'ARK.VOID'} · ${msg.model || 'ark-native-v1'}`}
                          </span>
                          {!isUser && msg.autoRouted && (
                            <span
                              title={msg.routingReason || 'Selected automatically'}
                              className="rounded-full border border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] px-2 py-0.5 font-mono-data text-[9px] text-[var(--ark-accent)]"
                            >
                              Auto{msg.routingReason ? ` · ${msg.routingReason}` : ''}
                            </span>
                          )}
                        </span>

                        <div className="flex items-center gap-1">
                          {isUser && !streaming && !isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditingText(msg.content);
                              }}
                              aria-label="Edit message and regenerate"
                              className="rounded p-1 hover:text-[var(--ark-text)]"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                          {!isUser && msg.content && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleCopy(msg)}
                                aria-label="Copy response"
                                className="rounded p-1 hover:text-[var(--ark-text)]"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="h-3.5 w-3.5 text-[var(--ark-accent)]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSpeak(msg)}
                                aria-label={speakingId === msg.id ? 'Stop reading aloud' : 'Read response aloud'}
                                className="rounded p-1 hover:text-[var(--ark-text)]"
                              >
                                {speakingId === msg.id ? (
                                  <VolumeX className="h-3.5 w-3.5" />
                                ) : (
                                  <Volume2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={handleRegenerate}
                                disabled={streaming}
                                aria-label="Regenerate last response"
                                className="rounded p-1 hover:text-[var(--ark-text)] disabled:opacity-40"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mb-3 flex flex-wrap gap-2">
                          {msg.attachments.map((att) =>
                            att.dataUrl ? (
                              <img
                                key={att.id}
                                src={att.dataUrl}
                                alt={att.name}
                                className="h-20 w-20 rounded-xl border border-[var(--ark-border)] object-cover"
                              />
                            ) : (
                              <span
                                key={att.id}
                                className="font-mono-data text-xs text-[var(--ark-text-muted)]"
                              >
                                {att.name}
                              </span>
                            ),
                          )}
                        </div>
                      )}

                      {!isUser && msg.toolEvents && msg.toolEvents.length > 0 && (
                        <div className="mb-3">
                          {msg.toolEvents.map((ev) => (
                            <ToolEventCard key={ev.callId} event={ev} />
                          ))}
                        </div>
                      )}

                      {isUser && isEditing ? (
                        <div className="space-y-2.5 text-left">
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            rows={2}
                            className="w-full min-w-[240px] rounded-xl border border-[var(--ark-accent-border)] bg-[var(--ark-bg-elevated)] p-3 text-sm text-[var(--ark-text)] focus:outline-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="rounded-lg px-3 py-1.5 text-xs text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void sendPrompt(editingText, idx)}
                              className="rounded-lg bg-[var(--ark-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--ark-accent-contrast)]"
                            >
                              Save &amp; Send
                            </button>
                          </div>
                        </div>
                      ) : isUser ? (
                        <p className="whitespace-pre-wrap text-[15.5px] leading-[1.7] text-[var(--ark-text)]">
                          {msg.content}
                        </p>
                      ) : msg.content ? (
                        <div className="text-[15.5px] leading-[1.75]">
                          <MarkdownView content={msg.content} />
                        </div>
                      ) : (
                        <span className="text-sm text-[var(--ark-text-muted)]">Thinking…</span>
                      )}

                      {!isUser && msg.usage && (
                        <div className="mt-3 font-mono-data text-[10.5px] text-[var(--ark-text-muted)]">
                          {msg.usage.durationMs}ms &nbsp;·&nbsp; {msg.usage.toolCalls} tool call
                          {msg.usage.toolCalls === 1 ? '' : 's'}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* Theme-adaptive error notice */}
        {error && (
          <div
            role="alert"
            className="mx-auto mb-3 flex w-full max-w-3xl items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-[var(--ark-text)]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError('')}
              aria-label="Dismiss error"
              className="text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Prominent Floating Spatial Message Composer */}
        <form onSubmit={handleSubmit} className="relative pt-2">
          <div className="mx-auto max-w-3xl">
            {matchingSlash.length > 0 && (
              <div className="absolute bottom-full left-0 right-0 z-20 mx-auto mb-2 max-w-3xl overflow-hidden rounded-2xl border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_96%,transparent)] shadow-2xl">
                {matchingSlash.map((item) => (
                  <button
                    key={item.cmd}
                    type="button"
                    onClick={() => {
                      if (item.cmd === '/new' || item.cmd === '/export' || item.cmd === '/tools') {
                        void sendPrompt(item.cmd);
                      } else {
                        setInput(item.cmd);
                      }
                    }}
                    className="flex w-full items-center justify-between gap-3 border-b border-[var(--ark-border)] px-4 py-2.5 text-left text-xs last:border-b-0 hover:bg-[var(--ark-surface-hover)]"
                  >
                    <span className="font-mono-data font-medium text-[var(--ark-accent)]">
                      {item.cmd.trim()}
                    </span>
                    <span className="flex-1 text-[var(--ark-text)]">{item.label}</span>
                    <span className="hidden text-[11px] text-[var(--ark-text-muted)] sm:inline">
                      {item.hint}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {attachments.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_88%,transparent)] px-3 py-1 text-xs text-[var(--ark-text-secondary)]"
                  >
                    <span className="max-w-[160px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                      aria-label={`Remove ${att.name}`}
                      className="hover:text-[var(--ark-text)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="ark-composer rounded-3xl border border-[var(--ark-border-strong)] p-3">
              <label htmlFor="chat-prompt-input" className="sr-only">
                Message ARK.VOID
              </label>
              <textarea
                id="chat-prompt-input"
                rows={2}
                value={input}
                onChange={(e) => {
                  const val = e.target.value;
                  setInput(val);
                  onInteractionEnergy?.(val.trim() ? Math.min(0.85, val.length / 45) : 0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendPrompt(input);
                  }
                }}
                placeholder="Message ARK.VOID or type / for live tools…"
                className="max-h-40 w-full resize-none bg-transparent px-2.5 pt-1 pb-2 text-[15px] leading-relaxed text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:outline-none"
              />

              {/* Prominent visible attachment, voice, model, and send controls */}
              <div className="flex flex-nowrap items-center justify-between gap-1.5 border-t border-[color-mix(in_srgb,var(--ark-border)_70%,transparent)] pt-2.5 sm:gap-2">
                <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,.txt,.md,.json,.csv,.ts,.tsx,.js,.py"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    aria-label="Attach image or document"
                    className="ark-btn inline-flex h-9 shrink-0 items-center gap-1.5 border border-[var(--ark-border)] px-2.5 text-xs text-[var(--ark-text-secondary)] transition-colors hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)] sm:px-3"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Attach</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleVoiceToggle}
                    aria-label={recording ? 'Stop voice dictation' : 'Start voice dictation'}
                    className={`ark-btn inline-flex h-9 shrink-0 items-center gap-1.5 border px-2.5 text-xs transition-colors sm:px-3 ${
                      recording
                        ? 'border-rose-500/50 bg-rose-500/15 text-rose-500'
                        : 'border-[var(--ark-border)] text-[var(--ark-text-secondary)] hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]'
                    }`}
                  >
                    {recording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{recording ? 'Stop' : 'Voice'}</span>
                  </button>

                  <ModelSelectorPopover
                    models={selectableModels}
                    selectedModel={activeConv?.model || 'ark-native-v1'}
                    autoRoute={currentAutoRoute}
                    disabled={streaming}
                    onSelect={(modelId, autoRoute) => {
                      if (!activeConv) {
                        const created = onCreateConversation(modelId);
                        onUpdateConversation({ ...created, model: modelId, autoRoute });
                        return;
                      }
                      onUpdateConversation({ ...activeConv, model: modelId, autoRoute });
                    }}
                  />
                </div>

                {streaming ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    aria-label="Stop response generation"
                    className="ark-btn inline-flex h-9 shrink-0 items-center gap-1.5 bg-rose-500/20 px-3.5 text-xs font-medium text-[var(--ark-text)] hover:bg-rose-500/30 sm:px-4"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    aria-label="Send message"
                    className="ark-btn inline-flex h-9 shrink-0 items-center gap-1.5 bg-[var(--ark-accent)] px-3.5 text-xs font-semibold text-[var(--ark-accent-contrast)] transition-opacity hover:opacity-90 disabled:opacity-40 sm:gap-2 sm:px-5"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Send</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </form>
        </>
        )}
      </section>
    </div>
  );
}
