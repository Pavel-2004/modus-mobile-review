import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from 'react';
import { i18n, UILanguage } from '@/config/i18n';

type ThemeOption = 'dark';
type TranscriptFontSize = 'small' | 'medium' | 'large';

interface SettingsContextValue {
  theme: ThemeOption;
  setTheme: (theme: ThemeOption) => void;
  transcriptFontSize: TranscriptFontSize;
  setTranscriptFontSize: (size: TranscriptFontSize) => void;
  uiLanguage: UILanguage;
  setUILanguage: (language: UILanguage) => void;
  isLoaded: boolean;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

const STORAGE_KEYS = {
  theme: 'settings.theme',
  transcriptFontSize: 'settings.transcriptFontSize',
  uiLanguage: 'settings.uiLanguage',
};

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeOption>('dark');
  const [transcriptFontSize, setTranscriptFontSizeState] = useState<TranscriptFontSize>('medium');
  const [uiLanguage, setUILanguageState] = useState<UILanguage>('en');
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const [storedTheme, storedFontSize, storedUILanguage] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.theme),
          AsyncStorage.getItem(STORAGE_KEYS.transcriptFontSize),
          AsyncStorage.getItem(STORAGE_KEYS.uiLanguage),
        ]);

        if (storedTheme === 'dark') {
          setThemeState('dark');
        }

        if (storedFontSize === 'small' || storedFontSize === 'medium' || storedFontSize === 'large') {
          setTranscriptFontSizeState(storedFontSize);
        }

        if (storedUILanguage === 'en' || storedUILanguage === 'es' || storedUILanguage === 'fr') {
          setUILanguageState(storedUILanguage);
          i18n.locale = storedUILanguage;
        } else {
          i18n.locale = 'en';
        }
      } catch (error) {
        console.warn('Failed to load settings', error);
      } finally {
        setIsLoaded(true);
      }
    };

    loadSettings();
  }, []);

  const setTheme = useCallback(async (nextTheme: ThemeOption) => {
    setThemeState(nextTheme);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.theme, nextTheme);
    } catch (error) {
      console.warn('Failed to persist theme', error);
    }
  }, []);

  const setTranscriptFontSize = useCallback(async (size: TranscriptFontSize) => {
    setTranscriptFontSizeState(size);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.transcriptFontSize, size);
    } catch (error) {
      console.warn('Failed to persist transcript font size', error);
    }
  }, []);

  const setUILanguage = useCallback(async (language: UILanguage) => {
    setUILanguageState(language);
    i18n.locale = language;
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.uiLanguage, language);
    } catch (error) {
      console.warn('Failed to persist UI language', error);
    }
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({
      theme,
      setTheme,
      transcriptFontSize,
      setTranscriptFontSize,
      uiLanguage,
      setUILanguage,
      isLoaded,
    }),
    [theme, setTheme, transcriptFontSize, setTranscriptFontSize, uiLanguage, setUILanguage, isLoaded],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export const useSettings = (): SettingsContextValue => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
