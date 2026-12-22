/**
 * 색 계산: WCAG 대비, 사용자 테마 3색 계산, 지도 바다색 자동 보정.
 */
export interface CustomTheme {
  bg: string;
  fg: string;
  accent: string;
}

export const HEX_RE = /^#[0-9a-f]{6}$/i;
export const AA_TEXT = 4.5;
export const AA_UI = 3;
export const AAA_TEXT = 7;

type Rgb = [number, number, number];

function rgb(hex: string): Rgb {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
}

export function mix(a: string, b: string, p: number): string {
  const A = rgb(a);
  const B = rgb(b);
  return toHex([0, 1, 2].map((i) => A[i] * p + B[i] * (1 - p)) as Rgb);
}

export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function isDark(bg: string): boolean {
  return contrast(bg, '#ffffff') > contrast(bg, '#000000');
}

function fitToward(color: string, toward: string, against: string[], target: number): string {
  for (let p = 0; p <= 1.0001; p += 0.05) {
    const c = mix(toward, color, Math.min(1, p));
    if (against.every((a) => contrast(c, a) >= target)) return c;
  }
  return toward;
}

export function fitContrast(color: string, against: string, target: number): string {
  return fitToward(color, isDark(against) ? '#ffffff' : '#000000', [against], target);
}

export function autoFg(bg: string): string {
  return isDark(bg) ? fitContrast(mix('#ffffff', bg, 0.9), bg, AAA_TEXT) : fitContrast(mix('#000000', bg, 0.86), bg, AAA_TEXT);
}

function toHsl([r, g, b]: Rgb): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h / 6, s, l];
}

function fromHsl(h: number, s: number, l: number): Rgb {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const ch = (t: number) => {
    const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  return [ch(h + 1 / 3) * 255, ch(h) * 255, ch(h - 1 / 3) * 255];
}

export function autoAccent(accent: string, bg: string): string {
  if (contrast(accent, bg) >= AA_TEXT) return accent;
  const [h, s, l] = toHsl(rgb(accent));
  const step = isDark(bg) ? 0.02 : -0.02;
  for (let i = 1; i <= 50; i++) {
    const nl = Math.min(1, Math.max(0, l + step * i));
    const c = toHex(fromHsl(h, s, nl));
    if (contrast(c, bg) >= AA_TEXT) return c;
    if (nl === 0 || nl === 1) break;
  }
  return fitContrast(accent, bg, AA_TEXT);
}

export const CUSTOM_VARS = [
  '--bg', '--surface', '--sunken', '--line', '--fg', '--muted', '--active', '--scrim',
  '--day-sun', '--day-sat', '--accent-theme', '--alert', '--danger', '--on-danger', '--map-sea-theme', '--map-edge', '--map-alert',
] as const;

export const SEA_LAND = { light: 1.3, dark: 2 } as const;
export const SKY = { light: '#add2ec', dark: '#2d536e' } as const;

export interface SeaContext {
  dark: boolean;
  land: string;
  marks: string[];
  muted: string;
  surface: string;
}

export function fitSea(base: string, ctx: SeaContext): string {
  if (![base, ctx.land, ctx.muted, ctx.surface, ...ctx.marks].every((x) => HEX_RE.test(x))) return base;
  const landMin = SEA_LAND[ctx.dark ? 'dark' : 'light'];
  const landOk = (c: string) => contrast(c, ctx.land) >= landMin;
  const marksOk = (c: string, marks: string[]) => marks.every((m) => contrast(c, m) >= AA_UI);
  const textOk = (c: string) => contrast(ctx.muted, mix(ctx.surface, c, 0.75)) >= AA_TEXT;
  const tiers = [
    (c: string) => landOk(c) && marksOk(c, ctx.marks) && textOk(c),
    (c: string) => landOk(c) && marksOk(c, ctx.marks.slice(0, 1)),
    landOk,
  ];
  const [h, s, l0] = toHsl(rgb(base));
  const steps = Array.from({ length: 201 }, (_, i) => i / 200).sort((a, b) => Math.abs(a - l0) - Math.abs(b - l0));
  for (const ok of tiers) {
    if (ok(base)) return base;
    for (const l of steps) {
      const c = toHex(fromHsl(h, s, l));
      if (ok(c)) return c;
    }
  }
  return base;
}

export function deriveTheme(c: CustomTheme): Record<string, string> {
  const dark = isDark(c.bg);
  const { bg, fg } = c;
  const surface = dark ? mix(fg, bg, 0.05) : mix('#ffffff', bg, 0.6);
  const sunken = dark ? mix('#000000', bg, 0.3) : mix(fg, bg, 0.06);
  const grounds = [bg, surface, sunken];
  const away = dark ? '#ffffff' : '#000000';
  const fit = (base: string) => fitToward(base, away, grounds, AA_TEXT);
  const alert = fit(dark ? '#ff8a80' : '#c62828');
  const muted = fitToward(mix(fg, bg, 0.62), fg, grounds, AA_TEXT);
  const sea = fitSea(dark ? SKY.dark : SKY.light, { dark, land: sunken, marks: [alert, c.accent], muted, surface });
  return {
    '--bg': bg,
    '--surface': surface,
    '--sunken': sunken,
    '--line': mix(fg, bg, dark ? 0.16 : 0.15),
    '--fg': fg,
    '--muted': muted,
    '--active': mix(fg, bg, dark ? 0.12 : 0.1),
    '--scrim': dark ? 'rgba(0, 0, 0, 0.6)' : 'rgba(0, 0, 0, 0.42)',
    '--day-sun': fit(dark ? '#f0958d' : '#b3261e'),
    '--day-sat': fit(dark ? '#8fb4ef' : '#2456a6'),
    '--accent-theme': c.accent,
    '--alert': alert,
    '--danger': fit(dark ? '#ff8a80' : '#c62828'),
    '--on-danger': dark ? '#000000' : '#ffffff',
    '--map-sea-theme': sea,
    '--map-edge': surface,
    '--map-alert': dark ? '#d32f2f' : alert,
    'color-scheme': dark ? 'dark' : 'light',
  };
}

export function themeChecks(c: CustomTheme) {
  const fgBg = contrast(c.fg, c.bg);
  const accentBg = contrast(c.accent, c.bg);
  return { fgBg, accentBg, fgOk: fgBg >= AA_TEXT, accentOk: accentBg >= AA_UI };
}
