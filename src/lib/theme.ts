import {Appearance} from 'react-native';

// ─── Color Palettes ────────────────────────────────────────────────

export type ThemeMode = 'dark' | 'light' | 'system';

export interface ColorPalette {
  // Primary gradient
  primaryStart: string;
  primaryEnd: string;

  // Accent
  accent: string;
  accentLight: string;
  accentSoft: string;
  accentTint: string;
  accentBorder: string;

  // Backgrounds
  bgDark: string;
  bgCard: string;
  bgCardLight: string;
  bgInput: string;
  surfaceElevated: string;

  // Text
  textPrimary: string;
  textSecondary: string;
  textMuted: string;

  // Status
  success: string;
  successSoft: string;
  successBorder: string;
  warning: string;
  warningSoft: string;
  warningBorder: string;
  error: string;
  errorSoft: string;
  errorBorder: string;

  // Borders
  border: string;
  borderLight: string;

  // Overlay
  overlay: string;

  // Extras for gradient backgrounds on screens
  gradientMiddle: string;
  gradientEnd: string;
  heroGradient: [string, string];

  // Card shadow for light mode
  cardShadow: string;

  // Status bar style
  statusBar: 'light-content' | 'dark-content';

  // Whether this is dark mode (for conditional styling)
  isDark: boolean;
}

export const DARK_COLORS: ColorPalette = {
  // Primary brand: Warm Champagne Bronze
  primaryStart: '#C89F76',
  primaryEnd: '#A67C52',

  // Accent & Soft Accent
  accent: '#C89F76',
  accentLight: '#DFBC98',
  accentSoft: '#2E251C',
  accentTint: 'rgba(200, 159, 118, 0.13)',
  accentBorder: 'rgba(200, 159, 118, 0.30)',

  // Backgrounds: Warm Obsidian
  bgDark: '#11100F',
  bgCard: '#1B1917',
  bgCardLight: '#25221E',
  bgInput: '#161412',
  surfaceElevated: '#221F1C',

  // Text
  textPrimary: '#F5F2EC',
  textSecondary: '#A8A29A',
  textMuted: '#726C64',

  // Status
  success: '#629873',
  successSoft: 'rgba(98, 152, 115, 0.16)',
  successBorder: 'rgba(98, 152, 115, 0.36)',
  warning: '#DF8A32',
  warningSoft: 'rgba(223, 138, 50, 0.16)',
  warningBorder: 'rgba(223, 138, 50, 0.36)',
  error: '#D1625C',
  errorSoft: 'rgba(209, 98, 92, 0.16)',
  errorBorder: 'rgba(209, 98, 92, 0.36)',

  // Borders
  border: '#2E2B27',
  borderLight: '#433E38',

  // Overlay
  overlay: 'rgba(12, 11, 10, 0.86)',

  // Gradient backgrounds
  gradientMiddle: '#151311',
  gradientEnd: '#191715',
  heroGradient: ['#27211B', '#181614'],

  // Card shadow
  cardShadow: '#000000',

  statusBar: 'light-content',
  isDark: true,
};

export const LIGHT_COLORS: ColorPalette = {
  // Primary brand: Warm Espresso Bronze
  primaryStart: '#A67C52',
  primaryEnd: '#8B623B',

  // Accent & Soft Accent
  accent: '#A67C52',
  accentLight: '#BD946C',
  accentSoft: '#F1E6D9',
  accentTint: 'rgba(166, 124, 82, 0.09)',
  accentBorder: 'rgba(166, 124, 82, 0.28)',

  // Backgrounds: Warm Alabaster & Linen
  bgDark: '#FAF8F4',
  bgCard: '#FFFFFF',
  bgCardLight: '#F3EDE3',
  bgInput: '#F6F3ED',
  surfaceElevated: '#FFFFFF',

  // Text
  textPrimary: '#1E1D1B',
  textSecondary: '#66625C',
  textMuted: '#99938A',

  // Status
  success: '#3F7853',
  successSoft: 'rgba(63, 120, 83, 0.11)',
  successBorder: 'rgba(63, 120, 83, 0.28)',
  warning: '#BF6B19',
  warningSoft: 'rgba(191, 107, 25, 0.11)',
  warningBorder: 'rgba(191, 107, 25, 0.28)',
  error: '#B9443E',
  errorSoft: 'rgba(185, 68, 62, 0.10)',
  errorBorder: 'rgba(185, 68, 62, 0.28)',

  // Borders
  border: '#E7E1D7',
  borderLight: '#D8D0C4',

  // Overlay (dark scrim for proper modal contrast in light mode)
  overlay: 'rgba(24, 22, 20, 0.56)',

  // Gradient backgrounds
  gradientMiddle: '#F6F3EC',
  gradientEnd: '#F0ECE3',
  heroGradient: ['#2F2720', '#1E1915'],

  // Card shadow
  cardShadow: 'rgba(30, 29, 27, 0.08)',

  statusBar: 'dark-content',
  isDark: false,
};

/** Get the active palette based on mode */
export function getColors(mode: 'dark' | 'light'): ColorPalette {
  return mode === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}

/** Resolve system theme to actual mode */
export function resolveThemeMode(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'system') {
    return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
  }
  return mode;
}

// ─── Legacy alias for backwards compat during migration ────────────
export const COLORS = DARK_COLORS;

// ─── Design Tokens (theme-independent) ─────────────────────────────

export const FONTS = {
  thin: 'PlusJakartaSans-ExtraLight',
  extraLight: 'PlusJakartaSans-ExtraLight',
  light: 'PlusJakartaSans-Light',
  regular: 'PlusJakartaSans-Regular',
  medium: 'PlusJakartaSans-Medium',
  semiBold: 'PlusJakartaSans-SemiBold',
  bold: 'PlusJakartaSans-Bold',
  extraBold: 'PlusJakartaSans-ExtraBold',
  black: 'PlusJakartaSans-ExtraBold',
  italic: 'PlusJakartaSans-Italic',
  mediumItalic: 'PlusJakartaSans-MediumItalic',
  semiBoldItalic: 'PlusJakartaSans-SemiBoldItalic',
  boldItalic: 'PlusJakartaSans-BoldItalic',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
};

export const ICON_SIZES = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
  xxl: 32,
  hero: 48,
};

export const SHADOWS = {
  card: {
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  elevated: {
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  glow: (color: string) => ({
    shadowColor: color,
    shadowOffset: {width: 0, height: 0},
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 4,
  }),
  button: {
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
};

/** Tab bar constants with default values for backwards compatibility */
export const TAB_BAR = {
  height: 60,
  iconSize: ICON_SIZES.lg,
  labelSize: 11,
  backgroundColor: DARK_COLORS.bgCard,
  borderColor: DARK_COLORS.border,
  activeColor: DARK_COLORS.primaryStart,
  inactiveColor: DARK_COLORS.textMuted,
};



