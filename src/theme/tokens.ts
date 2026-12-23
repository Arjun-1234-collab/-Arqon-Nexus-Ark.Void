export interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

export interface AccentRamp {
  hex: string;
  hover: string;
  soft: string;
  border: string;
  ambient: string;
  contrastInk: string;
  contrastVsDark: number;
  contrastVsLight: number;
  wcagAA: boolean;
}

export interface SignatureAccentPreset {
  id: string;
  name: string;
  hex: string;
  note: string;
}

export const SIGNATURE_ACCENT_PRESETS: SignatureAccentPreset[] = [
  { id: 'emerald-green', name: 'Emerald Green', hex: '#10b981', note: 'Signature ARK.VOID precision accent' },
  { id: 'obsidian-black', name: 'Obsidian Black', hex: '#18181b', note: 'Pure architectural obsidian contrast' },
  { id: 'midnight-sapphire', name: 'Midnight Blue', hex: '#38bdf8', note: 'Crisp high-altitude ice sapphire' },
  { id: 'champagne-gold', name: 'Champagne Gold', hex: '#d4af6a', note: 'Restrained anodized warm gold' },
  { id: 'deep-amethyst', name: 'Deep Purple', hex: '#a78bfa', note: 'Muted studio amethyst highlight' },
  { id: 'rose-garnet', name: 'Burgundy', hex: '#e15b6d', note: 'Warm architectural rose-garnet' },
];

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function hexToRgb(hex: string): RgbTuple {
  if (!isValidHexColor(hex)) return { r: 16, g: 185, b: 129 };
  const clean = hex.trim().slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbTuple): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function shiftLightness(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  if (factor >= 0) {
    return rgbToHex({
      r: r + (255 - r) * factor,
      g: g + (255 - g) * factor,
      b: b + (255 - b) * factor,
    });
  }
  const scale = 1 + factor;
  return rgbToHex({
    r: r * scale,
    g: g * scale,
    b: b * scale,
  });
}

function srgbChannelToLinear(channel: number): number {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (
    0.2126 * srgbChannelToLinear(r) +
    0.7152 * srgbChannelToLinear(g) +
    0.0722 * srgbChannelToLinear(b)
  );
}

export function wcagContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

export function contrastInkForHex(hex: string): string {
  const vsDark = wcagContrastRatio(hex, '#070809');
  const vsLight = wcagContrastRatio(hex, '#f8fafc');
  return vsDark >= vsLight ? '#070809' : '#f8fafc';
}

/**
 * Generates an accessible accent token ramp adaptable to light or dark themes.
 * Automatically lifts near-black accents (such as Obsidian Black) in dark mode
 * so interactive buttons and text always maintain crisp readability.
 */
export function generateAccentRamp(rawHex: string, effectiveMode: 'dark' | 'light'): AccentRamp {
  const baseHex = isValidHexColor(rawHex) ? rawHex.trim().toLowerCase() : '#10b981';
  const baseLum = relativeLuminance(baseHex);

  let effective = baseHex;
  if (effectiveMode === 'dark' && baseLum < 0.06) {
    // Near-black Obsidian accent lifts gracefully to crisp architectural silver-bone on dark canvas
    effective = '#e4e4e7';
  } else if (effectiveMode === 'light' && baseLum > 0.72) {
    // Near-white accent deepens cleanly on light canvas
    effective = '#18181b';
  }

  const hover = effectiveMode === 'dark' ? shiftLightness(effective, 0.16) : shiftLightness(effective, -0.14);
  const contrastVsDark = wcagContrastRatio(effective, '#070809');
  const contrastVsLight = wcagContrastRatio(effective, '#ffffff');
  const contrastInk = contrastInkForHex(effective);
  const bestContrast = Math.max(contrastVsDark, contrastVsLight);

  return {
    hex: effective,
    hover,
    soft: hexToRgba(effective, effectiveMode === 'dark' ? 0.13 : 0.11),
    border: hexToRgba(effective, effectiveMode === 'dark' ? 0.36 : 0.32),
    ambient: hexToRgba(effective, effectiveMode === 'dark' ? 0.12 : 0.07),
    contrastInk,
    contrastVsDark,
    contrastVsLight,
    wcagAA: bestContrast >= 4.5,
  };
}
