import { z } from 'zod';
import type {
  ProviderStatusSummary,
  NormalizedModelSpec,
  UnifiedToolCall,
  UnifiedToolDescriptor,
  UnifiedToolResult,
} from './types.ts';

/**
 * Safe recursive-descent arithmetic expression evaluator (no eval / new Function).
 * Supports +, -, *, /, %, ^, parentheses, pi, e, and safe math functions.
 */
const SAFE_FUNCS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => Math.sqrt(x),
  abs: (x) => Math.abs(x),
  round: (x) => Math.round(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  log: (x) => Math.log10(x),
  ln: (x) => Math.log(x),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
};

export function safeEvaluateMath(rawExpression: string): number {
  const input = rawExpression.trim();
  if (!input || input.length > 200) {
    throw new Error('Expression must be between 1 and 200 characters.');
  }

  let pos = 0;

  const skipWs = () => {
    while (pos < input.length && /\s/.test(input[pos])) pos++;
  };

  const peek = () => {
    skipWs();
    return input[pos];
  };

  const parseNumber = (): number => {
    skipWs();
    const start = pos;
    while (pos < input.length && /[0-9.]/.test(input[pos])) pos++;
    const numStr = input.slice(start, pos);
    if (!numStr || numStr === '.') {
      throw new Error(`Expected number at position ${pos}.`);
    }
    const val = Number(numStr);
    if (!Number.isFinite(val)) {
      throw new Error('Numeric value is not finite.');
    }
    return val;
  };

  const parseIdent = (): string => {
    skipWs();
    const start = pos;
    while (pos < input.length && /[a-zA-Z_]/.test(input[pos])) pos++;
    return input.slice(start, pos).toLowerCase();
  };

  const parseExpression = (): number => {
    let left = parseTerm();
    while (true) {
      const ch = peek();
      if (ch === '+') {
        pos++;
        left += parseTerm();
      } else if (ch === '-') {
        pos++;
        left -= parseTerm();
      } else {
        break;
      }
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (true) {
      const ch = peek();
      if (ch === '*') {
        pos++;
        left *= parsePower();
      } else if (ch === '/') {
        pos++;
        const divisor = parsePower();
        if (divisor === 0) throw new Error('Division by zero.');
        left /= divisor;
      } else if (ch === '%') {
        pos++;
        const divisor = parsePower();
        if (divisor === 0) throw new Error('Modulo by zero.');
        left %= divisor;
      } else {
        break;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek() === '^') {
      pos++;
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  };

  const parseUnary = (): number => {
    const ch = peek();
    if (ch === '+') {
      pos++;
      return parseUnary();
    }
    if (ch === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const ch = peek();
    if (ch === '(') {
      pos++;
      const value = parseExpression();
      if (peek() !== ')') {
        throw new Error('Missing closing parenthesis.');
      }
      pos++;
      return value;
    }
    if (ch && /[0-9.]/.test(ch)) {
      return parseNumber();
    }
    if (ch && /[a-zA-Z_]/.test(ch)) {
      const ident = parseIdent();
      if (ident === 'pi') return Math.PI;
      if (ident === 'e') return Math.E;
      const fn = SAFE_FUNCS[ident];
      if (!fn) {
        throw new Error(`Unsupported identifier "${ident}".`);
      }
      if (peek() !== '(') {
        throw new Error(`Function "${ident}" requires parentheses.`);
      }
      pos++;
      const args: number[] = [];
      if (peek() !== ')') {
        args.push(parseExpression());
        while (peek() === ',') {
          pos++;
          args.push(parseExpression());
        }
      }
      if (peek() !== ')') {
        throw new Error(`Missing closing parenthesis for "${ident}".`);
      }
      pos++;
      if (args.length === 0) {
        throw new Error(`Function "${ident}" requires at least one argument.`);
      }
      return fn(...args);
    }
    throw new Error(`Unexpected token "${ch ?? 'EOF'}" at position ${pos}.`);
  };

  const result = parseExpression();
  skipWs();
  if (pos !== input.length) {
    throw new Error(`Unexpected trailing input starting at "${input.slice(pos)}".`);
  }
  if (!Number.isFinite(result)) {
    throw new Error('Result is not a finite number.');
  }
  return Math.round(result * 1e10) / 1e10;
}

const LENGTH_TO_M: Record<string, number> = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  km: 1000,
  in: 0.0254,
  ft: 0.3048,
  yd: 0.9144,
  mi: 1609.344,
};

const MASS_TO_KG: Record<string, number> = {
  mg: 0.000001,
  g: 0.001,
  kg: 1,
  oz: 0.028349523125,
  lb: 0.45359237,
  lbs: 0.45359237,
};

const DATA_TO_BYTES: Record<string, number> = {
  b: 1,
  kb: 1024,
  mb: 1024 ** 2,
  gb: 1024 ** 3,
  tb: 1024 ** 4,
};

const TIME_TO_SEC: Record<string, number> = {
  ms: 0.001,
  s: 1,
  sec: 1,
  min: 60,
  h: 3600,
  hr: 3600,
  d: 86400,
  day: 86400,
};

function normalizeUnit(unit: string): string {
  const u = unit.trim().toLowerCase();
  if (u === 'kilometer' || u === 'kilometers' || u === 'kilometre' || u === 'kilometres') return 'km';
  if (u === 'meter' || u === 'meters' || u === 'metre' || u === 'metres') return 'm';
  if (u === 'centimeter' || u === 'centimeters') return 'cm';
  if (u === 'millimeter' || u === 'millimeters') return 'mm';
  if (u === 'mile' || u === 'miles') return 'mi';
  if (u === 'foot' || u === 'feet') return 'ft';
  if (u === 'inch' || u === 'inches') return 'in';
  if (u === 'yard' || u === 'yards') return 'yd';
  if (u === 'kilogram' || u === 'kilograms') return 'kg';
  if (u === 'gram' || u === 'grams') return 'g';
  if (u === 'pound' || u === 'pounds') return 'lb';
  if (u === 'ounce' || u === 'ounces') return 'oz';
  if (u === 'celsius' || u === '°c') return 'c';
  if (u === 'fahrenheit' || u === '°f') return 'f';
  if (u === 'kelvin') return 'k';
  if (u === 'second' || u === 'seconds') return 's';
  if (u === 'minute' || u === 'minutes') return 'min';
  if (u === 'hour' || u === 'hours') return 'h';
  if (u === 'days') return 'd';
  return u;
}

export function convertUnitValue(value: number, fromRaw: string, toRaw: string): { result: number; unit: string; formula: string } {
  const from = normalizeUnit(fromRaw);
  const to = normalizeUnit(toRaw);

  if (from === to) return { result: value, unit: to, formula: `${value} ${from} = ${value} ${to}` };

  // Temperature
  if (['c', 'f', 'k'].includes(from) && ['c', 'f', 'k'].includes(to)) {
    const celsius =
      from === 'c' ? value : from === 'f' ? ((value - 32) * 5) / 9 : value - 273.15;
    const out =
      to === 'c' ? celsius : to === 'f' ? (celsius * 9) / 5 + 32 : celsius + 273.15;
    const rounded = Math.round(out * 1e6) / 1e6;
    return { result: rounded, unit: to.toUpperCase(), formula: `${value}°${from.toUpperCase()} = ${rounded}°${to.toUpperCase()}` };
  }

  for (const [table, label] of [
    [LENGTH_TO_M, 'length'],
    [MASS_TO_KG, 'mass'],
    [DATA_TO_BYTES, 'data'],
    [TIME_TO_SEC, 'time'],
  ] as const) {
    if (from in table && to in table) {
      const base = value * table[from];
      const out = base / table[to];
      const rounded = Math.round(out * 1e6) / 1e6;
      return { result: rounded, unit: to, formula: `${value} ${from} = ${rounded} ${to} (${label})` };
    }
  }

  throw new Error(`Unsupported conversion from "${fromRaw}" to "${toRaw}".`);
}

function channelLuminance(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function hexLuminance(hex: string): number {
  const clean = hex.slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

export function buildThemePaletteToken(accentHex: string) {
  const clean = accentHex.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error('Provide a valid 6-digit hex color (for example #10b981 or #050506).');
  }
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  const contrastVsDark = contrastRatio(clean, '#070809');
  const contrastVsWhite = contrastRatio(clean, '#ffffff');
  const recommendedInk = contrastVsDark >= contrastVsWhite ? '#070809' : '#f8fafc';
  const wcagAA = Math.max(contrastVsDark, contrastVsWhite) >= 4.5;

  return {
    accent: clean.toLowerCase(),
    rgb: `${r}, ${g}, ${b}`,
    softSurface: `rgba(${r}, ${g}, ${b}, 0.13)`,
    borderTint: `rgba(${r}, ${g}, ${b}, 0.36)`,
    recommendedInk,
    contrastVsObsidian: contrastVsDark,
    contrastVsWhite,
    wcagAA,
  };
}

export interface ToolRuntimeContext {
  getProviders: () => ProviderStatusSummary[];
  getModels: () => NormalizedModelSpec[];
}

interface RegisteredTool {
  descriptor: UnifiedToolDescriptor;
  schema: z.ZodTypeAny;
  run: (args: Record<string, unknown>, ctx: ToolRuntimeContext) => Promise<Record<string, unknown>>;
}

const REGISTERED_TOOLS: RegisteredTool[] = [
  {
    descriptor: {
      name: 'evaluate_math',
      label: 'Math Evaluator',
      description: 'Safely evaluate arithmetic or scientific expressions (+, -, *, /, ^, %, sqrt, sin, cos, log, pi, e) without eval.',
      category: 'math',
      parameters: {
        type: 'object',
        properties: {
          expression: { type: 'string', description: 'Mathematical expression, e.g. "(245 * 1.18) + sqrt(144)"' },
        },
        required: ['expression'],
      },
    },
    schema: z.object({ expression: z.string().min(1).max(200) }),
    run: async (args) => {
      const value = safeEvaluateMath(String(args.expression));
      return { expression: String(args.expression), value };
    },
  },
  {
    descriptor: {
      name: 'convert_units',
      label: 'Unit Converter',
      description: 'Convert values between length (mm, cm, m, km, in, ft, yd, mi), mass (mg, g, kg, oz, lb), temperature (c, f, k), data (b, kb, mb, gb, tb), and time (ms, s, min, h, d).',
      category: 'utility',
      parameters: {
        type: 'object',
        properties: {
          value: { type: 'number', description: 'Numeric value to convert' },
          fromUnit: { type: 'string', description: 'Source unit, e.g. km, lb, c, gb' },
          toUnit: { type: 'string', description: 'Target unit, e.g. mi, kg, f, mb' },
        },
        required: ['value', 'fromUnit', 'toUnit'],
      },
    },
    schema: z.object({
      value: z.number().finite(),
      fromUnit: z.string().min(1).max(24),
      toUnit: z.string().min(1).max(24),
    }),
    run: async (args) => {
      return convertUnitValue(Number(args.value), String(args.fromUnit), String(args.toUnit));
    },
  },
  {
    descriptor: {
      name: 'build_color_palette',
      label: 'WCAG Palette Builder',
      description: 'Compute accessible ink colors, WCAG contrast ratios against obsidian dark and pure white, and CSS rgba tokens for any 6-digit hex accent.',
      category: 'theme',
      parameters: {
        type: 'object',
        properties: {
          hex: { type: 'string', description: '6-digit hex color such as #10b981 or #0c0d10' },
        },
        required: ['hex'],
      },
    },
    schema: z.object({ hex: z.string().regex(/^#[0-9a-fA-F]{6}$/) }),
    run: async (args) => buildThemePaletteToken(String(args.hex)),
  },
  {
    descriptor: {
      name: 'create_structured_outline',
      label: 'Project Outline Builder',
      description: 'Generate a deterministic phased engineering or creative milestone outline with verification checkpoints for any goal.',
      category: 'planning',
      parameters: {
        type: 'object',
        properties: {
          goal: { type: 'string', description: 'Short objective or project name' },
          phases: { type: 'integer', description: 'Optional number of phases between 3 and 6' },
        },
        required: ['goal'],
      },
    },
    schema: z.object({
      goal: z.string().min(3).max(240),
      phases: z.number().int().min(3).max(6).optional(),
    }),
    run: async (args) => {
      const goal = String(args.goal).trim();
      const phaseCount = typeof args.phases === 'number' ? args.phases : 4;
      const templates = [
        { phase: 'Discovery & Architecture', deliverable: 'Requirements, boundaries, and technical design note', estimateDays: 2 },
        { phase: 'Core Implementation', deliverable: 'Modular implementation with typed contracts and validation', estimateDays: 4 },
        { phase: 'Integration & Interface', deliverable: 'Connected workflows, responsive UI, and error handling', estimateDays: 3 },
        { phase: 'Verification & Review', deliverable: 'Automated tests, security checks, and acceptance walkthrough', estimateDays: 2 },
        { phase: 'Rollout & Telemetry', deliverable: 'Staged release plan, rollback steps, and documentation', estimateDays: 1 },
        { phase: 'Post-Launch Iteration', deliverable: 'Feedback triage, performance tuning, and roadmap refinement', estimateDays: 3 },
      ].slice(0, phaseCount);
      return {
        goal,
        totalEstimatedDays: templates.reduce((sum, t) => sum + t.estimateDays, 0),
        milestones: templates.map((t, i) => ({ step: i + 1, ...t })),
      };
    },
  },
  {
    descriptor: {
      name: 'inspect_ark_capabilities',
      label: 'Capability Inspector',
      description: 'Inspect configured AI providers, model routing readiness, and active tools inside the ARK.VOID server gateway (never exposes secret values).',
      category: 'system',
      parameters: {
        type: 'object',
        properties: {},
        required: [],
      },
    },
    schema: z.object({}),
    run: async (_args, ctx) => {
      const providers = ctx.getProviders();
      const models = ctx.getModels();
      return {
        readyProviders: providers.filter((p) => p.configured).map((p) => ({ id: p.id, label: p.label, kind: p.kind })),
        availableModels: models.filter((m) => m.status === 'ready').map((m) => ({ id: m.id, name: m.name, provider: m.provider })),
        totalModelsRegistered: models.length,
      };
    },
  },
];

const TOOL_MAP = new Map<string, RegisteredTool>(REGISTERED_TOOLS.map((t) => [t.descriptor.name, t]));

export function listToolDescriptors(): UnifiedToolDescriptor[] {
  return REGISTERED_TOOLS.map((t) => t.descriptor);
}

export async function executeStructuredTool(
  call: UnifiedToolCall,
  ctx: ToolRuntimeContext,
): Promise<UnifiedToolResult> {
  const entry = TOOL_MAP.get(call.name);
  if (!entry) {
    return {
      callId: call.id,
      name: call.name,
      ok: false,
      result: { error: `Unknown or disallowed tool "${call.name}".` },
    };
  }

  const parsed = entry.schema.safeParse(call.arguments ?? {});
  if (!parsed.success) {
    return {
      callId: call.id,
      name: call.name,
      ok: false,
      result: { error: 'Invalid tool arguments.', issues: parsed.error.issues.map((i) => i.message) },
    };
  }

  try {
    const output = await entry.run(parsed.data as Record<string, unknown>, ctx);
    return {
      callId: call.id,
      name: call.name,
      ok: true,
      result: output,
    };
  } catch (err) {
    return {
      callId: call.id,
      name: call.name,
      ok: false,
      result: { error: err instanceof Error ? err.message : 'Tool execution failed.' },
    };
  }
}
