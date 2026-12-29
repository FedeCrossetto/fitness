import type { Colors } from './colors';
import type { TrainerBrandingRow } from '../types/database';

/** #RRGGBB → rgba(r,g,b,alpha). Devuelve el hex tal cual si no parsea. */
function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

const luminance = (rgb: number[]): number => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

/** El color, oscurecido o aclarado hasta que se lea como texto sobre `background` (4,5:1). */
export function readableOn(background: string, color: string): string {
  const parse = (hex: string) => /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim())?.slice(1).map((v) => parseInt(v, 16));
  const rgb = parse(color);
  const base = parse(background);
  if (!rgb || !base) return color;
  const back = luminance(base);
  const toward = back > 0.18 ? 0 : 255;
  const contrast = (c: number[]) => (Math.max(luminance(c), back) + 0.05) / (Math.min(luminance(c), back) + 0.05);
  let next = rgb;
  for (let step = 1; step <= 20 && contrast(next) < 4.5; step += 1) next = rgb.map((v) => Math.round(v + (toward - v) * step * 0.05));
  return `#${next.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Deep-merge superficial sobre objetos de tokens (no arrays). */
function deepMerge<T>(base: T, override: unknown): T {
  if (override === null || typeof override !== 'object' || Array.isArray(override)) {
    return (override as T) ?? base;
  }
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(override as Record<string, unknown>)) {
    const cur = out[k];
    out[k] = cur && typeof cur === 'object' && !Array.isArray(cur) ? deepMerge(cur, v) : v;
  }
  return out as T;
}

/**
 * Aplica la marca del entrenador sobre la paleta base del core.
 * El color primario domina la señal visual; el acento alimenta los degradados.
 * `branding.theme` (jsonb) permite overrides finos de cualquier token al final.
 */
export function applyBranding(base: Colors, branding: TrainerBrandingRow | null): Colors {
  if (!branding) return base;

  const primary = branding.color_primary;
  const accent = branding.color_accent ?? primary ?? undefined;
  let next: Colors = base;

  if (primary) {
    const secondary = accent ?? next.primary.light;
    next = {
      ...next,
      background: branding.color_background ?? next.background,
      primary: {
        ...next.primary,
        default: primary,
        text: readableOn(branding.color_background ?? next.background, primary),
        light: secondary,
        dark: primary,
        deep: accent ?? next.primary.deep,
        muted: hexToRgba(primary, 0.15),
      },
      states: { ...next.states, success: primary },
      pillars: {
        training: primary,
        nutrition: secondary,
        progress: accent ?? primary,
      },
      gradients: {
        ...next.gradients,
        kinetic: [secondary, primary] as readonly [string, string],
        deep: [primary, next.gradients.deep[1]] as readonly [string, string],
      },
    };
  } else if (branding.color_background) {
    next = { ...next, background: branding.color_background };
  }

  return branding.theme ? deepMerge(next, branding.theme) : next;
}
