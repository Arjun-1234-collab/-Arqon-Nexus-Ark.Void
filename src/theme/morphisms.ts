import type {
  DepthLevelId,
  EnvironmentId,
  MorphismId,
  SecondaryEffectId,
} from '../types/arkvoid';

export type MaterialFamily = 'optical' | 'tactile' | 'precision' | 'atmospheric';

export interface MorphismDefinition {
  id: MorphismId;
  name: string;
  label: string;
  family: MaterialFamily;
  description: string;
  featured: boolean;
  defaultBlurPx: number;
  surfaceAlphaBoost: number;
  borderOpacity: number;
  usesAmbientGradient: boolean;
  compatibleEffects: SecondaryEffectId[];
  recommendedEffect: SecondaryEffectId;
}

export interface SecondaryEffectDefinition {
  id: SecondaryEffectId;
  name: string;
  description: string;
}

export interface EnvironmentDefinition {
  id: EnvironmentId;
  name: string;
  description: string;
}

export interface DepthLevelDefinition {
  id: DepthLevelId;
  name: string;
  description: string;
}

export const SECONDARY_EFFECTS: SecondaryEffectDefinition[] = [
  { id: 'none', name: 'Pure Surface', description: 'Zero post-processing beyond the primary material physics.' },
  { id: 'specular-rim', name: 'Specular Rim', description: 'Directional hairline zenith reflection along top panel bevels.' },
  { id: 'ambient-glow', name: 'Volumetric Edge', description: 'Subtle accent-tinted atmospheric wash anchored behind panels.' },
  { id: 'depth-parallax', name: 'Parallax Field', description: 'Gentle perspective shift tracking pointer orientation.' },
  { id: 'fine-grain', name: 'Mineral Grain', description: 'Ultra-fine photographic micro-texture for matte richness.' },
];

export const ENVIRONMENTS: EnvironmentDefinition[] = [
  { id: 'void-monolith', name: 'Void Monolith', description: 'Deep obsidian horizon with sculpted overhead light falloff.' },
  { id: 'orbital-depth', name: 'Orbital Depth', description: 'Curved atmospheric arc framing elevated spatial layers.' },
  { id: 'architectural-grid', name: 'Precision Grid', description: 'Whisper-quiet calibrated drafting lines receding in depth.' },
  { id: 'pure-canvas', name: 'Pure Canvas', description: 'Unadorned solid tonal ground for total editorial focus.' },
];

export const DEPTH_LEVELS: DepthLevelDefinition[] = [
  { id: 'flat', name: 'Planar', description: 'Coplanar geometry locked on one calm focal surface.' },
  { id: 'balanced', name: 'Layered', description: 'Restrained shadow separation between rail, canvas, and modals.' },
  { id: 'spatial', name: 'Spatial', description: 'Detached floating planes with responsive elevation and depth cues.' },
];

export const MORPHISM_DEFINITIONS: MorphismDefinition[] = [
  // Featured trio (preserved for core compatibility)
  {
    id: 'glassmorphism',
    name: 'Glassmorphism',
    label: 'Glass',
    family: 'optical',
    description: 'Crisp blurred optical panes with fine specular borders and translucent depth.',
    featured: true,
    defaultBlurPx: 22,
    surfaceAlphaBoost: -0.14,
    borderOpacity: 0.14,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'specular-rim', 'ambient-glow', 'depth-parallax'],
    recommendedEffect: 'specular-rim',
  },
  {
    id: 'aurora',
    name: 'Aurora Surfaces',
    label: 'Aurora',
    family: 'atmospheric',
    description: 'Atmospheric tinted light sweeping gently across frosted studio planes.',
    featured: true,
    defaultBlurPx: 24,
    surfaceAlphaBoost: -0.1,
    borderOpacity: 0.16,
    usesAmbientGradient: true,
    compatibleEffects: ['none', 'specular-rim', 'ambient-glow', 'depth-parallax'],
    recommendedEffect: 'ambient-glow',
  },
  {
    id: 'minimal-flat',
    name: 'Precision Flat',
    label: 'Flat',
    family: 'precision',
    description: 'Zero-shadow architectural geometry anchored purely by crisp hairline rules.',
    featured: true,
    defaultBlurPx: 0,
    surfaceAlphaBoost: 0.14,
    borderOpacity: 0.12,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'fine-grain'],
    recommendedEffect: 'none',
  },

  // Optical glass family
  {
    id: 'liquid-glass',
    name: 'Liquid Glass',
    label: 'Liquid',
    family: 'optical',
    description: 'High-refraction curved sheen suspended over fluid translucent layers.',
    featured: false,
    defaultBlurPx: 28,
    surfaceAlphaBoost: -0.18,
    borderOpacity: 0.2,
    usesAmbientGradient: true,
    compatibleEffects: ['none', 'specular-rim', 'ambient-glow', 'depth-parallax'],
    recommendedEffect: 'specular-rim',
  },
  {
    id: 'frosted-glass',
    name: 'Frosted Glass',
    label: 'Frosted',
    family: 'optical',
    description: 'Dense matte acid-etched blur delivering calm contrast and privacy.',
    featured: false,
    defaultBlurPx: 30,
    surfaceAlphaBoost: -0.06,
    borderOpacity: 0.13,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'specular-rim', 'fine-grain'],
    recommendedEffect: 'fine-grain',
  },
  {
    id: 'crystal-glass',
    name: 'Crystal Glass',
    label: 'Crystal',
    family: 'optical',
    description: 'Optical-grade sapphire glass with razor-sharp inner facet highlights.',
    featured: false,
    defaultBlurPx: 18,
    surfaceAlphaBoost: -0.22,
    borderOpacity: 0.24,
    usesAmbientGradient: true,
    compatibleEffects: ['none', 'specular-rim', 'depth-parallax'],
    recommendedEffect: 'specular-rim',
  },
  {
    id: 'translucent',
    name: 'Translucent Acrylic',
    label: 'Acrylic',
    family: 'optical',
    description: 'Airy low-opacity cast acrylic sheets revealing architectural backdrop light.',
    featured: false,
    defaultBlurPx: 16,
    surfaceAlphaBoost: -0.24,
    borderOpacity: 0.14,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'specular-rim', 'fine-grain', 'depth-parallax'],
    recommendedEffect: 'none',
  },

  // Precision industrial family
  {
    id: 'metallic',
    name: 'Metallic Titanium',
    label: 'Titanium',
    family: 'precision',
    description: 'Anodized brushed titanium with directional satin sheen and milled bevels.',
    featured: false,
    defaultBlurPx: 0,
    surfaceAlphaBoost: 0.1,
    borderOpacity: 0.18,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'specular-rim', 'fine-grain'],
    recommendedEffect: 'specular-rim',
  },
  {
    id: 'chrome',
    name: 'Polished Chrome',
    label: 'Chrome',
    family: 'precision',
    description: 'Mirror-grade machined alloy with crisp horizon specular bands.',
    featured: false,
    defaultBlurPx: 6,
    surfaceAlphaBoost: 0.04,
    borderOpacity: 0.26,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'specular-rim', 'depth-parallax'],
    recommendedEffect: 'specular-rim',
  },
  {
    id: 'ceramic',
    name: 'Ceramic Surface',
    label: 'Ceramic',
    family: 'precision',
    description: 'High-density kiln-fired matte porcelain with ultra-soft diffuse rolloff.',
    featured: false,
    defaultBlurPx: 0,
    surfaceAlphaBoost: 0.16,
    borderOpacity: 0.08,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'fine-grain'],
    recommendedEffect: 'fine-grain',
  },

  // Tactile dimensional family
  {
    id: 'neumorphism',
    name: 'Neumorphism',
    label: 'Neumorphic',
    family: 'tactile',
    description: 'Extruded tactile depth sculpted seamlessly from the primary canvas plane.',
    featured: false,
    defaultBlurPx: 0,
    surfaceAlphaBoost: 0.12,
    borderOpacity: 0,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'fine-grain'],
    recommendedEffect: 'none',
  },
  {
    id: 'claymorphism',
    name: 'Clay Surfaces',
    label: 'Clay',
    family: 'tactile',
    description: 'Sculpted cushion contours finished with velvety inner illumination.',
    featured: false,
    defaultBlurPx: 8,
    surfaceAlphaBoost: 0.1,
    borderOpacity: 0.12,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'fine-grain'],
    recommendedEffect: 'none',
  },
  {
    id: 'soft-ui',
    name: 'Soft Dimensional',
    label: 'Soft',
    family: 'tactile',
    description: 'Diffused ambient elevation with whisper-quiet low-contrast boundaries.',
    featured: false,
    defaultBlurPx: 10,
    surfaceAlphaBoost: 0.04,
    borderOpacity: 0.07,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'depth-parallax', 'fine-grain'],
    recommendedEffect: 'none',
  },

  // Atmospheric & spatial family
  {
    id: 'holographic',
    name: 'Holographic',
    label: 'Hologram',
    family: 'atmospheric',
    description: 'Iridescent micro-spectral edge refraction hovering over smoked glass.',
    featured: false,
    defaultBlurPx: 20,
    surfaceAlphaBoost: -0.14,
    borderOpacity: 0.22,
    usesAmbientGradient: true,
    compatibleEffects: ['none', 'specular-rim', 'ambient-glow', 'depth-parallax'],
    recommendedEffect: 'ambient-glow',
  },
  {
    id: 'layered-depth',
    name: 'Layered Spatial Panels',
    label: 'Spatial',
    family: 'atmospheric',
    description: 'Multi-stop stacked shadow tiers creating unmistakable spatial hierarchy.',
    featured: false,
    defaultBlurPx: 14,
    surfaceAlphaBoost: -0.02,
    borderOpacity: 0.12,
    usesAmbientGradient: false,
    compatibleEffects: ['none', 'specular-rim', 'depth-parallax'],
    recommendedEffect: 'depth-parallax',
  },
];

export const MATERIAL_FAMILIES: Array<{ id: MaterialFamily; label: string }> = [
  { id: 'optical', label: 'Optical Glass' },
  { id: 'precision', label: 'Industrial Alloy & Ceramic' },
  { id: 'tactile', label: 'Tactile Dimensional' },
  { id: 'atmospheric', label: 'Spatial & Atmospheric' },
];

export function getMorphismDefinition(id: MorphismId): MorphismDefinition {
  return MORPHISM_DEFINITIONS.find((m) => m.id === id) ?? MORPHISM_DEFINITIONS[0];
}

export function isEffectCompatible(morphismId: MorphismId, effectId: SecondaryEffectId): boolean {
  return getMorphismDefinition(morphismId).compatibleEffects.includes(effectId);
}

export function sanitizeSecondaryEffect(
  morphismId: MorphismId,
  requested: SecondaryEffectId | undefined,
): SecondaryEffectId {
  const def = getMorphismDefinition(morphismId);
  if (requested && def.compatibleEffects.includes(requested)) {
    return requested;
  }
  return def.recommendedEffect;
}
