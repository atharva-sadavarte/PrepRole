import en from './locales/en';
import hi from './locales/hi';
import mr from './locales/mr';
import ta from './locales/ta';
import te from './locales/te';
import bn from './locales/bn';
import gu from './locales/gu';
import kn from './locales/kn';
import ml from './locales/ml';
import pa from './locales/pa';
import orLocale from './locales/or';
import asLocale from './locales/as';
import es from './locales/es';
import fr from './locales/fr';
import de from './locales/de';
import {
  DEFAULT_LANGUAGE_CODE,
  LocaleKey,
  getLocaleKey,
} from './languages';
import type {TranslationDict, TranslationKey} from './types';

export type {TranslationKey, TranslationDict};

export const LOCALE_DICTIONARIES: Record<LocaleKey, TranslationDict> = {
  en,
  hi,
  mr,
  ta,
  te,
  bn,
  gu,
  kn,
  ml,
  pa,
  or: orLocale,
  as: asLocale,
  es,
  fr,
  de,
};

let activeLanguageCode: string = DEFAULT_LANGUAGE_CODE;

export function setActiveLanguageCode(code: string): void {
  activeLanguageCode = code || DEFAULT_LANGUAGE_CODE;
}

export function getActiveLanguageCode(): string {
  return activeLanguageCode;
}

/**
 * Translates a key for a given BCP-47 language code with `{{param}}` interpolation.
 */
export function translate(
  languageCode: string | null | undefined,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const localeKey = getLocaleKey(languageCode || activeLanguageCode);
  const dict = LOCALE_DICTIONARIES[localeKey] || en;
  let text = dict[key] || en[key] || key;

  if (params) {
    Object.keys(params).forEach(paramKey => {
      const value = String(params[paramKey]);
      text = text.split(`{{${paramKey}}}`).join(value);
    });
  }

  return text;
}

/**
 * Translates a key using the currently active app language (usable outside React components).
 */
export function tCurrent(
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  return translate(activeLanguageCode, key, params);
}
