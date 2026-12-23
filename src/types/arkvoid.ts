export type ScreenId =
  | 'welcome'
  | 'auth'
  | 'dashboard'
  | 'chat'
  | 'creative'
  | 'video'
  | 'audio'
  | 'dev'
  | 'research'
  | 'agents'
  | 'projects'
  | 'knowledge'
  | 'personalisation'
  | 'settings'
  | 'help';

export type CapabilityId =
  | 'chat'
  | 'creative'
  | 'video'
  | 'audio'
  | 'dev'
  | 'research'
  | 'agents';

export type ThemeMode = 'dark' | 'light' | 'auto';
export type SidebarPosition = 'left' | 'right';
export type SidebarStyle = 'full' | 'compact';
export type DashboardLayout = 'balanced' | 'studio' | 'focused';
export type AnimationIntensity = 'full' | 'subtle' | 'reduced';
export type InterfaceDensity = 'compact' | 'comfortable' | 'spacious';
export type TypographyStyle = 'outfit' | 'jakarta' | 'mono';
export type ChatAppearance = 'editorial' | 'structured' | 'minimal';

export type SecondaryEffectId =
  | 'none'
  | 'specular-rim'
  | 'ambient-glow'
  | 'depth-parallax'
  | 'fine-grain';

export type EnvironmentId =
  | 'void-monolith'
  | 'orbital-depth'
  | 'architectural-grid'
  | 'pure-canvas';

export type DepthLevelId = 'flat' | 'balanced' | 'spatial';

export type MorphismId =
  | 'liquid-glass'
  | 'frosted-glass'
  | 'crystal-glass'
  | 'glassmorphism'
  | 'neumorphism'
  | 'claymorphism'
  | 'metallic'
  | 'chrome'
  | 'ceramic'
  | 'translucent'
  | 'holographic'
  | 'soft-ui'
  | 'layered-depth'
  | 'aurora'
  | 'minimal-flat'
  | 'skeuomorphism'
  | 'material'
  | 'floating-3d';

export type ColorSystemId =
  | 'obsidian-emerald'
  | 'obsidian-black'
  | 'graphite'
  | 'midnight-blue'
  | 'cyber-green'
  | 'platinum-silver'
  | 'titanium'
  | 'champagne-gold'
  | 'arctic-white'
  | 'deep-purple'
  | 'burgundy'
  | 'custom';

export interface WorkspacePreferences {
  colorSystem: ColorSystemId;
  themeMode: ThemeMode;
  customAccent: string;
  morphism: MorphismId;
  materialPreset?: string;
  secondaryEffect?: SecondaryEffectId;
  environment?: EnvironmentId;
  depthLevel?: DepthLevelId;
  sidebarPosition: SidebarPosition;
  sidebarStyle: SidebarStyle;
  dashboardLayout: DashboardLayout;
  panelTransparency: number;
  cornerRadius: number;
  animationIntensity: AnimationIntensity;
  density: InterfaceDensity;
  typography: TypographyStyle;
  chatAppearance: ChatAppearance;
  customInstructions: string;
}

export interface Citation {
  title?: string;
  url: string;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl?: string;
  textExcerpt?: string;
}

export type ChatPersona = 'precision' | 'architect' | 'creative' | 'concise';

export interface ToolEventRecord {
  callId: string;
  name: string;
  arguments: Record<string, unknown>;
  ok?: boolean;
  result?: Record<string, unknown>;
  pending?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  provider?: string;
  autoRouted?: boolean;
  routingReason?: string;
  persona?: ChatPersona;
  toolEvents?: ToolEventRecord[];
  usage?: { durationMs: number; toolCalls: number };
  citations?: Citation[];
  attachments?: ChatAttachment[];
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  model: string;
  autoRoute?: boolean;
  capability: CapabilityId;
  preview: string;
  messageCount: number;
  useMemory: boolean;
  toolsEnabled?: boolean;
  persona?: ChatPersona;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export type ProjectType = 'app' | 'video' | 'audio' | 'creative' | 'research' | 'agent' | 'note';
export type ProjectStatus = 'draft' | 'active' | 'review' | 'archived';

export interface WorkspaceProject {
  id: string;
  title: string;
  type: ProjectType;
  description: string;
  status: ProjectStatus;
  payload?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export type MemoryCategory = 'preference' | 'project' | 'style' | 'fact' | 'instruction';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  scope: string;
  content: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ModelSpec {
  id: string;
  name: string;
  provider: string;
  capability: string;
  tier: 'standard' | 'extended';
  availableByDefault: boolean;
  summary: string;
  limitations: string;
}

export interface VideoScene {
  id: string;
  title: string;
  durationSec: number;
  visualPrompt: string;
  voiceover: string;
  transition: 'cut' | 'crossfade' | 'dip-to-black' | 'match-cut';
  audioCue: string;
  status: 'planned' | 'scripted' | 'ready-for-render' | 'rendering' | 'rendered' | 'failed';
  clipJobId?: string;
  clipUrl?: string;
  clipError?: string;
  requiresPaidTier?: boolean;
  resolution?: '360p' | '720p' | '1080p';
}

export type AgentStepStatus =
  | 'planned'
  | 'running'
  | 'awaiting-approval'
  | 'succeeded'
  | 'failed'
  | 'blocked-integration-required'
  | 'skipped'
  | 'pending'
  | 'approved'
  | 'completed';

export interface AgentStep {
  id: string;
  title: string;
  description: string;
  tool: string;
  requiresApproval: boolean;
  status: AgentStepStatus;
  output?: string;
  evidence?: string;
  durationMs?: number;
  executedAt?: string;
}

export interface AgentWorkflow {
  id: string;
  goal: string;
  summary: string;
  steps: AgentStep[];
  createdAt: string;
  updatedAt?: string;
}

export interface MediaJobStatus {
  id: string;
  kind: 'audio' | 'video';
  model: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  progressMessage: string;
  createdAt: number;
  updatedAt: number;
  durationSec: number;
  aspectRatio?: '16:9' | '9:16';
  resolution?: '360p' | '720p' | '1080p';
  outputFormat?: 'mp3' | 'wav';
  mimeType?: string;
  byteLength?: number;
  mediaUrl?: string;
  lyrics?: string;
  error?: string;
  requiresPaidTier?: boolean;
  fileName?: string;
}

export interface DevApplicationPlan {
  title: string;
  summary: string;
  architectureSummary: string;
  dataModel: string[];
  userFlows: string[];
  files: Array<{ name: string; purpose: string }>;
  verificationChecks: string[];
}

export interface ProviderTestResult {
  provider: string;
  ok: boolean;
  status: 'ready' | 'unconfigured' | 'disabled' | 'error';
  message: string;
  latencyMs?: number;
  testedAt: string;
}

export interface ProviderSummary {
  id: string;
  label: string;
  configured: boolean;
  enabled?: boolean;
  isDefault: boolean;
  kind: 'from-scratch-local' | 'cloud-adapter' | 'self-hosted-http';
  description: string;
  requiredEnvVar?: string;
  billingNote?: string;
  requestCount?: number;
  errorCount?: number;
  lastLatencyMs?: number;
  lastTestedAt?: string;
}

export interface ToolDescriptor {
  name: string;
  label: string;
  description: string;
  category: 'math' | 'theme' | 'utility' | 'planning' | 'system';
}

export interface ServerModelEntry {
  id: string;
  name: string;
  provider?: string;
  providerLabel?: string;
  capability: string;
  description?: string;
  status: 'ready' | 'requires-paid-tier' | 'unconfigured';
  tier?: 'standard' | 'extended' | 'native';
  supportsStreaming?: boolean;
  supportsTools?: boolean;
  supportsVision?: boolean;
  supportsJsonSchema?: boolean;
  isLiveMultimodal?: boolean;
  contextWindow?: number | string;
  recommendedFor?: string[];
  billingNote?: string;
  requiredEnvVar?: string;
}

export interface ServerCapabilities {
  aiConfigured: boolean;
  visionConfigured?: boolean;
  configuredCloudCount?: number;
  collaborationReady?: boolean;
  nativeEngineReady?: boolean;
  mediaModels?: {
    music: string;
    musicClip: string;
    video: string;
    image: string;
  };
  providers?: ProviderSummary[];
  tools?: ToolDescriptor[];
  models: ServerModelEntry[];
  firebaseProjectId: string;
  databaseMode: 'firestore';
}
