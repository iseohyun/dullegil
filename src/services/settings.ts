import { createContext, useContext } from 'react';
import type { PrefetchMode } from './geo-store';
import { CUSTOM_VARS, HEX_RE, SKY, deriveTheme, fitSea, isDark, type CustomTheme } from './themeColors';

export const THEME_IDS = [
  'system', 'light', 'dark', 'gray', 'navy', 'contrast',
  'brown', 'gold', 'purple', 'ivory', 'pink', 'custom',
] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const THEME_LABELS: Record<ThemeId, string> = {
  system: '시스템',
  light: '밝게',
  dark: '어둡게',
  gray: '스톤',
  navy: '네이비',
  contrast: '고대비',
  brown: '브라운',
  gold: '골드',
  purple: '퍼플',
  ivory: '아이보리',
  pink: '핑크',
  custom: '사용자',
};

export type FontKind = 'default' | 'sans' | 'serif';
export type RailSide = 'left' | 'right';
export type SeaKind = 'theme' | 'blue' | 'teal' | 'gray' | 'custom';
export type MapAppKind = 'naver' | 'kakao' | 'google' | 'apple';
export type MapModeKind = 'region' | 'leaflet';
export type MapLayoutKind = 'auto' | 'vertical' | 'split';

export interface Settings {
  theme: ThemeId;
  customTheme: CustomTheme;
  textScale: number;
  font: FontKind;
  railSide: RailSide;
  accent: string; // '' = 테마 기본
  panelOpen: boolean;
  panelWidth: number;
  sea: SeaKind;
  customSea: { light: string; dark: string };
  mapPrefetch: PrefetchMode;
  mapApp: MapAppKind;
  mapMode: MapModeKind;
  mapRoads: 0 | 1 | 2;
  mapShowLegend: boolean;
  mapShowTitlebar: boolean;
  mapFontScale: number;
  mapLayout: MapLayoutKind;
  mapVerticalOrder: 'map-first' | 'list-first';
  mapSplitSide: 'left' | 'right';
  mapPinned: boolean;
  yearShowWeekday: boolean;
  yearShowMonthUnit: boolean;
  yearShowHoliday: boolean;
  trailBase: string;
}

export const DEFAULT_CUSTOM_THEME: CustomTheme = { bg: '#edf5f2', fg: '#14302a', accent: '#0d7a6b' };
export const DEFAULT_TRAIL_BASE = 'https://iseohyun.github.io/trail/';

export const DEFAULTS: Settings = {
  theme: 'system',
  customTheme: DEFAULT_CUSTOM_THEME,
  textScale: 1,
  font: 'default',
  railSide: 'right',
  accent: '',
  panelOpen: true,
  panelWidth: 260,
  sea: 'theme',
  customSea: { light: SKY.light, dark: SKY.dark },
  mapPrefetch: 'wifi',
  mapApp: 'naver',
  mapMode: 'region',
  mapRoads: 1,
  mapShowLegend: true,
  mapShowTitlebar: true,
  mapFontScale: 1,
  mapLayout: 'auto',
  mapVerticalOrder: 'map-first',
  mapSplitSide: 'left',
  mapPinned: false,
  yearShowWeekday: true,
  yearShowMonthUnit: true,
  yearShowHoliday: true,
  trailBase: DEFAULT_TRAIL_BASE,
};

const STORAGE_KEY = 'dullegil_settings_v1';

const FONTS: Record<FontKind, string> = {
  default: "'IBM Plex Sans KR', 'Malgun Gothic', '맑은 고딕', system-ui, sans-serif",
  sans: "'Noto Sans KR', 'Malgun Gothic', '맑은 고딕', system-ui, sans-serif",
  serif: "'Noto Serif KR', 'Batang', '바탕', Georgia, serif",
};

const SEA_SWATCH = {
  blue: { light: '#a3c0f0', dark: '#2a4f8a' },
  teal: { light: '#a3d9d6', dark: '#24605f' },
  gray: { light: '#c3c8cc', dark: '#4a5054' },
} as const;

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const p = JSON.parse(raw) as Partial<Settings>;
    const theme = THEME_IDS.includes(p.theme as ThemeId) ? (p.theme as ThemeId) : DEFAULTS.theme;
    const ct = p.customTheme;
    const customTheme: CustomTheme =
      ct && HEX_RE.test(ct.bg) && HEX_RE.test(ct.fg) && HEX_RE.test(ct.accent) ? ct : DEFAULT_CUSTOM_THEME;
    const cs = p.customSea;
    const customSea = cs && HEX_RE.test(cs.light) && HEX_RE.test(cs.dark) ? cs : DEFAULTS.customSea;
    return {
      ...DEFAULTS,
      ...p,
      theme,
      customTheme,
      customSea,
      textScale: typeof p.textScale === 'number' && p.textScale >= 0.75 && p.textScale <= 1.5 ? p.textScale : DEFAULTS.textScale,
      mapFontScale: typeof p.mapFontScale === 'number' && p.mapFontScale >= 0.7 && p.mapFontScale <= 1.6 ? p.mapFontScale : DEFAULTS.mapFontScale,
      panelWidth: typeof p.panelWidth === 'number' && p.panelWidth >= 180 && p.panelWidth <= 480 ? p.panelWidth : DEFAULTS.panelWidth,
      railSide: p.railSide === 'left' || p.railSide === 'right' ? p.railSide : DEFAULTS.railSide,
      mapRoads: p.mapRoads === 0 || p.mapRoads === 1 || p.mapRoads === 2 ? p.mapRoads : DEFAULTS.mapRoads,
      trailBase: typeof p.trailBase === 'string' && p.trailBase.trim() ? p.trailBase.trim() : DEFAULT_TRAIL_BASE,
    };
  } catch (err) {
    console.warn('[dullegil] 설정 읽기 실패, 기본값 사용', err);
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch (err) {
    console.warn('[dullegil] 설정 저장 실패', err);
  }
}

export function applyLook(s: Settings) {
  const root = document.documentElement;
  for (const v of CUSTOM_VARS) root.style.removeProperty(v);
  root.style.removeProperty('color-scheme');
  root.style.removeProperty('--map-sea');
  root.removeAttribute('data-tone');

  if (s.theme === 'system') {
    root.removeAttribute('data-skin');
  } else if (s.theme === 'custom') {
    root.setAttribute('data-skin', 'custom');
    const derived = deriveTheme(s.customTheme);
    for (const [k, v] of Object.entries(derived)) root.style.setProperty(k, v);
    if (isDark(s.customTheme.bg)) root.setAttribute('data-tone', 'dark');
  } else {
    root.setAttribute('data-skin', s.theme);
  }

  root.style.setProperty('--text-scale', String(s.textScale));
  root.style.setProperty('--font-body', FONTS[s.font] ?? FONTS.default);
  if (s.accent && HEX_RE.test(s.accent)) root.style.setProperty('--accent', s.accent);
  else root.style.removeProperty('--accent');

  // 바다색 적용
  if (s.sea !== 'theme') {
    const cs = getComputedStyle(root);
    const dark = cs.colorScheme.includes('dark') || (s.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (s.sea === 'custom') {
      root.style.setProperty('--map-sea', dark ? s.customSea.dark : s.customSea.light);
    } else {
      const base = SEA_SWATCH[s.sea][dark ? 'dark' : 'light'];
      const land = cs.getPropertyValue('--sunken').trim();
      const surface = cs.getPropertyValue('--surface').trim();
      const muted = cs.getPropertyValue('--muted').trim();
      const alert = cs.getPropertyValue('--alert').trim();
      const accent = cs.getPropertyValue('--accent').trim();
      const fitted = HEX_RE.test(land) ? fitSea(base, { dark, land, surface, muted, marks: [alert, accent] }) : base;
      root.style.setProperty('--map-sea', fitted);
    }
  }

  // 모바일 시스템 막대 색 동기화
  const sunken = getComputedStyle(root).getPropertyValue('--sunken').trim();
  if (sunken) {
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => { m.content = sunken; });
  }
}

export interface SettingsContextValue {
  settings: Settings;
  patch: (partial: Partial<Settings>) => void;
  reset: () => void;
}

export const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULTS,
  patch: () => {},
  reset: () => {},
});

export const useSettings = () => useContext(SettingsContext);
