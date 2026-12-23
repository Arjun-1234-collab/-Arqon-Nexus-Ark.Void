import type {
  ColorSystemId,
  MorphismId,
  ModelSpec,
  WorkspacePreferences,
  MemoryItem,
  WorkspaceProject,
  Conversation,
} from '../types/arkvoid';

export interface ColorSystemSpec {
  id: ColorSystemId;
  name: string;
  description: string;
  defaultMode: 'dark' | 'light';
  swatch: string;
  vars: {
    bg: string;
    bgElevated: string;
    surfaceRgb: string;
    surfaceSolid: string;
    surfaceHover: string;
    border: string;
    borderStrong: string;
    text: string;
    textSecondary: string;
    textMuted: string;
    accent: string;
    accentHover: string;
    accentContrast: string;
    ambientA: string;
    ambientB: string;
  };
}

export const COLOR_SYSTEMS: ColorSystemSpec[] = [
  {
    id: 'obsidian-emerald',
    name: 'Obsidian Emerald',
    description: 'Default signature surface pairing deep obsidian graphite with restrained emerald.',
    defaultMode: 'dark',
    swatch: '#10b981',
    vars: {
      bg: '#070809',
      bgElevated: '#0d1012',
      surfaceRgb: '16, 19, 22',
      surfaceSolid: '#111417',
      surfaceHover: '#171c20',
      border: 'rgba(255,255,255,0.08)',
      borderStrong: 'rgba(255,255,255,0.15)',
      text: '#eef1f3',
      textSecondary: '#a2adb6',
      textMuted: '#6f7b85',
      accent: '#10b981',
      accentHover: '#34d399',
      accentContrast: '#03150e',
      ambientA: 'rgba(16,185,129,0.12)',
      ambientB: 'rgba(15,118,110,0.08)',
    },
  },
  {
    id: 'obsidian-black',
    name: 'Obsidian Black',
    description: 'Pure architectural dark contrast with crisp silver-bone primary actions.',
    defaultMode: 'dark',
    swatch: '#e5e7eb',
    vars: {
      bg: '#050506',
      bgElevated: '#0c0c0e',
      surfaceRgb: '14, 14, 16',
      surfaceSolid: '#101012',
      surfaceHover: '#18181b',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(255,255,255,0.18)',
      text: '#f4f4f5',
      textSecondary: '#a1a1aa',
      textMuted: '#71717a',
      accent: '#e4e4e7',
      accentHover: '#ffffff',
      accentContrast: '#09090b',
      ambientA: 'rgba(255,255,255,0.05)',
      ambientB: 'rgba(161,161,170,0.04)',
    },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    description: 'Balanced studio slate grey optimised for extended writing and code sessions.',
    defaultMode: 'dark',
    swatch: '#6ee7b7',
    vars: {
      bg: '#121417',
      bgElevated: '#181b20',
      surfaceRgb: '26, 30, 35',
      surfaceSolid: '#1c2026',
      surfaceHover: '#232830',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(255,255,255,0.17)',
      text: '#eef0f3',
      textSecondary: '#aab3bc',
      textMuted: '#78828d',
      accent: '#34d399',
      accentHover: '#6ee7b7',
      accentContrast: '#052016',
      ambientA: 'rgba(52,211,153,0.09)',
      ambientB: 'rgba(100,116,139,0.08)',
    },
  },
  {
    id: 'midnight-blue',
    name: 'Midnight Blue',
    description: 'Deep marine indigo canvas with crisp ice-sapphire interactive focal points.',
    defaultMode: 'dark',
    swatch: '#38bdf8',
    vars: {
      bg: '#060a14',
      bgElevated: '#0c1222',
      surfaceRgb: '14, 21, 38',
      surfaceSolid: '#0f172a',
      surfaceHover: '#16213a',
      border: 'rgba(148,163,184,0.14)',
      borderStrong: 'rgba(148,163,184,0.24)',
      text: '#f1f5f9',
      textSecondary: '#9eb0c7',
      textMuted: '#6a7c96',
      accent: '#38bdf8',
      accentHover: '#7dd3fc',
      accentContrast: '#031926',
      ambientA: 'rgba(56,189,248,0.12)',
      ambientB: 'rgba(37,99,235,0.09)',
    },
  },
  {
    id: 'cyber-green',
    name: 'Cyber Green',
    description: 'High-clarity terminal charcoal anchored by electric mint precision accents.',
    defaultMode: 'dark',
    swatch: '#22c55e',
    vars: {
      bg: '#050806',
      bgElevated: '#0a100c',
      surfaceRgb: '12, 18, 14',
      surfaceSolid: '#0d140f',
      surfaceHover: '#141f18',
      border: 'rgba(74,222,128,0.13)',
      borderStrong: 'rgba(74,222,128,0.28)',
      text: '#ecfdf3',
      textSecondary: '#9cb5a5',
      textMuted: '#66806f',
      accent: '#22c55e',
      accentHover: '#4ade80',
      accentContrast: '#03180a',
      ambientA: 'rgba(34,197,94,0.13)',
      ambientB: 'rgba(16,185,129,0.07)',
    },
  },
  {
    id: 'platinum-silver',
    name: 'Platinum Silver',
    description: 'Brushed metallic light studio canvas with refined graphite typography.',
    defaultMode: 'light',
    swatch: '#64748b',
    vars: {
      bg: '#edf0f3',
      bgElevated: '#f5f7f9',
      surfaceRgb: '255, 255, 255',
      surfaceSolid: '#ffffff',
      surfaceHover: '#f1f4f8',
      border: 'rgba(15,23,42,0.1)',
      borderStrong: 'rgba(15,23,42,0.18)',
      text: '#0f172a',
      textSecondary: '#475569',
      textMuted: '#64748b',
      accent: '#0f766e',
      accentHover: '#0d9488',
      accentContrast: '#ffffff',
      ambientA: 'rgba(15,118,110,0.08)',
      ambientB: 'rgba(100,116,139,0.08)',
    },
  },
  {
    id: 'titanium',
    name: 'Titanium',
    description: 'Warm industrial pewter dark surface with muted brushed-steel accents.',
    defaultMode: 'dark',
    swatch: '#94a3b8',
    vars: {
      bg: '#0c0d0f',
      bgElevated: '#131518',
      surfaceRgb: '22, 24, 28',
      surfaceSolid: '#17191d',
      surfaceHover: '#1f2228',
      border: 'rgba(203,213,225,0.1)',
      borderStrong: 'rgba(203,213,225,0.2)',
      text: '#f1f5f9',
      textSecondary: '#a7b0bd',
      textMuted: '#737c89',
      accent: '#94a3b8',
      accentHover: '#cbd5e1',
      accentContrast: '#0b0e14',
      ambientA: 'rgba(148,163,184,0.1)',
      ambientB: 'rgba(71,85,105,0.09)',
    },
  },
  {
    id: 'champagne-gold',
    name: 'Champagne Gold',
    description: 'Velvet obsidian surface finished with understated warm champagne gold.',
    defaultMode: 'dark',
    swatch: '#d4af6a',
    vars: {
      bg: '#090807',
      bgElevated: '#110f0d',
      surfaceRgb: '20, 18, 15',
      surfaceSolid: '#151310',
      surfaceHover: '#1d1a15',
      border: 'rgba(212,175,106,0.16)',
      borderStrong: 'rgba(212,175,106,0.32)',
      text: '#f5f0e8',
      textSecondary: '#b7aa97',
      textMuted: '#827664',
      accent: '#d4af6a',
      accentHover: '#e5c585',
      accentContrast: '#161108',
      ambientA: 'rgba(212,175,106,0.11)',
      ambientB: 'rgba(120,84,40,0.07)',
    },
  },
  {
    id: 'arctic-white',
    name: 'Arctic White',
    description: 'Crisp daylight gallery workspace with emerald-jade focal discipline.',
    defaultMode: 'light',
    swatch: '#059669',
    vars: {
      bg: '#f7f8fa',
      bgElevated: '#ffffff',
      surfaceRgb: '255, 255, 255',
      surfaceSolid: '#ffffff',
      surfaceHover: '#f1f5f4',
      border: 'rgba(15,23,42,0.08)',
      borderStrong: 'rgba(15,23,42,0.16)',
      text: '#0c1215',
      textSecondary: '#47545c',
      textMuted: '#68767f',
      accent: '#059669',
      accentHover: '#047857',
      accentContrast: '#ffffff',
      ambientA: 'rgba(5,150,105,0.07)',
      ambientB: 'rgba(14,116,144,0.05)',
    },
  },
  {
    id: 'deep-purple',
    name: 'Deep Purple',
    description: 'Nocturnal plum-obsidian base paired with muted amethyst controls.',
    defaultMode: 'dark',
    swatch: '#a78bfa',
    vars: {
      bg: '#09070f',
      bgElevated: '#100c1a',
      surfaceRgb: '18, 14, 29',
      surfaceSolid: '#141020',
      surfaceHover: '#1c172d',
      border: 'rgba(167,139,250,0.14)',
      borderStrong: 'rgba(167,139,250,0.28)',
      text: '#f3f0fa',
      textSecondary: '#aea6c4',
      textMuted: '#79708e',
      accent: '#a78bfa',
      accentHover: '#c4b5fd',
      accentContrast: '#150d26',
      ambientA: 'rgba(167,139,250,0.12)',
      ambientB: 'rgba(99,102,241,0.08)',
    },
  },
  {
    id: 'burgundy',
    name: 'Burgundy',
    description: 'Refined dark espresso-burgundy backdrop with warm rose-garnet highlights.',
    defaultMode: 'dark',
    swatch: '#e15b6d',
    vars: {
      bg: '#0b0708',
      bgElevated: '#140c0e',
      surfaceRgb: '24, 14, 17',
      surfaceSolid: '#180f12',
      surfaceHover: '#221519',
      border: 'rgba(225,91,109,0.15)',
      borderStrong: 'rgba(225,91,109,0.3)',
      text: '#f8eff1',
      textSecondary: '#bfa2a8',
      textMuted: '#896c72',
      accent: '#e15b6d',
      accentHover: '#ee7b8a',
      accentContrast: '#21070b',
      ambientA: 'rgba(225,91,109,0.11)',
      ambientB: 'rgba(136,19,55,0.09)',
    },
  },
  {
    id: 'custom',
    name: 'Custom Accent',
    description: 'Obsidian graphite canvas paired with your exact brand accent colour.',
    defaultMode: 'dark',
    swatch: '#10b981',
    vars: {
      bg: '#070809',
      bgElevated: '#0d1012',
      surfaceRgb: '16, 19, 22',
      surfaceSolid: '#111417',
      surfaceHover: '#171c20',
      border: 'rgba(255,255,255,0.08)',
      borderStrong: 'rgba(255,255,255,0.15)',
      text: '#eef1f3',
      textSecondary: '#a2adb6',
      textMuted: '#6f7b85',
      accent: '#10b981',
      accentHover: '#34d399',
      accentContrast: '#03150e',
      ambientA: 'rgba(16,185,129,0.11)',
      ambientB: 'rgba(15,118,110,0.07)',
    },
  },
];

export interface MorphismSpec {
  id: MorphismId;
  name: string;
  description: string;
}

export const MORPHISMS: MorphismSpec[] = [
  { id: 'glassmorphism', name: 'Glassmorphism', description: 'Crisp blurred optical panes with fine specular borders.' },
  { id: 'liquid-glass', name: 'Liquid Glass', description: 'High-refraction curved sheen over fluid translucent layers.' },
  { id: 'frosted-glass', name: 'Frosted Glass', description: 'Dense matte acid-etched blur with calm contrast.' },
  { id: 'crystal-glass', name: 'Crystal Glass', description: 'Optical-grade sapphire glass with razor-sharp facet highlights.' },
  { id: 'neumorphism', name: 'Neumorphism', description: 'Extruded tactile depth sculpted from the canvas plane.' },
  { id: 'claymorphism', name: 'Clay Surfaces', description: 'Sculpted cushion contours with soft inner sheen.' },
  { id: 'metallic', name: 'Metallic Titanium', description: 'Anodized brushed titanium with directional satin sheen.' },
  { id: 'chrome', name: 'Polished Chrome', description: 'Mirror-grade machined alloy with horizon specular bands.' },
  { id: 'ceramic', name: 'Ceramic Surface', description: 'High-density kiln-fired matte porcelain with diffuse rolloff.' },
  { id: 'translucent', name: 'Translucent Acrylic', description: 'Airy low-opacity acrylic sheets revealing backdrop light.' },
  { id: 'holographic', name: 'Holographic', description: 'Subtle spectral edge refraction across smoked glass.' },
  { id: 'soft-ui', name: 'Soft Dimensional', description: 'Diffused ambient elevation with whisper-quiet boundaries.' },
  { id: 'layered-depth', name: 'Layered Spatial Panels', description: 'Multi-stop stacked shadow tiers for spatial hierarchy.' },
  { id: 'aurora', name: 'Aurora Surfaces', description: 'Atmospheric tinted light sweeping gently across panels.' },
  { id: 'minimal-flat', name: 'Precision Flat', description: 'Zero-shadow structural geometry with crisp hairline rules.' },
];

export const DEFAULT_PREFERENCES: WorkspacePreferences = {
  colorSystem: 'obsidian-emerald',
  themeMode: 'dark',
  customAccent: '#10b981',
  morphism: 'glassmorphism',
  secondaryEffect: 'specular-rim',
  environment: 'void-monolith',
  depthLevel: 'spatial',
  sidebarPosition: 'left',
  sidebarStyle: 'full',
  dashboardLayout: 'balanced',
  panelTransparency: 0.78,
  cornerRadius: 16,
  animationIntensity: 'subtle',
  density: 'spacious',
  typography: 'outfit',
  chatAppearance: 'editorial',
  customInstructions: '',
};

export const MODEL_CATALOG: ModelSpec[] = [
  {
    id: 'ark-native-v1',
    name: 'ARK.VOID Native v1',
    provider: 'Built From Scratch (Local)',
    capability: 'Custom intent router, slash commands, safe math, units, WCAG palettes, workspace memory Q&A',
    tier: 'standard',
    availableByDefault: true,
    summary: 'ARK.VOID’s own custom chatbot engine built from scratch inside your backend with zero third-party company dependency.',
    limitations: 'Deterministic local engine — switch to a cloud or self-hosted model adapter for open-ended prose synthesis.',
  },
  {
    id: 'gemini-helium',
    name: 'Helium Fast',
    provider: 'Gemini Adapter',
    capability: 'Chat, streaming, structured tools, research grounding, planning',
    tier: 'standard',
    availableByDefault: true,
    summary: 'Low-latency cloud adapter behind the provider-independent gateway supporting multimodal chat and structured tool calling.',
    limitations: 'Audio, video, and image synthesis route to dedicated media models.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Flash Lite',
    provider: 'Gemini Adapter',
    capability: 'Rapid summaries, classification, quick drafts',
    tier: 'standard',
    availableByDefault: true,
    summary: 'Ultra-light text model suited for fast workspace routing and short rewrites.',
    limitations: 'Less suited for complex multi-file architecture reasoning.',
  },
  {
    id: 'gpt-6-astra',
    name: 'gpt-6 astra',
    provider: 'OpenAI Adapter',
    capability: 'Next-generation reasoning, systems architecture, coding, and synthesis',
    tier: 'standard',
    availableByDefault: true,
    summary: 'OpenAI adapter slot for gpt-6 astra behind the server-side AI gateway.',
    limitations: 'Requires OPENAI_API_KEY configured in server secrets; returns a clear setup notice until configured.',
  },
  {
    id: 'custom-endpoint',
    name: 'Custom Endpoint',
    provider: 'Self-Hosted HTTP',
    capability: 'Connect your own private OpenAI-compatible inference server',
    tier: 'extended',
    availableByDefault: true,
    summary: 'Server-side connector for private or self-hosted weights via CUSTOM_AI_BASE_URL.',
    limitations: 'Requires CUSTOM_AI_BASE_URL configured on the server.',
  },
  {
    id: 'gemini-4-neon',
    name: 'Neon Reasoning',
    provider: 'Gemini Adapter',
    capability: 'Advanced coding, architecture, STEM synthesis',
    tier: 'extended',
    availableByDefault: false,
    summary: 'High-depth reasoning tier for complex engineering and debugging workflows.',
    limitations: 'Requires a billing-enabled API key in Settings > Secrets.',
  },
  {
    id: 'gemini-4-carbon',
    name: 'Carbon Deep Audit',
    provider: 'Gemini Adapter',
    capability: 'Deep root-cause debugging, security auditing, proofs',
    tier: 'extended',
    availableByDefault: false,
    summary: 'Maximum reasoning depth tier for architectural verification and audits.',
    limitations: 'Requires a billing-enabled API key in Settings > Secrets.',
  },
  {
    id: 'gemini-3.1-flash-lite-image',
    name: 'Flash Image Studio',
    provider: 'Gemini Adapter',
    capability: 'Image generation & editing',
    tier: 'extended',
    availableByDefault: false,
    summary: 'Fast image generation and edit endpoint integrated behind server proxy.',
    limitations: 'Requires a billing-enabled API key; disabled until configured.',
  },
  {
    id: 'gemini-omni-1.2-flash',
    name: 'Omni Video Pipeline',
    provider: 'Gemini Adapter',
    capability: 'Short scene video generation (3s–15s clips)',
    tier: 'extended',
    availableByDefault: false,
    summary: 'Scene-level clip generator designed to feed into the 10-minute ARK.VOID timeline sequencer.',
    limitations: 'Generates individual scenes up to 15s; full 10-min projects require multi-scene sequencing & external billing.',
  },
  {
    id: 'lyria-4',
    name: 'Lyria Audio Composer',
    provider: 'Gemini Adapter',
    capability: 'Full-length music generation (45s–5 min)',
    tier: 'extended',
    availableByDefault: false,
    summary: 'Original song and instrumental stem generator integrated behind the audio studio boundary.',
    limitations: 'Requires a billing-enabled API key; prompt arrangement planning works with Helium Fast.',
  },
];

export const QUICK_PROMPTS = [
  { label: 'Explain quantum computing', prompt: 'Explain quantum computing clearly from first principles with a concise mental model and one practical example.', capability: 'chat' as const },
  { label: 'Create a video about space exploration', prompt: 'Deep-space orbital exploration documentary examining Europa, Titan, and future propulsion.', capability: 'video' as const },
  { label: 'Build a personal finance dashboard', prompt: 'Build a sleek dark personal finance dashboard HTML app with expense categories, monthly net summary, and interactive budget sliders.', capability: 'dev' as const },
  { label: 'Research solid-state batteries 2026', prompt: 'Latest solid-state battery commercialization milestones and leading manufacturers in 2026.', capability: 'research' as const },
  { label: 'Generate an original music concept', prompt: 'Compose an atmospheric ambient-electronic concept track called Meridian Drift with modular synths and bowed cello.', capability: 'audio' as const },
  { label: 'Plan a product launch workflow', prompt: 'Plan a multi-step launch workflow for releasing a developer SaaS product including security review, docs, announcement copy, and rollback checklist.', capability: 'agents' as const },
];

export const SEED_MEMORIES: MemoryItem[] = [
  {
    id: 'mem-design-taste',
    category: 'style',
    scope: 'Global',
    content: 'Prefer obsidian-graphite visual surfaces with restrained emerald accents and concise, direct writing.',
    enabled: true,
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
  },
  {
    id: 'mem-arqon-nexus',
    category: 'project',
    scope: 'ARK.VOID',
    content: 'Building ARK.VOID under Arqon Nexus as a single unified platform covering chat, creative media, dev studio, research, and agents.',
    enabled: true,
    createdAt: '2026-12-20T09:15:00.000Z',
    updatedAt: '2026-12-20T09:15:00.000Z',
  },
  {
    id: 'mem-code-standards',
    category: 'preference',
    scope: 'Development',
    content: 'Use strict TypeScript, modular functional React components, and explicit approval checkpoints before executing generated code.',
    enabled: true,
    createdAt: '2026-12-20T09:30:00.000Z',
    updatedAt: '2026-12-20T09:30:00.000Z',
  },
];

export const SEED_PROJECTS: WorkspaceProject[] = [
  {
    id: 'proj-orbital-film',
    title: 'Terminator Horizon — Short Documentary',
    type: 'video',
    description: 'Four-scene storyboard targeting an 8-minute narrated orbital exploration cut.',
    status: 'active',
    createdAt: '2026-12-19T14:00:00.000Z',
    updatedAt: '2026-12-20T18:20:00.000Z',
    payload: {
      targetMinutes: 8,
      aspectRatio: '16:9',
      scenes: [
        {
          id: 'sc-1',
          title: 'Orbital Sunrise',
          durationSec: 120,
          visualPrompt: 'Dark planetary horizon illuminated by ultra-thin emerald atmospheric scattering.',
          voiceover: 'At four hundred kilometers altitude, every ninety minutes begins with a razor-thin seam of light.',
          transition: 'crossfade',
          audioCue: 'Sub-bass drone fading into bowed cello harmonics',
          status: 'scripted',
        },
        {
          id: 'sc-2',
          title: 'Propulsion Architecture',
          durationSec: 150,
          visualPrompt: 'Minimalist isometric schematic of magnetic plasma thruster chambers.',
          voiceover: 'To push beyond chemical limits, modern spacecraft trade raw thrust for relentless efficiency.',
          transition: 'match-cut',
          audioCue: 'Measured rhythmic pulse at 84 BPM',
          status: 'planned',
        },
      ],
    },
  },
  {
    id: 'proj-finance-app',
    title: 'Capital Ledger Preview',
    type: 'app',
    description: 'Single-file sandboxed HTML dashboard prototype for tracking monthly runway and allocations.',
    status: 'review',
    createdAt: '2026-12-18T10:15:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
    payload: {
      html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  body { margin:0; font-family: system-ui, sans-serif; background:#090b0d; color:#eef1f3; padding:28px; }
  .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(180px,1fr)); gap:14px; margin-top:20px; }
  .card { background:#111518; border:1px solid rgba(255,255,255,0.08); border-radius:12px; padding:18px; }
  .label { font-size:12px; color:#8a96a0; }
  .val { font-size:26px; font-weight:600; margin-top:6px; font-variant-numeric: tabular-nums; }
  .accent { color:#10b981; }
  button { margin-top:20px; background:#10b981; color:#03150e; border:none; border-radius:8px; padding:10px 16px; font-weight:600; cursor:pointer; }
</style>
</head>
<body>
  <h2 style="margin:0">Capital Ledger</h2>
  <p style="color:#8a96a0; margin:6px 0 0">Sandboxed prototype running inside ARK.VOID</p>
  <div class="grid">
    <div class="card"><div class="label">Monthly Revenue</div><div class="val">$48,200</div></div>
    <div class="card"><div class="label">Operating Costs</div><div class="val">$21,950</div></div>
    <div class="card"><div class="label">Net Margin</div><div class="val accent">+$26,250</div></div>
  </div>
  <button onclick="document.querySelector('.accent').textContent='+$28,400'">Simulate +8% Growth</button>
</body>
</html>`,
    },
  },
  {
    id: 'proj-meridian-drift',
    title: 'Meridian Drift — Acoustic Concept',
    type: 'audio',
    description: 'Arrangement brief for a 4-minute ambient-electronic cue with modular synth layers.',
    status: 'draft',
    createdAt: '2026-12-17T16:00:00.000Z',
    updatedAt: '2026-12-19T11:10:00.000Z',
    payload: {
      genre: 'Ambient Electronic',
      mood: 'Focused & Contemplative',
      bpm: 88,
      durationSec: 240,
      instruments: ['Analog Pad', 'Bowed Cello', 'Muted Sub Kick', 'Granular Piano'],
    },
  },
];

export const SEED_CONVERSATIONS: Conversation[] = [
  {
    id: 'conv-architecture',
    title: 'ARK.VOID Platform Blueprint',
    model: 'gemini-helium',
    capability: 'chat',
    preview: 'Core architectural principles for keeping chat, creative, dev, research, and agents inside one unified workspace.',
    messageCount: 2,
    useMemory: true,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:01:00.000Z',
    messages: [
      {
        id: 'msg-1',
        role: 'user',
        content: 'Summarize the core architecture principles for keeping ARK.VOID unified as one intelligent operating environment.',
        createdAt: '2026-12-20T10:00:00.000Z',
      },
      {
        id: 'msg-2',
        role: 'assistant',
        model: 'gemini-helium',
        content: `ARK.VOID maintains cohesion through four architectural boundaries:

1. **Unified Identity & Workspace State** — One navigation shell, one personalisation token system, and one user-scoped memory context shared across chat, creative studios, development, research, and agents.
2. **Server-Side AI Gateway** — All model requests pass through typed Express routes under \`/api/ai/*\`, keeping credentials exclusively on the server and returning honest availability states per capability.
3. **Explicit Execution Boundaries** — Generated applications preview strictly inside sandboxed iframes after user approval, and multi-step agents pause at human-approval checkpoints before consequential actions.
4. **Local-First Continuity with Cloud Sync** — Signed-in accounts sync profiles, preferences, conversations, projects, and memories directly to Firestore with owner-only security rules.`,
        createdAt: '2026-12-20T10:01:00.000Z',
      },
    ],
  },
];
