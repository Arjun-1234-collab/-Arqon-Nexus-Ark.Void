import { isValidHexColor, hexToRgba, generateAccentRamp } from './tokens.ts';
import type { MorphismId } from '../types/arkvoid.ts';

export type SphereId = 'environment' | 'interface';

export type LiquidShapeId =
  | 'blob'
  | 'sphere'
  | 'multi-lobed'
  | 'sculptural'
  | 'facet'
  | 'cellular'
  | 'nebula'
  | 'toroid'
  | 'asymmetric'
  | 'procedural';

export type CosmicThemeId = 'cosmic-nebula' | 'holo-prism' | 'deep-void' | 'aurora-field';

export type EnvMaterialId =
  | 'liquid-glass'
  | 'frosted-glass'
  | 'smoked-glass'
  | 'crystal'
  | 'titanium'
  | 'chrome'
  | 'ceramic'
  | 'acrylic'
  | 'holographic'
  | 'iridescent'
  | 'organic';

export type InteractionModeId = 'attract' | 'repel' | 'ripple' | 'elastic' | 'off';

export type OrbitalStyleId = 'classic' | 'hyperbolic' | 'crystalline' | 'minimal';

export type UiPanelMaterialId =
  | 'glass'
  | 'liquid-glass'
  | 'crystal'
  | 'frosted'
  | 'holographic'
  | 'chrome'
  | 'titanium'
  | 'ceramic'
  | 'flat';

export interface EnvironmentEngineState {
  // 01 Shape & Liquid Geometry Laboratory
  liquidShape: LiquidShapeId;
  liquidDeformation: number; // 0..2
  fluidSpeed: number; // 0.2..2.5
  liquidSmoothness: number; // 0.2..1
  lobeCount: number; // 2..8
  lobeIntensity: number; // 0..1.5
  surfaceIrregularity: number; // 0..1
  symmetry: number; // 0..1
  morphIntensity: number; // 0..2
  // 25 Size & Position Laboratory
  blobScale: number; // 0.4..1.8
  blobWidth: number; // 0.6..1.6
  blobHeight: number; // 0.6..1.6
  blobDepth: number; // 0.6..1.6
  blobOffsetX: number; // -2.5..2.5
  blobOffsetY: number; // -1.8..1.8
  blobRotationSpeed: number; // 0..2.2
  // 26 Interaction Laboratory
  interactionMode: InteractionModeId;
  interactionIntensity: number; // 0..1.5
  dragOrbitEnabled: boolean;
  scrollReactive: boolean;
  // 02 Cosmic Atmosphere
  cosmicTheme: CosmicThemeId;
  nebulaDensity: number; // 0..1
  starDistribution: number; // 0..1
  cosmicDepth: number; // 0.3..1.5
  // 03 Holographic Prism
  spectrumIntensity: number; // 0..1
  refractionIntensity: number; // 0..1
  iridescence: number; // 0..1
  // 04 Glass Laboratory
  glassTransparency: number; // 0..1
  frostedIntensity: number; // 0..1
  reflectionStrength: number; // 0..1.5
  // 05 Material Studio
  materialPreset: EnvMaterialId;
  roughness: number; // 0..1
  metalness: number; // 0..1
  emissionStrength: number; // 0..2
  // 06 Lighting Studio
  lightAzimuth: number; // -180..180
  lightIntensity: number; // 0.3..2
  ambientIllumination: number; // 0.2..1.8
  // 07 Particle Universe
  particleQuantity: number; // 0..1
  particleSpeed: number; // 0..2
  particleSize: number; // 0.4..2.2
  // 08 Orbital Designer
  ringCount: number; // 1..6
  orbitalSpeed: number; // 0..2.5
  orbitalGeometry: OrbitalStyleId;
  // 09 Spatial Depth (env)
  backgroundDepth: number; // 0.3..1.8
  perspectiveIntensity: number; // 0.5..1.6
  fogDensity: number; // 0..1
  gridVisible: boolean;
  gridDensity: number; // 0.2..2.0
  gridOpacity: number; // 0..1
  parallaxStrength: number; // 0..1.5
  // 07b Spatial Particle Links
  particleLinks: boolean;
  // 10 Colour Universe
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  // 18 Ambient Effects
  lightRays: number; // 0..1
  floatingDust: number; // 0..1
  atmosphericGlow: number; // 0..1
  waveIntensity: number; // 0..1.5
  waveSpeed: number; // 0..2.5
  bgAnimIntensity: number; // 0..1.5
  // 19 Camera Studio
  cameraFov: number; // 28..62
  cameraMovement: number; // 0..1.5
  cameraElevation: number; // -0.6..1.2
  // 20 Reflection Laboratory
  reflectionIntensity: number; // 0..2
  reflectionSharpness: number; // 0..1
  envReflectionBoost: number; // 0.3..2
}

export interface InterfaceEngineState {
  // 04/15 Panel Studio
  panelMaterial: UiPanelMaterialId;
  panelTransparency: number; // 0.35..0.98
  panelBlurPx: number; // 0..36
  panelDepth: number; // 0..1.5
  panelRadius: number; // 4..28
  panelReflection: number; // 0..1
  // 11 Navigation Designer
  navPosition: 'bottom' | 'top' | 'left';
  navStyle: 'floating-pill' | 'translucent-bar' | 'minimal-rail';
  navAnimation: 'glide' | 'spring' | 'instant';
  // 12 Typography Studio
  fontFamily: 'outfit' | 'jakarta' | 'mono';
  fontWeight: 400 | 500 | 600;
  letterSpacingEm: number; // -0.04..0.12
  // 13 Button Laboratory
  buttonGeometry: 'pill' | 'rounded' | 'sharp';
  buttonMaterial: 'glass' | 'solid' | 'outline' | 'holographic';
  buttonHoverEffect: 'lift' | 'glow' | 'press';
  // 14 Input Designer
  composerStyle: 'floating-glass' | 'translucent-well' | 'hairline';
  composerTransparency: number; // 0.4..1
  composerFocusAnimation: 'glow' | 'expand' | 'ring';
  // 16 Animation Laboratory
  transitionSpeed: number; // 0.4..2
  motionIntensity: 'full' | 'subtle' | 'reduced';
  animationStyle: 'fluid' | 'crisp' | 'magnetic';
  // 17 Cursor Universe
  cursorStyle: 'default' | 'orb' | 'crosshair';
  cursorHoverResponse: number; // 0..1
  cursorTrailEnabled: boolean;
  // 21 Workspace Designer
  workspaceWidth: 'narrow' | 'balanced' | 'wide' | 'full';
  contentAlign: 'center' | 'left';
  sidebarBehavior: 'auto' | 'compact' | 'expanded';
  // 22 Sound Environment
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  soundProfile: 'crystalline' | 'minimal' | 'warm';
  // 23 Accessibility Studio
  textScale: number; // 0.85..1.3
  highContrast: boolean;
  reducedMotion: boolean;
}

export interface InfinityEngineState {
  activePresetId: string;
  environment: EnvironmentEngineState;
  interface: InterfaceEngineState;
}

export interface InfinityPreset {
  id: string;
  name: string;
  tagline: string;
  description: string;
  builtIn: boolean;
  basePresetId?: string;
  swatchA: string;
  swatchB: string;
  swatchAccent: string;
  environment: EnvironmentEngineState;
  interface: InterfaceEngineState;
  updatedAt: string;
}

export interface InfinitySystemDescriptor {
  id: string;
  number: string;
  sphere: SphereId;
  label: string;
  shortLabel: string;
  summary: string;
}

export const INFINITY_SYSTEMS: InfinitySystemDescriptor[] = [
  // Sphere 01 — Environment Engine (15 systems)
  { id: 'liquid-geometry', number: '01', sphere: 'environment', label: 'Shape Laboratory', shortLabel: 'Shape Lab', summary: '10 3D shape families, lobes, irregularity, symmetry, morphing, and fluid speed.' },
  { id: 'size-position', number: '25', sphere: 'environment', label: 'Size & Position Lab', shortLabel: 'Transform', summary: 'Overall scale, width/height/depth proportions, X/Y offset, and rotation speed.' },
  { id: 'interaction-lab', number: '26', sphere: 'environment', label: 'Interaction Lab', shortLabel: 'Interact', summary: 'Cursor attraction, repulsion, 3D surface ripples, elastic physics, drag-orbit, and scroll.' },
  { id: 'cosmic-atmosphere', number: '02', sphere: 'environment', label: 'Cosmic Atmosphere', shortLabel: 'Nebula', summary: 'Cosmic theme, nebula density, starfield, and void depth.' },
  { id: 'holographic-prism', number: '03', sphere: 'environment', label: 'Holographic Prism', shortLabel: 'Prism', summary: 'Spectral dispersion, refraction intensity, and iridescence.' },
  { id: 'glass-lab', number: '04', sphere: 'environment', label: 'Glass Laboratory', shortLabel: 'Glass', summary: 'Optical transparency, frosted diffusion, and specular sheen.' },
  { id: 'material-studio', number: '05', sphere: 'environment', label: 'Material Studio', shortLabel: 'Material', summary: '11 PBR physical materials plus roughness, metalness, and emission.' },
  { id: 'lighting-studio', number: '06', sphere: 'environment', label: 'Lighting Studio', shortLabel: 'Lighting', summary: 'Key light angle, intensity, and ambient illumination.' },
  { id: 'particle-universe', number: '07', sphere: 'environment', label: 'Particle Universe', shortLabel: 'Particles', summary: 'Star/particle density, drift speed, and optical scale.' },
  { id: 'orbital-designer', number: '08', sphere: 'environment', label: 'Orbital Designer', shortLabel: 'Orbits', summary: 'Ring count, orbital speed, and geometric topology.' },
  { id: 'spatial-depth', number: '09', sphere: 'environment', label: 'Spatial Depth', shortLabel: 'Depth', summary: 'Background recession, atmospheric fog, perspective grid, and parallax.' },
  { id: 'colour-universe', number: '10', sphere: 'environment', label: 'Colour Universe', shortLabel: 'Colour', summary: 'Primary, secondary, and accent chromatic harmony.' },
  { id: 'ambient-effects', number: '18', sphere: 'environment', label: 'Ambient Effects', shortLabel: 'Atmosphere', summary: 'Volumetric light rays, floating dust, waves, and atmospheric glow.' },
  { id: 'camera-studio', number: '19', sphere: 'environment', label: 'Camera Studio', shortLabel: 'Camera', summary: 'Field of view, tab motion choreography, and viewing angle.' },
  { id: 'reflection-lab', number: '20', sphere: 'environment', label: 'Reflection Laboratory', shortLabel: 'Reflections', summary: 'Reflection intensity, specular sharpness, and studio environment.' },

  // Sphere 02 — Interface Engine (11 systems)
  { id: 'navigation-designer', number: '11', sphere: 'interface', label: 'Navigation Designer', shortLabel: 'Navigation', summary: 'Dock positioning, floating style, and switch animation.' },
  { id: 'typography-studio', number: '12', sphere: 'interface', label: 'Typography Studio', shortLabel: 'Type', summary: 'Font family, display weight, and letter spacing.' },
  { id: 'button-lab', number: '13', sphere: 'interface', label: 'Button Laboratory', shortLabel: 'Buttons', summary: 'Button geometry, surface finish, and hover physics.' },
  { id: 'input-designer', number: '14', sphere: 'interface', label: 'Input Designer', shortLabel: 'Inputs', summary: 'Composer appearance, transparency, and focus animation.' },
  { id: 'panel-studio', number: '15', sphere: 'interface', label: 'Panel Studio', shortLabel: 'Panels', summary: 'Surface material, depth, opacity, blur, radius, and highlights.' },
  { id: 'animation-lab', number: '16', sphere: 'interface', label: 'Animation Laboratory', shortLabel: 'Motion', summary: 'Transition speed, motion intensity, and easing signature.' },
  { id: 'cursor-universe', number: '17', sphere: 'interface', label: 'Cursor Universe', shortLabel: 'Cursor', summary: 'Reticle style, hover responsiveness, and particle trail.' },
  { id: 'workspace-designer', number: '21', sphere: 'interface', label: 'Workspace Designer', shortLabel: 'Workspace', summary: 'Content width, alignment, and sidebar behaviour.' },
  { id: 'sound-environment', number: '22', sphere: 'interface', label: 'Sound Environment', shortLabel: 'Sound', summary: 'Synthesized Web Audio UI cues, volume, and acoustic profile.' },
  { id: 'accessibility-studio', number: '23', sphere: 'interface', label: 'Accessibility Studio', shortLabel: 'Access', summary: 'Text scaling, high-contrast surfaces, and reduced motion.' },
  { id: 'preset-lab', number: '24', sphere: 'interface', label: 'Personal Preset Laboratory', shortLabel: 'Presets', summary: 'Save, preview, duplicate, rename, delete, and import/export JSON themes.' },
];

export const DEFAULT_ENV_STATE: EnvironmentEngineState = {
  liquidShape: 'blob',
  liquidDeformation: 1.0,
  fluidSpeed: 1.0,
  liquidSmoothness: 0.78,
  lobeCount: 4,
  lobeIntensity: 0.55,
  surfaceIrregularity: 0.32,
  symmetry: 0.65,
  morphIntensity: 1.0,
  blobScale: 1.0,
  blobWidth: 1.0,
  blobHeight: 1.0,
  blobDepth: 1.0,
  blobOffsetX: 0,
  blobOffsetY: 0,
  blobRotationSpeed: 1.0,
  interactionMode: 'attract',
  interactionIntensity: 1.0,
  dragOrbitEnabled: true,
  scrollReactive: true,
  cosmicTheme: 'cosmic-nebula',
  nebulaDensity: 0.72,
  starDistribution: 0.76,
  cosmicDepth: 1.0,
  spectrumIntensity: 0.42,
  refractionIntensity: 0.56,
  iridescence: 0.36,
  glassTransparency: 0.68,
  frostedIntensity: 0.25,
  reflectionStrength: 1.12,
  materialPreset: 'smoked-glass',
  roughness: 0.12,
  metalness: 0.36,
  emissionStrength: 1.0,
  lightAzimuth: 38,
  lightIntensity: 1.25,
  ambientIllumination: 0.92,
  particleQuantity: 0.72,
  particleSpeed: 0.85,
  particleSize: 1.05,
  ringCount: 4,
  orbitalSpeed: 1.0,
  orbitalGeometry: 'classic',
  backgroundDepth: 1.0,
  perspectiveIntensity: 1.0,
  fogDensity: 0.42,
  gridVisible: false,
  gridDensity: 1.0,
  gridOpacity: 0.35,
  parallaxStrength: 1.0,
  particleLinks: false,
  primaryColor: '#0e1b2f',
  secondaryColor: '#2d1c4d',
  accentColor: '#10b981',
  lightRays: 0.55,
  floatingDust: 0.68,
  atmosphericGlow: 0.74,
  waveIntensity: 0.45,
  waveSpeed: 0.85,
  bgAnimIntensity: 1.0,
  cameraFov: 38,
  cameraMovement: 1.0,
  cameraElevation: 0.18,
  reflectionIntensity: 1.2,
  reflectionSharpness: 0.78,
  envReflectionBoost: 1.25,
};

export const DEFAULT_UI_STATE: InterfaceEngineState = {
  panelMaterial: 'liquid-glass',
  panelTransparency: 0.76,
  panelBlurPx: 22,
  panelDepth: 1.0,
  panelRadius: 18,
  panelReflection: 0.72,
  navPosition: 'bottom',
  navStyle: 'floating-pill',
  navAnimation: 'glide',
  fontFamily: 'outfit',
  fontWeight: 500,
  letterSpacingEm: -0.01,
  buttonGeometry: 'pill',
  buttonMaterial: 'glass',
  buttonHoverEffect: 'glow',
  composerStyle: 'floating-glass',
  composerTransparency: 0.82,
  composerFocusAnimation: 'glow',
  transitionSpeed: 1.0,
  motionIntensity: 'full',
  animationStyle: 'fluid',
  cursorStyle: 'default',
  cursorHoverResponse: 0.65,
  cursorTrailEnabled: false,
  workspaceWidth: 'wide',
  contentAlign: 'center',
  sidebarBehavior: 'auto',
  soundEnabled: false,
  soundVolume: 0.25,
  soundProfile: 'crystalline',
  textScale: 1.0,
  highContrast: false,
  reducedMotion: false,
};

export const BUILT_IN_INFINITY_PRESETS: InfinityPreset[] = [
  {
    id: 'cosmic-nebula',
    name: 'Cosmic Nebula',
    tagline: 'Deep Space Atmosphere',
    description: 'Dimensional indigo-emerald nebula clouds, crisp parallax starfield, smoked optical glass, and cinematic rim illumination.',
    builtIn: true,
    swatchA: '#0b192f',
    swatchB: '#3b1f61',
    swatchAccent: '#10b981',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: { ...DEFAULT_ENV_STATE },
    interface: { ...DEFAULT_UI_STATE },
  },
  {
    id: 'holo-prism',
    name: 'Holo Prism',
    tagline: 'Spectral Refraction',
    description: 'Iridescent thin-film dispersion, faceted prism shards, luminous cyan-violet caustics, and holographic glass UI planes.',
    builtIn: true,
    swatchA: '#1d2b57',
    swatchB: '#5d2b7a',
    swatchAccent: '#38bdf8',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'facet',
      liquidDeformation: 1.15,
      fluidSpeed: 1.25,
      cosmicTheme: 'holo-prism',
      nebulaDensity: 0.62,
      starDistribution: 0.82,
      spectrumIntensity: 0.96,
      refractionIntensity: 0.94,
      iridescence: 1.0,
      glassTransparency: 0.84,
      frostedIntensity: 0.12,
      reflectionStrength: 1.4,
      materialPreset: 'crystal',
      roughness: 0.05,
      metalness: 0.42,
      lightAzimuth: -48,
      lightIntensity: 1.55,
      ambientIllumination: 1.08,
      particleQuantity: 0.88,
      particleSpeed: 1.15,
      ringCount: 5,
      orbitalSpeed: 1.28,
      orbitalGeometry: 'crystalline',
      primaryColor: '#13244a',
      secondaryColor: '#4c1d73',
      accentColor: '#38bdf8',
      lightRays: 0.82,
      floatingDust: 0.82,
      atmosphericGlow: 0.9,
      reflectionIntensity: 1.65,
      reflectionSharpness: 0.92,
      envReflectionBoost: 1.6,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'holographic',
      panelTransparency: 0.68,
      panelBlurPx: 26,
      panelDepth: 1.22,
      panelRadius: 20,
      panelReflection: 0.94,
      buttonMaterial: 'holographic',
      buttonHoverEffect: 'glow',
      composerStyle: 'floating-glass',
      composerFocusAnimation: 'glow',
    },
  },
  {
    id: 'obsidian-glass',
    name: 'Obsidian Glass',
    tagline: 'Architectural Silence',
    description: 'Deep volcanic onyx chambers with razor-sharp emerald caustic edges and disciplined smoked glass interfaces.',
    builtIn: true,
    swatchA: '#080b0e',
    swatchB: '#122620',
    swatchAccent: '#10b981',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'sphere',
      liquidDeformation: 0.62,
      fluidSpeed: 0.65,
      cosmicTheme: 'deep-void',
      nebulaDensity: 0.28,
      starDistribution: 0.45,
      spectrumIntensity: 0.14,
      refractionIntensity: 0.42,
      iridescence: 0.12,
      glassTransparency: 0.72,
      frostedIntensity: 0.18,
      materialPreset: 'smoked-glass',
      roughness: 0.08,
      metalness: 0.24,
      lightIntensity: 1.15,
      ambientIllumination: 0.72,
      particleQuantity: 0.42,
      ringCount: 3,
      orbitalSpeed: 0.72,
      orbitalGeometry: 'minimal',
      primaryColor: '#05080b',
      secondaryColor: '#0d221c',
      accentColor: '#10b981',
      lightRays: 0.35,
      atmosphericGlow: 0.48,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'glass',
      panelTransparency: 0.8,
      panelBlurPx: 18,
      panelDepth: 0.9,
      panelRadius: 14,
      panelReflection: 0.56,
      buttonGeometry: 'rounded',
    },
  },
  {
    id: 'liquid-titanium',
    name: 'Liquid Titanium',
    tagline: 'Aerospace Metallurgy',
    description: 'Flowing satin-brushed titanium geometry illuminated by warm tungsten key light and cool slate studio reflections.',
    builtIn: true,
    swatchA: '#1c232b',
    swatchB: '#38434f',
    swatchAccent: '#d4af6a',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'toroid',
      liquidDeformation: 1.32,
      fluidSpeed: 0.92,
      cosmicTheme: 'deep-void',
      nebulaDensity: 0.22,
      starDistribution: 0.34,
      spectrumIntensity: 0.1,
      refractionIntensity: 0.18,
      iridescence: 0.08,
      glassTransparency: 0.22,
      frostedIntensity: 0.4,
      materialPreset: 'titanium',
      roughness: 0.28,
      metalness: 0.96,
      lightAzimuth: 62,
      lightIntensity: 1.5,
      ambientIllumination: 0.86,
      particleQuantity: 0.36,
      ringCount: 4,
      orbitalSpeed: 0.84,
      orbitalGeometry: 'hyperbolic',
      primaryColor: '#14191f',
      secondaryColor: '#2d3640',
      accentColor: '#d4af6a',
      lightRays: 0.28,
      atmosphericGlow: 0.36,
      reflectionIntensity: 1.48,
      reflectionSharpness: 0.65,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'titanium',
      panelTransparency: 0.9,
      panelBlurPx: 10,
      panelDepth: 1.1,
      panelRadius: 12,
      panelReflection: 0.68,
      fontFamily: 'jakarta',
      buttonGeometry: 'rounded',
      buttonMaterial: 'solid',
    },
  },
  {
    id: 'deep-space',
    name: 'Deep Space',
    tagline: 'Infinite Starfield',
    description: 'Expansive obsidian cosmos teeming with multi-depth drifting stars, faint cerulean haze, and weightless orbital rings.',
    builtIn: true,
    swatchA: '#040712',
    swatchB: '#122146',
    swatchAccent: '#60a5fa',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'sphere',
      liquidDeformation: 0.85,
      fluidSpeed: 0.72,
      cosmicTheme: 'deep-void',
      nebulaDensity: 0.56,
      starDistribution: 1.0,
      cosmicDepth: 1.45,
      spectrumIntensity: 0.26,
      refractionIntensity: 0.38,
      iridescence: 0.22,
      materialPreset: 'smoked-glass',
      roughness: 0.1,
      metalness: 0.48,
      particleQuantity: 1.0,
      particleSpeed: 0.62,
      particleSize: 1.25,
      ringCount: 6,
      orbitalSpeed: 0.68,
      orbitalGeometry: 'classic',
      primaryColor: '#040712',
      secondaryColor: '#0e1f45',
      accentColor: '#60a5fa',
      lightRays: 0.45,
      floatingDust: 0.92,
      atmosphericGlow: 0.64,
      cameraFov: 44,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'frosted',
      panelTransparency: 0.74,
      panelBlurPx: 26,
      panelDepth: 1.08,
      panelRadius: 16,
      buttonMaterial: 'outline',
    },
  },
  {
    id: 'aurora-crystal',
    name: 'Aurora Crystal',
    tagline: 'Polar Light Field',
    description: 'Sweeping teal-jade and violet aurora ribbons refracting through high-index crystal facets with floating dust.',
    builtIn: true,
    swatchA: '#0a2b2b',
    swatchB: '#281f5c',
    swatchAccent: '#2dd4bf',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'blob',
      liquidDeformation: 1.38,
      fluidSpeed: 1.35,
      cosmicTheme: 'aurora-field',
      nebulaDensity: 0.92,
      starDistribution: 0.68,
      spectrumIntensity: 0.74,
      refractionIntensity: 0.86,
      iridescence: 0.82,
      glassTransparency: 0.88,
      frostedIntensity: 0.16,
      materialPreset: 'crystal',
      roughness: 0.06,
      metalness: 0.2,
      particleQuantity: 0.84,
      particleSpeed: 1.2,
      ringCount: 5,
      orbitalSpeed: 1.15,
      orbitalGeometry: 'hyperbolic',
      primaryColor: '#072a28',
      secondaryColor: '#2c1c63',
      accentColor: '#2dd4bf',
      lightRays: 0.88,
      floatingDust: 0.86,
      atmosphericGlow: 0.96,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'crystal',
      panelTransparency: 0.66,
      panelBlurPx: 28,
      panelDepth: 1.28,
      panelRadius: 22,
      panelReflection: 0.88,
      buttonMaterial: 'glass',
      buttonHoverEffect: 'glow',
    },
  },
  {
    id: 'quantum-chrome',
    name: 'Quantum Chrome',
    tagline: 'Mirror Specular Field',
    description: 'Mirror-grade machined chrome ribbons catching razor horizon reflections with precision geometric edges.',
    builtIn: true,
    swatchA: '#1c222a',
    swatchB: '#4e5968',
    swatchAccent: '#a78bfa',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'blob',
      liquidDeformation: 1.08,
      fluidSpeed: 1.12,
      cosmicTheme: 'holo-prism',
      nebulaDensity: 0.35,
      starDistribution: 0.58,
      spectrumIntensity: 0.48,
      refractionIntensity: 0.35,
      iridescence: 0.44,
      glassTransparency: 0.18,
      frostedIntensity: 0.04,
      reflectionStrength: 1.5,
      materialPreset: 'chrome',
      roughness: 0.04,
      metalness: 1.0,
      lightAzimuth: -25,
      lightIntensity: 1.75,
      ambientIllumination: 0.98,
      particleQuantity: 0.54,
      ringCount: 5,
      orbitalSpeed: 1.42,
      orbitalGeometry: 'crystalline',
      primaryColor: '#10151c',
      secondaryColor: '#2c2248',
      accentColor: '#a78bfa',
      lightRays: 0.64,
      atmosphericGlow: 0.62,
      reflectionIntensity: 1.9,
      reflectionSharpness: 0.98,
      envReflectionBoost: 1.85,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'chrome',
      panelTransparency: 0.88,
      panelBlurPx: 14,
      panelDepth: 1.32,
      panelRadius: 16,
      panelReflection: 1.0,
      fontFamily: 'mono',
      buttonGeometry: 'sharp',
      buttonMaterial: 'holographic',
      buttonHoverEffect: 'lift',
    },
  },
  {
    id: 'quantum-grid',
    name: 'Quantum Grid',
    tagline: 'Perspective Matrix',
    description: 'Precision perspective emerald coordinate planes stretching into deep void with subtle particles and crisp architectural geometry.',
    builtIn: true,
    swatchA: '#040a0e',
    swatchB: '#0c2824',
    swatchAccent: '#10b981',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'facet',
      liquidDeformation: 0.78,
      fluidSpeed: 0.86,
      cosmicTheme: 'deep-void',
      nebulaDensity: 0.24,
      starDistribution: 0.62,
      cosmicDepth: 1.25,
      gridVisible: true,
      gridDensity: 1.35,
      gridOpacity: 0.62,
      parallaxStrength: 1.12,
      particleLinks: true,
      particleQuantity: 0.65,
      particleSpeed: 0.72,
      waveIntensity: 0.3,
      waveSpeed: 0.7,
      bgAnimIntensity: 0.95,
      ringCount: 4,
      orbitalGeometry: 'crystalline',
      primaryColor: '#040a0e',
      secondaryColor: '#0a2420',
      accentColor: '#10b981',
      lightRays: 0.42,
      atmosphericGlow: 0.56,
      materialPreset: 'smoked-glass',
      roughness: 0.1,
      metalness: 0.54,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'glass',
      panelTransparency: 0.78,
      panelBlurPx: 18,
      panelDepth: 1.05,
      panelRadius: 10,
      fontFamily: 'mono',
      buttonGeometry: 'sharp',
      buttonMaterial: 'outline',
    },
  },
  {
    id: 'liquid-dimension',
    name: 'Liquid Dimension',
    tagline: 'Organic Flow Field',
    description: 'Ultra-fluid liquid-glass core with sweeping layered horizon waves, strong depth parallax, and mirror-like refractive motion.',
    builtIn: true,
    swatchA: '#0b1829',
    swatchB: '#183a4a',
    swatchAccent: '#22d3ee',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'blob',
      liquidDeformation: 1.65,
      fluidSpeed: 1.55,
      liquidSmoothness: 0.94,
      cosmicTheme: 'aurora-field',
      nebulaDensity: 0.68,
      starDistribution: 0.55,
      gridVisible: false,
      parallaxStrength: 1.42,
      waveIntensity: 1.28,
      waveSpeed: 1.35,
      bgAnimIntensity: 1.25,
      particleLinks: false,
      glassTransparency: 0.88,
      refractionIntensity: 0.92,
      iridescence: 0.68,
      materialPreset: 'liquid-glass',
      roughness: 0.04,
      metalness: 0.22,
      primaryColor: '#091525',
      secondaryColor: '#133344',
      accentColor: '#22d3ee',
      lightRays: 0.64,
      atmosphericGlow: 0.82,
      reflectionIntensity: 1.75,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'liquid-glass',
      panelTransparency: 0.68,
      panelBlurPx: 28,
      panelDepth: 1.25,
      panelRadius: 24,
      buttonGeometry: 'pill',
      buttonMaterial: 'glass',
      buttonHoverEffect: 'glow',
    },
  },
  {
    id: 'deep-space-waves',
    name: 'Deep Space Waves',
    tagline: 'Harmonic Void',
    description: 'Deep indigo cosmos traversed by glowing organic wave ribbons, linked spatial star filaments, and serene celestial drift.',
    builtIn: true,
    swatchA: '#06081a',
    swatchB: '#1d1c54',
    swatchAccent: '#818cf8',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'sphere',
      liquidDeformation: 0.95,
      fluidSpeed: 0.95,
      cosmicTheme: 'cosmic-nebula',
      nebulaDensity: 0.8,
      starDistribution: 0.96,
      cosmicDepth: 1.4,
      gridVisible: false,
      parallaxStrength: 1.2,
      particleLinks: true,
      particleQuantity: 0.94,
      particleSpeed: 0.68,
      waveIntensity: 1.38,
      waveSpeed: 1.05,
      bgAnimIntensity: 1.1,
      ringCount: 5,
      orbitalGeometry: 'hyperbolic',
      primaryColor: '#050819',
      secondaryColor: '#1e1955',
      accentColor: '#818cf8',
      lightRays: 0.58,
      floatingDust: 0.9,
      atmosphericGlow: 0.78,
      cameraFov: 42,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'frosted',
      panelTransparency: 0.72,
      panelBlurPx: 24,
      panelDepth: 1.14,
      panelRadius: 18,
      buttonMaterial: 'glass',
      buttonHoverEffect: 'glow',
    },
  },
  {
    id: 'emerald-atmosphere',
    name: 'Emerald Atmosphere',
    tagline: 'Volumetric Sanctuary',
    description: 'Rich emerald atmospheric haze with luminous light rays, delicate ground coordinate lines, and suspended ambient dust.',
    builtIn: true,
    swatchA: '#04120e',
    swatchB: '#0c3a2d',
    swatchAccent: '#34d399',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'blob',
      liquidDeformation: 1.12,
      fluidSpeed: 0.82,
      cosmicTheme: 'aurora-field',
      nebulaDensity: 0.94,
      starDistribution: 0.6,
      cosmicDepth: 1.15,
      gridVisible: true,
      gridDensity: 0.82,
      gridOpacity: 0.34,
      parallaxStrength: 0.95,
      particleLinks: false,
      particleQuantity: 0.76,
      floatingDust: 0.95,
      waveIntensity: 0.68,
      waveSpeed: 0.62,
      bgAnimIntensity: 0.88,
      lightRays: 0.94,
      atmosphericGlow: 1.0,
      primaryColor: '#04120e',
      secondaryColor: '#0d3d2f',
      accentColor: '#34d399',
      materialPreset: 'crystal',
      roughness: 0.08,
      metalness: 0.3,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'crystal',
      panelTransparency: 0.7,
      panelBlurPx: 24,
      panelDepth: 1.1,
      panelRadius: 20,
      buttonGeometry: 'pill',
      buttonMaterial: 'glass',
    },
  },
  {
    id: 'holographic-universe',
    name: 'Holographic Universe',
    tagline: 'Prismatic Continuum',
    description: 'Vivid iridescent prism field uniting spectral perspective grid, linked star constellations, glowing waves, and holographic glass.',
    builtIn: true,
    swatchA: '#13163b',
    swatchB: '#4e1d6b',
    swatchAccent: '#f472b6',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'toroid',
      liquidDeformation: 1.24,
      fluidSpeed: 1.4,
      cosmicTheme: 'holo-prism',
      nebulaDensity: 0.78,
      starDistribution: 0.9,
      spectrumIntensity: 1.0,
      refractionIntensity: 0.98,
      iridescence: 1.0,
      gridVisible: true,
      gridDensity: 1.15,
      gridOpacity: 0.44,
      parallaxStrength: 1.32,
      particleLinks: true,
      particleQuantity: 0.9,
      particleSpeed: 1.1,
      waveIntensity: 1.18,
      waveSpeed: 1.28,
      bgAnimIntensity: 1.3,
      ringCount: 6,
      orbitalSpeed: 1.35,
      orbitalGeometry: 'crystalline',
      primaryColor: '#13163b',
      secondaryColor: '#4e1d6b',
      accentColor: '#f472b6',
      lightRays: 0.88,
      floatingDust: 0.86,
      atmosphericGlow: 0.95,
      materialPreset: 'crystal',
      roughness: 0.04,
      metalness: 0.45,
      reflectionIntensity: 1.85,
      reflectionSharpness: 0.95,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'holographic',
      panelTransparency: 0.64,
      panelBlurPx: 26,
      panelDepth: 1.3,
      panelRadius: 20,
      panelReflection: 0.98,
      buttonMaterial: 'holographic',
      buttonHoverEffect: 'glow',
      composerFocusAnimation: 'glow',
    },
  },
  {
    id: 'titanium-void',
    name: 'Titanium Void',
    tagline: 'Machined Monolith',
    description: 'Sculptural brushed aerospace titanium suspended inside a quiet dark obsidian void with razor warm-steel rim reflections and minimal orbital rings.',
    builtIn: true,
    swatchA: '#0b0d10',
    swatchB: '#262d36',
    swatchAccent: '#94a3b8',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'sculptural',
      liquidDeformation: 0.92,
      fluidSpeed: 0.62,
      liquidSmoothness: 0.68,
      lobeCount: 5,
      lobeIntensity: 0.62,
      surfaceIrregularity: 0.18,
      symmetry: 0.88,
      morphIntensity: 0.85,
      blobScale: 1.06,
      blobRotationSpeed: 0.72,
      interactionMode: 'attract',
      interactionIntensity: 0.85,
      cosmicTheme: 'deep-void',
      nebulaDensity: 0.14,
      starDistribution: 0.28,
      cosmicDepth: 1.28,
      fogDensity: 0.52,
      gridVisible: false,
      particleLinks: false,
      particleQuantity: 0.28,
      waveIntensity: 0.18,
      waveSpeed: 0.45,
      bgAnimIntensity: 0.75,
      ringCount: 3,
      orbitalSpeed: 0.64,
      orbitalGeometry: 'minimal',
      materialPreset: 'titanium',
      roughness: 0.26,
      metalness: 0.98,
      glassTransparency: 0.12,
      frostedIntensity: 0.22,
      iridescence: 0.1,
      emissionStrength: 0.55,
      lightAzimuth: 52,
      lightIntensity: 1.65,
      ambientIllumination: 0.78,
      primaryColor: '#0b0d10',
      secondaryColor: '#252c36',
      accentColor: '#94a3b8',
      lightRays: 0.22,
      floatingDust: 0.34,
      atmosphericGlow: 0.32,
      reflectionIntensity: 1.65,
      reflectionSharpness: 0.78,
      envReflectionBoost: 1.72,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'titanium',
      panelTransparency: 0.88,
      panelBlurPx: 12,
      panelDepth: 1.08,
      panelRadius: 10,
      panelReflection: 0.74,
      fontFamily: 'jakarta',
      buttonGeometry: 'sharp',
      buttonMaterial: 'solid',
      buttonHoverEffect: 'lift',
    },
  },
  {
    id: 'crystal-horizon',
    name: 'Crystal Horizon',
    tagline: 'Refractive Dawn',
    description: 'High-index faceted crystalline geometry suspended above glowing ice-blue horizon waves, delicate star constellations, and frosted translucent UI planes.',
    builtIn: true,
    swatchA: '#0b1d2c',
    swatchB: '#285674',
    swatchAccent: '#7dd3fc',
    updatedAt: '2026-12-22T00:00:00.000Z',
    environment: {
      ...DEFAULT_ENV_STATE,
      liquidShape: 'multi-lobed',
      liquidDeformation: 1.04,
      fluidSpeed: 0.95,
      liquidSmoothness: 0.84,
      lobeCount: 6,
      lobeIntensity: 0.72,
      surfaceIrregularity: 0.24,
      symmetry: 0.82,
      morphIntensity: 1.12,
      blobScale: 1.04,
      blobRotationSpeed: 0.92,
      interactionMode: 'ripple',
      interactionIntensity: 1.15,
      cosmicTheme: 'aurora-field',
      nebulaDensity: 0.68,
      starDistribution: 0.86,
      cosmicDepth: 1.38,
      fogDensity: 0.36,
      gridVisible: true,
      gridDensity: 0.9,
      gridOpacity: 0.28,
      particleLinks: true,
      particleQuantity: 0.82,
      waveIntensity: 0.92,
      waveSpeed: 0.88,
      bgAnimIntensity: 1.05,
      ringCount: 5,
      orbitalSpeed: 1.04,
      orbitalGeometry: 'crystalline',
      materialPreset: 'crystal',
      roughness: 0.04,
      metalness: 0.18,
      glassTransparency: 0.92,
      frostedIntensity: 0.1,
      refractionIntensity: 0.96,
      spectrumIntensity: 0.78,
      iridescence: 0.86,
      emissionStrength: 1.12,
      lightAzimuth: -38,
      lightIntensity: 1.55,
      ambientIllumination: 1.06,
      primaryColor: '#0b1d2c',
      secondaryColor: '#255270',
      accentColor: '#7dd3fc',
      lightRays: 0.86,
      floatingDust: 0.88,
      atmosphericGlow: 0.88,
      reflectionIntensity: 1.72,
      reflectionSharpness: 0.94,
      envReflectionBoost: 1.65,
    },
    interface: {
      ...DEFAULT_UI_STATE,
      panelMaterial: 'crystal',
      panelTransparency: 0.64,
      panelBlurPx: 26,
      panelDepth: 1.2,
      panelRadius: 20,
      panelReflection: 0.92,
      buttonGeometry: 'pill',
      buttonMaterial: 'glass',
      buttonHoverEffect: 'glow',
    },
  },
];

export const DEFAULT_INFINITY_STATE: InfinityEngineState = {
  activePresetId: 'cosmic-nebula',
  environment: { ...DEFAULT_ENV_STATE },
  interface: { ...DEFAULT_UI_STATE },
};

function clamp(n: number, min: number, max: number, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function safeHex(v: unknown, fallback: string): string {
  return typeof v === 'string' && isValidHexColor(v) ? v.trim().toLowerCase() : fallback;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

export const ALL_LIQUID_SHAPES: readonly LiquidShapeId[] = [
  'blob',
  'sphere',
  'multi-lobed',
  'sculptural',
  'facet',
  'cellular',
  'nebula',
  'toroid',
  'asymmetric',
  'procedural',
];

export const ALL_ENV_MATERIALS: readonly EnvMaterialId[] = [
  'smoked-glass',
  'liquid-glass',
  'frosted-glass',
  'crystal',
  'acrylic',
  'titanium',
  'chrome',
  'ceramic',
  'holographic',
  'iridescent',
  'organic',
];

export const ALL_INTERACTION_MODES: readonly InteractionModeId[] = [
  'attract',
  'repel',
  'ripple',
  'elastic',
  'off',
];

export function sanitizeEnvironmentState(raw?: Partial<EnvironmentEngineState> | null): EnvironmentEngineState {
  const s = raw ?? {};
  const d = DEFAULT_ENV_STATE;
  return {
    liquidShape: oneOf(s.liquidShape, ALL_LIQUID_SHAPES, d.liquidShape),
    liquidDeformation: clamp(s.liquidDeformation as number, 0, 2, d.liquidDeformation),
    fluidSpeed: clamp(s.fluidSpeed as number, 0.2, 2.5, d.fluidSpeed),
    liquidSmoothness: clamp(s.liquidSmoothness as number, 0.2, 1, d.liquidSmoothness),
    lobeCount: Math.round(clamp(s.lobeCount as number, 2, 8, d.lobeCount)),
    lobeIntensity: clamp(s.lobeIntensity as number, 0, 1.5, d.lobeIntensity),
    surfaceIrregularity: clamp(s.surfaceIrregularity as number, 0, 1, d.surfaceIrregularity),
    symmetry: clamp(s.symmetry as number, 0, 1, d.symmetry),
    morphIntensity: clamp(s.morphIntensity as number, 0, 2, d.morphIntensity),
    blobScale: clamp(s.blobScale as number, 0.4, 1.8, d.blobScale),
    blobWidth: clamp(s.blobWidth as number, 0.6, 1.6, d.blobWidth),
    blobHeight: clamp(s.blobHeight as number, 0.6, 1.6, d.blobHeight),
    blobDepth: clamp(s.blobDepth as number, 0.6, 1.6, d.blobDepth),
    blobOffsetX: clamp(s.blobOffsetX as number, -2.5, 2.5, d.blobOffsetX),
    blobOffsetY: clamp(s.blobOffsetY as number, -1.8, 1.8, d.blobOffsetY),
    blobRotationSpeed: clamp(s.blobRotationSpeed as number, 0, 2.2, d.blobRotationSpeed),
    interactionMode: oneOf(s.interactionMode, ALL_INTERACTION_MODES, d.interactionMode),
    interactionIntensity: clamp(s.interactionIntensity as number, 0, 1.5, d.interactionIntensity),
    dragOrbitEnabled: typeof s.dragOrbitEnabled === 'boolean' ? s.dragOrbitEnabled : d.dragOrbitEnabled,
    scrollReactive: typeof s.scrollReactive === 'boolean' ? s.scrollReactive : d.scrollReactive,
    cosmicTheme: oneOf(s.cosmicTheme, ['cosmic-nebula', 'holo-prism', 'deep-void', 'aurora-field'], d.cosmicTheme),
    nebulaDensity: clamp(s.nebulaDensity as number, 0, 1, d.nebulaDensity),
    starDistribution: clamp(s.starDistribution as number, 0, 1, d.starDistribution),
    cosmicDepth: clamp(s.cosmicDepth as number, 0.3, 1.5, d.cosmicDepth),
    spectrumIntensity: clamp(s.spectrumIntensity as number, 0, 1, d.spectrumIntensity),
    refractionIntensity: clamp(s.refractionIntensity as number, 0, 1, d.refractionIntensity),
    iridescence: clamp(s.iridescence as number, 0, 1, d.iridescence),
    glassTransparency: clamp(s.glassTransparency as number, 0, 1, d.glassTransparency),
    frostedIntensity: clamp(s.frostedIntensity as number, 0, 1, d.frostedIntensity),
    reflectionStrength: clamp(s.reflectionStrength as number, 0, 1.5, d.reflectionStrength),
    materialPreset: oneOf(s.materialPreset, ALL_ENV_MATERIALS, d.materialPreset),
    roughness: clamp(s.roughness as number, 0, 1, d.roughness),
    metalness: clamp(s.metalness as number, 0, 1, d.metalness),
    emissionStrength: clamp(s.emissionStrength as number, 0, 2, d.emissionStrength),
    lightAzimuth: clamp(s.lightAzimuth as number, -180, 180, d.lightAzimuth),
    lightIntensity: clamp(s.lightIntensity as number, 0.3, 2, d.lightIntensity),
    ambientIllumination: clamp(s.ambientIllumination as number, 0.2, 1.8, d.ambientIllumination),
    particleQuantity: clamp(s.particleQuantity as number, 0, 1, d.particleQuantity),
    particleSpeed: clamp(s.particleSpeed as number, 0, 2, d.particleSpeed),
    particleSize: clamp(s.particleSize as number, 0.4, 2.2, d.particleSize),
    ringCount: Math.round(clamp(s.ringCount as number, 1, 6, d.ringCount)),
    orbitalSpeed: clamp(s.orbitalSpeed as number, 0, 2.5, d.orbitalSpeed),
    orbitalGeometry: oneOf(s.orbitalGeometry, ['classic', 'hyperbolic', 'crystalline', 'minimal'], d.orbitalGeometry),
    backgroundDepth: clamp(s.backgroundDepth as number, 0.3, 1.8, d.backgroundDepth),
    perspectiveIntensity: clamp(s.perspectiveIntensity as number, 0.5, 1.6, d.perspectiveIntensity),
    fogDensity: clamp(s.fogDensity as number, 0, 1, d.fogDensity),
    gridVisible: typeof s.gridVisible === 'boolean' ? s.gridVisible : d.gridVisible,
    gridDensity: clamp(s.gridDensity as number, 0.2, 2, d.gridDensity),
    gridOpacity: clamp(s.gridOpacity as number, 0, 1, d.gridOpacity),
    parallaxStrength: clamp(s.parallaxStrength as number, 0, 1.5, d.parallaxStrength),
    particleLinks: typeof s.particleLinks === 'boolean' ? s.particleLinks : d.particleLinks,
    primaryColor: safeHex(s.primaryColor, d.primaryColor),
    secondaryColor: safeHex(s.secondaryColor, d.secondaryColor),
    accentColor: safeHex(s.accentColor, d.accentColor),
    lightRays: clamp(s.lightRays as number, 0, 1, d.lightRays),
    floatingDust: clamp(s.floatingDust as number, 0, 1, d.floatingDust),
    atmosphericGlow: clamp(s.atmosphericGlow as number, 0, 1, d.atmosphericGlow),
    waveIntensity: clamp(s.waveIntensity as number, 0, 1.5, d.waveIntensity),
    waveSpeed: clamp(s.waveSpeed as number, 0, 2.5, d.waveSpeed),
    bgAnimIntensity: clamp(s.bgAnimIntensity as number, 0, 1.5, d.bgAnimIntensity),
    cameraFov: clamp(s.cameraFov as number, 28, 62, d.cameraFov),
    cameraMovement: clamp(s.cameraMovement as number, 0, 1.5, d.cameraMovement),
    cameraElevation: clamp(s.cameraElevation as number, -0.6, 1.2, d.cameraElevation),
    reflectionIntensity: clamp(s.reflectionIntensity as number, 0, 2, d.reflectionIntensity),
    reflectionSharpness: clamp(s.reflectionSharpness as number, 0, 1, d.reflectionSharpness),
    envReflectionBoost: clamp(s.envReflectionBoost as number, 0.3, 2, d.envReflectionBoost),
  };
}

export function sanitizeInterfaceState(raw?: Partial<InterfaceEngineState> | null): InterfaceEngineState {
  const s = raw ?? {};
  const d = DEFAULT_UI_STATE;
  const fw = s.fontWeight;
  return {
    panelMaterial: oneOf(
      s.panelMaterial,
      ['glass', 'liquid-glass', 'crystal', 'frosted', 'holographic', 'chrome', 'titanium', 'ceramic', 'flat'],
      d.panelMaterial,
    ),
    panelTransparency: clamp(s.panelTransparency as number, 0.35, 0.98, d.panelTransparency),
    panelBlurPx: clamp(s.panelBlurPx as number, 0, 36, d.panelBlurPx),
    panelDepth: clamp(s.panelDepth as number, 0, 1.5, d.panelDepth),
    panelRadius: Math.round(clamp(s.panelRadius as number, 4, 28, d.panelRadius)),
    panelReflection: clamp(s.panelReflection as number, 0, 1, d.panelReflection),
    navPosition: oneOf(s.navPosition, ['bottom', 'top', 'left'], d.navPosition),
    navStyle: oneOf(s.navStyle, ['floating-pill', 'translucent-bar', 'minimal-rail'], d.navStyle),
    navAnimation: oneOf(s.navAnimation, ['glide', 'spring', 'instant'], d.navAnimation),
    fontFamily: oneOf(s.fontFamily, ['outfit', 'jakarta', 'mono'], d.fontFamily),
    fontWeight: fw === 400 || fw === 500 || fw === 600 ? fw : d.fontWeight,
    letterSpacingEm: clamp(s.letterSpacingEm as number, -0.04, 0.12, d.letterSpacingEm),
    buttonGeometry: oneOf(s.buttonGeometry, ['pill', 'rounded', 'sharp'], d.buttonGeometry),
    buttonMaterial: oneOf(s.buttonMaterial, ['glass', 'solid', 'outline', 'holographic'], d.buttonMaterial),
    buttonHoverEffect: oneOf(s.buttonHoverEffect, ['lift', 'glow', 'press'], d.buttonHoverEffect),
    composerStyle: oneOf(s.composerStyle, ['floating-glass', 'translucent-well', 'hairline'], d.composerStyle),
    composerTransparency: clamp(s.composerTransparency as number, 0.4, 1, d.composerTransparency),
    composerFocusAnimation: oneOf(s.composerFocusAnimation, ['glow', 'expand', 'ring'], d.composerFocusAnimation),
    transitionSpeed: clamp(s.transitionSpeed as number, 0.4, 2, d.transitionSpeed),
    motionIntensity: oneOf(s.motionIntensity, ['full', 'subtle', 'reduced'], d.motionIntensity),
    animationStyle: oneOf(s.animationStyle, ['fluid', 'crisp', 'magnetic'], d.animationStyle),
    cursorStyle: oneOf(s.cursorStyle, ['default', 'orb', 'crosshair'], d.cursorStyle),
    cursorHoverResponse: clamp(s.cursorHoverResponse as number, 0, 1, d.cursorHoverResponse),
    cursorTrailEnabled: Boolean(s.cursorTrailEnabled),
    workspaceWidth: oneOf(s.workspaceWidth, ['narrow', 'balanced', 'wide', 'full'], d.workspaceWidth),
    contentAlign: oneOf(s.contentAlign, ['center', 'left'], d.contentAlign),
    sidebarBehavior: oneOf(s.sidebarBehavior, ['auto', 'compact', 'expanded'], d.sidebarBehavior),
    soundEnabled: Boolean(s.soundEnabled),
    soundVolume: clamp(s.soundVolume as number, 0, 1, d.soundVolume),
    soundProfile: oneOf(s.soundProfile, ['crystalline', 'minimal', 'warm'], d.soundProfile),
    textScale: clamp(s.textScale as number, 0.85, 1.3, d.textScale),
    highContrast: Boolean(s.highContrast),
    reducedMotion: Boolean(s.reducedMotion),
  };
}

export function sanitizeInfinityState(raw?: Partial<InfinityEngineState> | null): InfinityEngineState {
  return {
    activePresetId:
      typeof raw?.activePresetId === 'string' && raw.activePresetId.trim()
        ? raw.activePresetId.trim().slice(0, 64)
        : 'cosmic-nebula',
    environment: sanitizeEnvironmentState(raw?.environment),
    interface: sanitizeInterfaceState(raw?.interface),
  };
}

export function panelMaterialToMorphism(material: UiPanelMaterialId): MorphismId {
  switch (material) {
    case 'liquid-glass':
      return 'liquid-glass';
    case 'crystal':
      return 'crystal-glass';
    case 'frosted':
      return 'frosted-glass';
    case 'holographic':
      return 'holographic';
    case 'chrome':
      return 'chrome';
    case 'titanium':
      return 'metallic';
    case 'ceramic':
      return 'ceramic';
    case 'flat':
      return 'minimal-flat';
    case 'glass':
    default:
      return 'glassmorphism';
  }
}

export function envMaterialToPresetId(material: EnvMaterialId): string {
  switch (material) {
    case 'liquid-glass':
      return 'liquid-glass';
    case 'frosted-glass':
      return 'frosted-glass';
    case 'titanium':
      return 'brushed-titanium';
    case 'crystal':
      return 'clear-crystal';
    case 'ceramic':
      return 'smooth-ceramic';
    case 'chrome':
      return 'polished-chrome';
    case 'acrylic':
      return 'translucent-resin';
    case 'holographic':
      return 'holographic';
    case 'iridescent':
      return 'iridescent';
    case 'organic':
      return 'sculpted-organic';
    case 'smoked-glass':
    default:
      return 'smoked-glass';
  }
}

export function workspaceWidthToPx(width: InterfaceEngineState['workspaceWidth']): string {
  switch (width) {
    case 'narrow':
      return '980px';
    case 'balanced':
      return '1240px';
    case 'full':
      return '100%';
    case 'wide':
    default:
      return '1520px';
  }
}

export function buttonGeometryToRadius(geo: InterfaceEngineState['buttonGeometry']): string {
  switch (geo) {
    case 'sharp':
      return '4px';
    case 'rounded':
      return '11px';
    case 'pill':
    default:
      return '9999px';
  }
}

export function buildInfinityCssVariables(
  state: InfinityEngineState,
  effectiveMode: 'dark' | 'light',
): Record<string, string> {
  const env = sanitizeEnvironmentState(state.environment);
  const ui = sanitizeInterfaceState(state.interface);
  const accentRamp = generateAccentRamp(env.accentColor, effectiveMode);

  const fontDisplay =
    ui.fontFamily === 'mono'
      ? "'JetBrains Mono', ui-monospace, monospace"
      : ui.fontFamily === 'jakarta'
        ? "'Plus Jakarta Sans', system-ui, sans-serif"
        : "'Outfit', system-ui, sans-serif";
  const fontBody =
    ui.fontFamily === 'mono'
      ? "'JetBrains Mono', ui-monospace, monospace"
      : "'Plus Jakarta Sans', system-ui, sans-serif";

  const depth = ui.panelDepth;
  const shadowAlpha = effectiveMode === 'dark' ? Math.min(0.92, 0.35 + depth * 0.38) : Math.min(0.32, 0.08 + depth * 0.14);
  const blur = Math.round(ui.panelBlurPx);
  const specularAlpha = Math.min(0.55, ui.panelReflection * (effectiveMode === 'dark' ? 0.34 : 0.92));

  return {
    '--ark-accent': accentRamp.hex,
    '--ark-accent-hover': accentRamp.hover,
    '--ark-accent-soft': accentRamp.soft,
    '--ark-accent-border': accentRamp.border,
    '--ark-accent-contrast': accentRamp.contrastInk,
    '--ark-inf-primary': env.primaryColor,
    '--ark-inf-secondary': env.secondaryColor,
    '--ark-inf-glow': hexToRgba(env.accentColor, 0.18 + env.atmosphericGlow * 0.22),
    '--ark-radius': `${ui.panelRadius}px`,
    '--ark-radius-sm': `${Math.max(4, ui.panelRadius - 4)}px`,
    '--ark-radius-lg': `${Math.min(34, ui.panelRadius + 6)}px`,
    '--ark-btn-radius': buttonGeometryToRadius(ui.buttonGeometry),
    '--ark-panel-blur': `${blur}px`,
    '--ark-panel-opacity': ui.panelTransparency.toFixed(2),
    '--ark-panel-depth': ui.panelDepth.toFixed(2),
    '--ark-panel-reflection': specularAlpha.toFixed(2),
    '--ark-composer-opacity': ui.composerTransparency.toFixed(2),
    '--ark-shadow':
      depth <= 0.05
        ? 'none'
        : `0 ${Math.round(18 + depth * 18)}px ${Math.round(36 + depth * 38)}px -${Math.round(18 + depth * 12)}px rgba(0,0,0,${shadowAlpha.toFixed(2)})`,
    '--ark-shadow-float':
      depth <= 0.05
        ? 'none'
        : `0 ${Math.round(28 + depth * 22)}px ${Math.round(56 + depth * 46)}px -${Math.round(22 + depth * 14)}px rgba(0,0,0,${Math.min(0.96, shadowAlpha + 0.1).toFixed(2)})`,
    '--ark-font-display': fontDisplay,
    '--ark-font-body': fontBody,
    '--ark-font-weight': String(ui.fontWeight),
    '--ark-letter-spacing': `${ui.letterSpacingEm.toFixed(3)}em`,
    '--ark-text-scale': ui.textScale.toFixed(2),
    '--ark-workspace-max': workspaceWidthToPx(ui.workspaceWidth),
    '--ark-transition-ms': `${Math.round((ui.reducedMotion ? 0 : 280) / ui.transitionSpeed)}ms`,
  };
}

export function applyInfinityToDocument(
  state: InfinityEngineState,
  effectiveMode: 'dark' | 'light',
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const vars = buildInfinityCssVariables(state, effectiveMode);
  const ui = state.interface;
  const env = state.environment;

  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v);
  }

  root.setAttribute('data-inf-preset', state.activePresetId);
  root.setAttribute('data-cosmic-theme', env.cosmicTheme);
  root.setAttribute('data-panel-mat', ui.panelMaterial);
  root.setAttribute('data-btn-geo', ui.buttonGeometry);
  root.setAttribute('data-btn-mat', ui.buttonMaterial);
  root.setAttribute('data-btn-hover', ui.buttonHoverEffect);
  root.setAttribute('data-composer-style', ui.composerStyle);
  root.setAttribute('data-composer-focus', ui.composerFocusAnimation);
  root.setAttribute('data-nav-pos', ui.navPosition);
  root.setAttribute('data-nav-style', ui.navStyle);
  root.setAttribute('data-cursor-style', ui.cursorStyle);
  root.setAttribute('data-anim-style', ui.animationStyle);
  root.setAttribute('data-workspace-align', ui.contentAlign);
  root.setAttribute('data-high-contrast', ui.highContrast ? 'true' : 'false');
  root.setAttribute('data-motion', ui.reducedMotion || ui.motionIntensity === 'reduced' ? 'reduced' : ui.motionIntensity);
  root.style.fontSize = `${Math.round(ui.textScale * 16)}px`;
}

export function createCustomPreset(
  name: string,
  state: InfinityEngineState,
  description = 'Custom saved visual configuration.',
): InfinityPreset {
  const cleanName = name.trim().slice(0, 48) || 'Custom Theme';
  return {
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    tagline: 'Personal Preset',
    description: description.trim().slice(0, 140),
    builtIn: false,
    basePresetId: state.activePresetId,
    swatchA: state.environment.primaryColor,
    swatchB: state.environment.secondaryColor,
    swatchAccent: state.environment.accentColor,
    environment: sanitizeEnvironmentState(state.environment),
    interface: sanitizeInterfaceState(state.interface),
    updatedAt: new Date().toISOString(),
  };
}

export function duplicatePreset(source: InfinityPreset, customName?: string): InfinityPreset {
  const nextName = (customName?.trim() || `${source.name} Copy`).slice(0, 48);
  return {
    ...source,
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: nextName,
    tagline: 'Personal Preset',
    builtIn: false,
    basePresetId: source.builtIn ? source.id : source.basePresetId,
    environment: sanitizeEnvironmentState(source.environment),
    interface: sanitizeInterfaceState(source.interface),
    updatedAt: new Date().toISOString(),
  };
}

export function renameCustomPreset(
  presets: InfinityPreset[],
  presetId: string,
  newName: string,
): InfinityPreset[] {
  const clean = newName.trim().slice(0, 48);
  if (!clean) return presets;
  return presets.map((p) =>
    p.id === presetId && !p.builtIn
      ? { ...p, name: clean, updatedAt: new Date().toISOString() }
      : p,
  );
}

export function deleteCustomPreset(
  presets: InfinityPreset[],
  presetId: string,
): InfinityPreset[] {
  return presets.filter((p) => p.builtIn || p.id !== presetId);
}

export function resolveInfinityPreset(
  presetId: string,
  customPresets: InfinityPreset[],
): InfinityPreset {
  const custom = customPresets.find((p) => p.id === presetId);
  if (custom) return custom;
  const builtIn = BUILT_IN_INFINITY_PRESETS.find((p) => p.id === presetId);
  return builtIn ?? BUILT_IN_INFINITY_PRESETS[0];
}

export function exportInfinityPresetJson(name: string, state: InfinityEngineState): string {
  const cleanName = name.trim().slice(0, 48) || 'ARK.VOID Preset';
  const payload = {
    schema: 'ark.void.infinity.v1',
    exportedAt: new Date().toISOString(),
    name: cleanName,
    activePresetId: state.activePresetId,
    environment: sanitizeEnvironmentState(state.environment),
    interface: sanitizeInterfaceState(state.interface),
  };
  return JSON.stringify(payload, null, 2);
}

const UNSAFE_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasUnsafeKeys(value: unknown, depth = 0): boolean {
  if (depth > 4 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((item) => hasUnsafeKeys(item, depth + 1));
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (UNSAFE_JSON_KEYS.has(key)) return true;
    if (hasUnsafeKeys((value as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

export type InfinityImportResult =
  | { ok: true; name: string; state: InfinityEngineState }
  | { ok: false; error: string };

export function parseAndValidateInfinityImport(rawJson: string): InfinityImportResult {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return { ok: false, error: 'Please paste or select a JSON preset file.' };
  }
  if (rawJson.length > 65536) {
    return { ok: false, error: 'Preset JSON exceeds the 64 KB safety limit.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please check the file and try again.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Expected a JSON object containing environment and interface settings.' };
  }
  if (hasUnsafeKeys(parsed)) {
    return { ok: false, error: 'Rejected unsafe keys in imported JSON.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.schema && obj.schema !== 'ark.void.infinity.v1') {
    return { ok: false, error: 'Unsupported preset schema version.' };
  }
  const hasEnv = obj.environment && typeof obj.environment === 'object' && !Array.isArray(obj.environment);
  const hasUi = obj.interface && typeof obj.interface === 'object' && !Array.isArray(obj.interface);
  if (!hasEnv && !hasUi) {
    return { ok: false, error: 'JSON must include an "environment" and/or "interface" configuration object.' };
  }
  const rawName = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 48) : 'Imported Preset';
  const state: InfinityEngineState = {
    activePresetId: 'custom-unsaved',
    environment: sanitizeEnvironmentState(hasEnv ? (obj.environment as Partial<EnvironmentEngineState>) : undefined),
    interface: sanitizeInterfaceState(hasUi ? (obj.interface as Partial<InterfaceEngineState>) : undefined),
  };
  return { ok: true, name: rawName, state };
}
