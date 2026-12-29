// Color tokens, typography, spacing, radii, shadows.
// Light + dark variants share a single key set so consumers never branch.
//
// Design philosophy: medical-grade calm. Dark teal for "shot day" so the
// app feels professional rather than gym-bro neon. Generous spacing,
// SF-style typography, soft shadows.

export const palette = {
  // Neutrals — warm alabaster light + true obsidian dark
  white: '#FFFFFF',
  black: '#000000',
  ivory50: '#F7F6F2',
  ivory100: '#EFECE6',
  ivory200: '#E6E2DA',
  ivory300: '#D4CFC5',
  obsidian950: '#0B0F13',
  obsidian900: '#141A21',
  obsidian800: '#1C242E',
  obsidian700: '#28323E',
  ink900: '#141A18',
  ink600: '#5F6B66',
  ink400: '#94A0AD',
  ink100: '#F4F6F8',
  grey50: '#F7F6F2',
  grey100: '#EFECE6',
  grey200: '#E6E2DA',
  grey300: '#D4CFC5',
  grey400: '#94A0AD',
  grey500: '#5F6B66',
  grey700: '#28323E',
  grey800: '#141A21',
  grey900: '#0B0F13',

  // Brand emerald-teal — calm, clinical, luminous
  teal500: '#0C8577',
  teal400: '#12A594',
  teal600: '#096B60',
  teal100: '#CCEEEA',
  teal900: '#053C36',

  // Semantic
  amber500: '#D97706',
  red500: '#DC2626',
  green500: '#059669',
} as const;

export interface ThemeColors {
  /** Page background. */
  bg: string;
  /** Card / surface background. */
  surface: string;
  /** Subtle muted surface (e.g. dim card behind primary card). */
  surfaceMuted: string;
  /** Primary brand color (tealable). */
  primary: string;
  /** Text on primary surface (white in both modes since teal is dark enough). */
  onPrimary: string;
  /** Primary text. */
  text: string;
  /** Secondary / muted text. */
  textMuted: string;
  /** Hairline divider. */
  border: string;
  /** Used for warning callouts (refill, side-effect alerts). */
  warning: string;
  /** Used for success states. */
  success: string;
  /** Used for danger / heavy side-effect callouts. */
  danger: string;
  /** Used for the body-diagram suggested-next pulsing ring. */
  highlight: string;
  /** Greyed-out injection zones (last week's site). */
  zoneStale: string;
}

export type ThemeMode = 'light' | 'dark';

export const lightColors: ThemeColors = {
  bg: palette.ivory50,
  surface: palette.white,
  surfaceMuted: palette.ivory100,
  primary: palette.teal500,
  onPrimary: palette.white,
  text: palette.ink900,
  textMuted: palette.ink600,
  border: palette.ivory200,
  warning: palette.amber500,
  success: palette.green500,
  danger: palette.red500,
  highlight: palette.teal500,
  zoneStale: palette.ivory300,
};

export const darkColors: ThemeColors = {
  bg: palette.obsidian950,
  surface: palette.obsidian900,
  surfaceMuted: palette.obsidian800,
  primary: palette.teal400,
  onPrimary: palette.white,
  text: palette.ink100,
  textMuted: palette.ink400,
  border: 'rgba(255, 255, 255, 0.08)',
  warning: '#F59E0B',
  success: '#10B981',
  danger: '#EF4444',
  highlight: palette.teal400,
  zoneStale: palette.obsidian700,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  '3xl': 48,
} as const;

export const radii = {
  sm: 6,
  md: 12,
  lg: 18,
  xl: 24,
  full: 999,
} as const;

export const typography = {
  // Sizes are RN-flat (no em); we rely on system font for that native feel.
  hero: { fontSize: 32, fontWeight: '700' as const, lineHeight: 38, letterSpacing: -0.6 },
  title: { fontSize: 24, fontWeight: '700' as const, lineHeight: 30, letterSpacing: -0.4 },
  heading: { fontSize: 18, fontWeight: '600' as const, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontSize: 16, fontWeight: '400' as const, lineHeight: 22 },
  bodyMedium: { fontSize: 16, fontWeight: '500' as const, lineHeight: 22 },
  caption: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
  captionMedium: { fontSize: 13, fontWeight: '500' as const, lineHeight: 18 },
  button: { fontSize: 16, fontWeight: '600' as const, lineHeight: 22 },
} as const;

export interface Theme {
  mode: ThemeMode;
  colors: ThemeColors;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
}

export const lightTheme: Theme = {
  mode: 'light',
  colors: lightColors,
  spacing,
  radii,
  typography,
};

export const darkTheme: Theme = {
  mode: 'dark',
  colors: darkColors,
  spacing,
  radii,
  typography,
};
