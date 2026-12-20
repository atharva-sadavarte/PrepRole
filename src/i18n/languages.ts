export type LocaleKey =
  | 'en'
  | 'hi'
  | 'mr'
  | 'ta'
  | 'te'
  | 'bn'
  | 'gu'
  | 'kn'
  | 'ml'
  | 'pa'
  | 'or'
  | 'as'
  | 'es'
  | 'fr'
  | 'de';

export interface LanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  shortCode: string;
  localeKey: LocaleKey;
  region: 'india' | 'global';
  promptName: string;
}

export const DEFAULT_LANGUAGE_CODE = 'en-IN';

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  // India Local Languages & Indian English
  {
    code: 'en-IN',
    label: 'English (India)',
    nativeLabel: 'English (India)',
    shortCode: 'EN-IN',
    localeKey: 'en',
    region: 'india',
    promptName: 'English (India)',
  },
  {
    code: 'hi-IN',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    shortCode: 'HI',
    localeKey: 'hi',
    region: 'india',
    promptName: 'Hindi (हिन्दी, Devanagari script)',
  },
  {
    code: 'mr-IN',
    label: 'Marathi',
    nativeLabel: 'मराठी',
    shortCode: 'MR',
    localeKey: 'mr',
    region: 'india',
    promptName: 'Marathi (मराठी, Devanagari script)',
  },
  {
    code: 'ta-IN',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    shortCode: 'TA',
    localeKey: 'ta',
    region: 'india',
    promptName: 'Tamil (தமிழ், Tamil script)',
  },
  {
    code: 'te-IN',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    shortCode: 'TE',
    localeKey: 'te',
    region: 'india',
    promptName: 'Telugu (తెలుగు, Telugu script)',
  },
  {
    code: 'bn-IN',
    label: 'Bengali',
    nativeLabel: 'বাংলা',
    shortCode: 'BN',
    localeKey: 'bn',
    region: 'india',
    promptName: 'Bengali (বাংলা, Bengali script)',
  },
  {
    code: 'gu-IN',
    label: 'Gujarati',
    nativeLabel: 'ગુજરાતી',
    shortCode: 'GU',
    localeKey: 'gu',
    region: 'india',
    promptName: 'Gujarati (ગુજરાતી, Gujarati script)',
  },
  {
    code: 'kn-IN',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    shortCode: 'KN',
    localeKey: 'kn',
    region: 'india',
    promptName: 'Kannada (ಕನ್ನಡ, Kannada script)',
  },
  {
    code: 'ml-IN',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം',
    shortCode: 'ML',
    localeKey: 'ml',
    region: 'india',
    promptName: 'Malayalam (മലയാളം, Malayalam script)',
  },
  {
    code: 'pa-IN',
    label: 'Punjabi',
    nativeLabel: 'ਪੰਜਾਬੀ',
    shortCode: 'PA',
    localeKey: 'pa',
    region: 'india',
    promptName: 'Punjabi (ਪੰਜਾਬੀ, Gurmukhi script)',
  },
  {
    code: 'or-IN',
    label: 'Odia',
    nativeLabel: 'ଓଡ଼ିଆ',
    shortCode: 'OR',
    localeKey: 'or',
    region: 'india',
    promptName: 'Odia (ଓଡ଼ିଆ, Odia script)',
  },
  {
    code: 'as-IN',
    label: 'Assamese',
    nativeLabel: 'অসমীয়া',
    shortCode: 'AS',
    localeKey: 'as',
    region: 'india',
    promptName: 'Assamese (অসমীয়া, Assamese script)',
  },
  // Global Interview Coach & Pitch Languages
  {
    code: 'en-US',
    label: 'English (US)',
    nativeLabel: 'English (US)',
    shortCode: 'EN-US',
    localeKey: 'en',
    region: 'global',
    promptName: 'English (US)',
  },
  {
    code: 'es-ES',
    label: 'Spanish',
    nativeLabel: 'Español',
    shortCode: 'ES',
    localeKey: 'es',
    region: 'global',
    promptName: 'Spanish (Español)',
  },
  {
    code: 'fr-FR',
    label: 'French',
    nativeLabel: 'Français',
    shortCode: 'FR',
    localeKey: 'fr',
    region: 'global',
    promptName: 'French (Français)',
  },
  {
    code: 'de-DE',
    label: 'German',
    nativeLabel: 'Deutsch',
    shortCode: 'DE',
    localeKey: 'de',
    region: 'global',
    promptName: 'German (Deutsch)',
  },
];

export function findLanguageOption(code?: string | null): LanguageOption {
  if (!code) {
    return SUPPORTED_LANGUAGES[0];
  }
  const exact = SUPPORTED_LANGUAGES.find(l => l.code === code);
  if (exact) {
    return exact;
  }
  const base = code.split('-')[0]?.toLowerCase();
  const byBase = SUPPORTED_LANGUAGES.find(
    l => l.localeKey === base || l.code.toLowerCase().startsWith(base),
  );
  return byBase || SUPPORTED_LANGUAGES[0];
}

export function getLanguagePromptName(code?: string | null): string {
  return findLanguageOption(code).promptName;
}

export function getLocaleKey(code?: string | null): LocaleKey {
  return findLanguageOption(code).localeKey;
}
