import { useSettings } from '@/contexts/SettingsContext';
import { useMemo } from 'react';
import { bcp47LocaleFromUiLanguage } from '@/utils/dateLocale';

/** Locale tag for `toLocaleDateString` / `toLocaleTimeString` from Settings UI language. */
export function useDateLocaleTag(): string {
  const { uiLanguage } = useSettings();
  return useMemo(() => bcp47LocaleFromUiLanguage(uiLanguage), [uiLanguage]);
}
