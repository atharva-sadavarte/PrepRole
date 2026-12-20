import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  ReactNode,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_LANGUAGE_CODE,
  LanguageOption,
  LocaleKey,
  findLanguageOption,
} from '../i18n/languages';
import {
  TranslationKey,
  setActiveLanguageCode,
  translate,
} from '../i18n';

const STORAGE_KEY = '@preprole_app_language';

export interface LanguageContextType {
  language: string;
  localeKey: LocaleKey;
  languageOption: LanguageOption;
  setLanguage: (code: string) => Promise<void>;
  t: (
    key: TranslationKey,
    params?: Record<string, string | number>,
  ) => string;
}

const defaultOption = findLanguageOption(DEFAULT_LANGUAGE_CODE);

const LanguageContext = createContext<LanguageContextType>({
  language: DEFAULT_LANGUAGE_CODE,
  localeKey: defaultOption.localeKey,
  languageOption: defaultOption,
  setLanguage: async () => {},
  t: (key, params) => translate(DEFAULT_LANGUAGE_CODE, key, params),
});

export const LanguageProvider: React.FC<{children: ReactNode}> = ({
  children,
}) => {
  const [language, setLanguageState] = useState<string>(DEFAULT_LANGUAGE_CODE);

  useEffect(() => {
    const loadLanguage = async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved) {
          const opt = findLanguageOption(saved);
          setActiveLanguageCode(opt.code);
          setLanguageState(opt.code);
        }
      } catch (err) {
        console.warn('Failed to load language preference:', err);
      }
    };
    loadLanguage();
  }, []);

  const setLanguage = useCallback(async (code: string) => {
    const opt = findLanguageOption(code);
    setActiveLanguageCode(opt.code);
    setLanguageState(opt.code);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, opt.code);
    } catch (err) {
      console.warn('Failed to persist language preference:', err);
    }
  }, []);

  const languageOption = useMemo(
    () => findLanguageOption(language),
    [language],
  );

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(language, key, params),
    [language],
  );

  const value = useMemo<LanguageContextType>(
    () => ({
      language,
      localeKey: languageOption.localeKey,
      languageOption,
      setLanguage,
      t,
    }),
    [language, languageOption, setLanguage, t],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => useContext(LanguageContext);
