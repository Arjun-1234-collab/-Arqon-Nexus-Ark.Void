import type { ScreenId } from '../types/arkvoid';

export type UniverseModeId =
  | 'horizon'
  | 'chat'
  | 'video'
  | 'audio'
  | 'dev'
  | 'research'
  | 'agents'
  | 'knowledge'
  | 'creative'
  | 'personalisation'
  | 'settings';

export interface UniverseModeConfig {
  id: UniverseModeId;
  label: string;
  descriptor: string;
  /** Camera position in world units */
  camera: [number, number, number];
  /** Target offset for the core assembly center (moves gently aside when workspace opens) */
  coreOffset: [number, number, number];
  /** Overall scale factor of the central sculpture */
  coreScale: number;
  /** Background dimming factor (0 = full hero brilliance, 1 = whisper ambient behind dense UI) */
  ambientDim: number;
  /** Feature layer intensities (0..1) controlling physical transformations of the sculpture */
  streamIntensity: number;      // Chat: flowing information stream ribbons
  orbitSweep: number;           // Video: moving cinema orbital arcs
  waveAmplitude: number;        // Audio: harmonic standing-wave rings
  precisionLock: number;        // Code: precision geometric wireframe & orthogonal rings
  nodeSpread: number;           // Research: expanded constellation of connected nodes
  pathwayActivity: number;      // Agents: active travelling beacons along checkpoint pathways
  memoryRings: number;          // Memory: persistent phase-locked concentric rings
  crystalOpen: number;          // Creative / Personalisation: expanded crystalline refraction shell
  /** Base rotation speed multiplier */
  rotationSpeed: number;
}

export const UNIVERSE_MODES: Record<UniverseModeId, UniverseModeConfig> = {
  horizon: {
    id: 'horizon',
    label: 'Horizon',
    descriptor: 'Harmonic core equilibrium',
    camera: [0, 0.18, 10.6],
    coreOffset: [0, 0.28, 0],
    coreScale: 0.78,
    ambientDim: 0,
    streamIntensity: 0.65,
    orbitSweep: 0.52,
    waveAmplitude: 0.28,
    precisionLock: 0.35,
    nodeSpread: 0.42,
    pathwayActivity: 0.48,
    memoryRings: 0.55,
    crystalOpen: 0.38,
    rotationSpeed: 1.0,
  },
  chat: {
    id: 'chat',
    label: 'Chat',
    descriptor: 'Flowing information stream',
    camera: [0.35, 0.1, 10.8],
    coreOffset: [0, 0.15, -1.2],
    coreScale: 0.88,
    ambientDim: 0.58,
    streamIntensity: 1.0,
    orbitSweep: 0.32,
    waveAmplitude: 0.35,
    precisionLock: 0.18,
    nodeSpread: 0.25,
    pathwayActivity: 0.62,
    memoryRings: 0.48,
    crystalOpen: 0.32,
    rotationSpeed: 1.35,
  },
  video: {
    id: 'video',
    label: 'Video',
    descriptor: 'Moving visual orbit',
    camera: [1.1, 0.55, 11.0],
    coreOffset: [0.4, 0.18, -1.1],
    coreScale: 0.86,
    ambientDim: 0.58,
    streamIntensity: 0.42,
    orbitSweep: 1.0,
    waveAmplitude: 0.22,
    precisionLock: 0.35,
    nodeSpread: 0.3,
    pathwayActivity: 0.52,
    memoryRings: 0.4,
    crystalOpen: 0.52,
    rotationSpeed: 1.15,
  },
  audio: {
    id: 'audio',
    label: 'Music',
    descriptor: 'Animated wave structures',
    camera: [0, 0.45, 10.6],
    coreOffset: [0, 0.16, -1.0],
    coreScale: 0.86,
    ambientDim: 0.56,
    streamIntensity: 0.45,
    orbitSweep: 0.38,
    waveAmplitude: 1.0,
    precisionLock: 0.1,
    nodeSpread: 0.22,
    pathwayActivity: 0.35,
    memoryRings: 0.68,
    crystalOpen: 0.44,
    rotationSpeed: 0.92,
  },
  dev: {
    id: 'dev',
    label: 'Code',
    descriptor: 'Precision geometric elements',
    camera: [-0.9, 0.35, 10.8],
    coreOffset: [0.35, 0.12, -1.2],
    coreScale: 0.84,
    ambientDim: 0.62,
    streamIntensity: 0.28,
    orbitSweep: 0.34,
    waveAmplitude: 0.08,
    precisionLock: 1.0,
    nodeSpread: 0.5,
    pathwayActivity: 0.72,
    memoryRings: 0.45,
    crystalOpen: 0.22,
    rotationSpeed: 0.68,
  },
  research: {
    id: 'research',
    label: 'Research',
    descriptor: 'Connected knowledge nodes',
    camera: [0.4, 0.65, 11.2],
    coreOffset: [0, 0.18, -1.1],
    coreScale: 0.88,
    ambientDim: 0.58,
    streamIntensity: 0.55,
    orbitSweep: 0.46,
    waveAmplitude: 0.18,
    precisionLock: 0.42,
    nodeSpread: 1.0,
    pathwayActivity: 0.65,
    memoryRings: 0.62,
    crystalOpen: 0.36,
    rotationSpeed: 0.78,
  },
  agents: {
    id: 'agents',
    label: 'Agents',
    descriptor: 'Moving autonomous pathways',
    camera: [-0.65, 0.55, 11.0],
    coreOffset: [-0.2, 0.14, -1.15],
    coreScale: 0.86,
    ambientDim: 0.6,
    streamIntensity: 0.68,
    orbitSweep: 0.72,
    waveAmplitude: 0.2,
    precisionLock: 0.52,
    nodeSpread: 0.78,
    pathwayActivity: 1.0,
    memoryRings: 0.52,
    crystalOpen: 0.3,
    rotationSpeed: 1.45,
  },
  knowledge: {
    id: 'knowledge',
    label: 'Memory',
    descriptor: 'Persistent interconnected rings',
    camera: [0, 0.75, 10.8],
    coreOffset: [0, 0.12, -1.0],
    coreScale: 0.85,
    ambientDim: 0.58,
    streamIntensity: 0.35,
    orbitSweep: 0.45,
    waveAmplitude: 0.2,
    precisionLock: 0.3,
    nodeSpread: 0.65,
    pathwayActivity: 0.4,
    memoryRings: 1.0,
    crystalOpen: 0.42,
    rotationSpeed: 0.55,
  },
  creative: {
    id: 'creative',
    label: 'Create',
    descriptor: 'Refractive crystal field',
    camera: [0.8, 0.2, 10.6],
    coreOffset: [0.3, 0.18, -0.95],
    coreScale: 0.88,
    ambientDim: 0.52,
    streamIntensity: 0.7,
    orbitSweep: 0.68,
    waveAmplitude: 0.58,
    precisionLock: 0.22,
    nodeSpread: 0.48,
    pathwayActivity: 0.52,
    memoryRings: 0.48,
    crystalOpen: 1.0,
    rotationSpeed: 1.05,
  },
  personalisation: {
    id: 'personalisation',
    label: 'Materials',
    descriptor: 'Calibrated optical reflections',
    camera: [-1.1, 0.25, 10.2],
    coreOffset: [-0.35, 0.12, -0.6],
    coreScale: 0.84,
    ambientDim: 0.48,
    streamIntensity: 0.55,
    orbitSweep: 0.6,
    waveAmplitude: 0.34,
    precisionLock: 0.48,
    nodeSpread: 0.42,
    pathwayActivity: 0.42,
    memoryRings: 0.65,
    crystalOpen: 0.92,
    rotationSpeed: 0.85,
  },
  settings: {
    id: 'settings',
    label: 'System',
    descriptor: 'Calm structural equilibrium',
    camera: [0, 0.2, 11.2],
    coreOffset: [0, 0.12, -1.4],
    coreScale: 0.8,
    ambientDim: 0.66,
    streamIntensity: 0.25,
    orbitSweep: 0.25,
    waveAmplitude: 0.1,
    precisionLock: 0.4,
    nodeSpread: 0.28,
    pathwayActivity: 0.24,
    memoryRings: 0.5,
    crystalOpen: 0.28,
    rotationSpeed: 0.42,
  },
};

export function screenToUniverseMode(screen: ScreenId): UniverseModeId {
  switch (screen) {
    case 'welcome':
    case 'dashboard':
      return 'horizon';
    case 'chat':
      return 'chat';
    case 'video':
      return 'video';
    case 'audio':
      return 'audio';
    case 'dev':
      return 'dev';
    case 'research':
      return 'research';
    case 'agents':
      return 'agents';
    case 'knowledge':
    case 'projects':
      return 'knowledge';
    case 'creative':
      return 'creative';
    case 'personalisation':
      return 'personalisation';
    case 'auth':
    case 'settings':
    case 'help':
    default:
      return 'settings';
  }
}

export interface OrbitalCapabilityAnchor {
  id: ScreenId;
  index: string;
  label: string;
  sublabel: string;
  mode: UniverseModeId;
  /** Desktop orbital position around the central core (% of stage width/height) */
  position: { left: string; top: string; align: 'left' | 'right' };
}

/**
 * Spatial capability anchors suspended in negative space around the living
 * intelligence core. Hovering any anchor morphs the 3D core live; clicking
 * transforms the entire environment into that workspace.
 */
export const ORBITAL_ANCHORS: OrbitalCapabilityAnchor[] = [
  {
    id: 'chat',
    index: '01',
    label: 'Chat',
    sublabel: 'Information stream',
    mode: 'chat',
    position: { left: '5%', top: '24%', align: 'left' },
  },
  {
    id: 'creative',
    index: '02',
    label: 'Create',
    sublabel: 'Visual refraction',
    mode: 'creative',
    position: { left: '4%', top: '41%', align: 'left' },
  },
  {
    id: 'video',
    index: '03',
    label: 'Video',
    sublabel: 'Visual orbit',
    mode: 'video',
    position: { left: '5%', top: '58%', align: 'left' },
  },
  {
    id: 'audio',
    index: '04',
    label: 'Music',
    sublabel: 'Wave structures',
    mode: 'audio',
    position: { left: '9%', top: '73%', align: 'left' },
  },
  {
    id: 'dev',
    index: '05',
    label: 'Code',
    sublabel: 'Precision geometry',
    mode: 'dev',
    position: { left: '80%', top: '24%', align: 'right' },
  },
  {
    id: 'research',
    index: '06',
    label: 'Research',
    sublabel: 'Connected nodes',
    mode: 'research',
    position: { left: '81%', top: '41%', align: 'right' },
  },
  {
    id: 'agents',
    index: '07',
    label: 'Agents',
    sublabel: 'Moving pathways',
    mode: 'agents',
    position: { left: '80%', top: '58%', align: 'right' },
  },
  {
    id: 'knowledge',
    index: '08',
    label: 'Memory',
    sublabel: 'Persistent rings',
    mode: 'knowledge',
    position: { left: '76%', top: '73%', align: 'right' },
  },
];
