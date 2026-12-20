import {
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE_CODE,
  findLanguageOption,
  getLanguagePromptName,
  getLocaleKey,
} from '../src/i18n/languages';
import {
  LOCALE_DICTIONARIES,
  TranslationKey,
  translate,
  setActiveLanguageCode,
  getActiveLanguageCode,
  tCurrent,
} from '../src/i18n';
import en from '../src/i18n/locales/en';
import {AVAILABLE_LANGUAGES} from '../src/types/interviewCoach';

const INDIA_LOCAL_CODES = [
  'en-IN',
  'hi-IN',
  'mr-IN',
  'ta-IN',
  'te-IN',
  'bn-IN',
  'gu-IN',
  'kn-IN',
  'ml-IN',
  'pa-IN',
  'or-IN',
  'as-IN',
];

const GLOBAL_CODES = ['en-US', 'es-ES', 'fr-FR', 'de-DE'];

function extractPlaceholders(text: string): string[] {
  const matches = text.match(/\{\{[a-zA-Z0-9_]+\}\}/g) || [];
  return [...matches].sort();
}

describe('i18n Multi-Language Translations', () => {
  test('includes all 12 India local languages and 4 global languages', () => {
    const codes = SUPPORTED_LANGUAGES.map(l => l.code);
    for (const c of INDIA_LOCAL_CODES) {
      expect(codes).toContain(c);
    }
    for (const c of GLOBAL_CODES) {
      expect(codes).toContain(c);
    }
    expect(DEFAULT_LANGUAGE_CODE).toBe('en-IN');
    expect(AVAILABLE_LANGUAGES).toHaveLength(SUPPORTED_LANGUAGES.length);
  });

  test('every supported language resolves a valid locale dictionary', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const dict = LOCALE_DICTIONARIES[lang.localeKey];
      expect(dict).toBeDefined();
      expect(getLocaleKey(lang.code)).toBe(lang.localeKey);
      expect(findLanguageOption(lang.code).code).toBe(lang.code);
      expect(getLanguagePromptName(lang.code).length).toBeGreaterThan(3);
    }
  });

  test('every locale dictionary matches all master keys with non-empty strings and matching placeholders', () => {
    const masterKeys = Object.keys(en) as TranslationKey[];
    expect(masterKeys.length).toBeGreaterThan(400);

    for (const [localeKey, dict] of Object.entries(LOCALE_DICTIONARIES)) {
      const keys = Object.keys(dict).sort();
      expect(keys).toEqual([...masterKeys].sort());

      for (const k of masterKeys) {
        const val = dict[k];
        expect(typeof val).toBe('string');
        expect(val.trim().length).toBeGreaterThan(0);

        const expectedVars = extractPlaceholders(en[k]);
        const actualVars = extractPlaceholders(val);
        if (JSON.stringify(actualVars) !== JSON.stringify(expectedVars)) {
          throw new Error(
            `Placeholder mismatch in ${localeKey} for key "${k}": expected ${expectedVars.join(
              ',',
            )}, got ${actualVars.join(',')}`,
          );
        }
      }
    }
  });

  test('interpolates parameters and tracks active language state properly', () => {
    expect(translate('hi-IN', 'dashboard.credits', {count: 3})).toContain('3');
    expect(translate('mr-IN', 'tabs.home')).toBe(LOCALE_DICTIONARIES.mr['tabs.home']);
    expect(translate('es-ES', 'tabs.profile')).toBe('Perfil');

    setActiveLanguageCode('ta-IN');
    expect(getActiveLanguageCode()).toBe('ta-IN');
    expect(tCurrent('tabs.home')).toBe(LOCALE_DICTIONARIES.ta['tabs.home']);

    // Unknown language safely falls back to DEFAULT_LANGUAGE_CODE (en-IN)
    expect(translate('zz-ZZ', 'splash.tagline')).toBe('Ace your next interview');

    setActiveLanguageCode(DEFAULT_LANGUAGE_CODE);
  });
});
