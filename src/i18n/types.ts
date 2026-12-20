import en from './locales/en';

export type TranslationKey = keyof typeof en;
export type TranslationDict = Record<TranslationKey, string>;
