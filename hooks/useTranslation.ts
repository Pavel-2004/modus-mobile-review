import { useCallback, useEffect, useState } from 'react';
import { i18n } from '@/config/i18n';
import { useSettings } from '@/contexts/SettingsContext';

export function useTranslation() {
  const { uiLanguage } = useSettings();
  const [, forceUpdate] = useState(0);

  /**
   * `i18n.locale` must match Settings on every render before any `t()` runs.
   * The previous device default from `config/i18n.ts` can otherwise disagree with
   * `uiLanguage` until `useEffect` runs, causing missing-translation messages on first paint.
   */
  if (i18n.locale !== uiLanguage) {
    i18n.locale = uiLanguage;
  }

  useEffect(() => {
    i18n.locale = uiLanguage;
    forceUpdate(prev => prev + 1);
  }, [uiLanguage]);

  /** Stable across re-renders when `uiLanguage` is unchanged — avoids effect storms (e.g. useFocusEffect([loadMeetings]) where loadMeetings depends on `t`). */
  const t = useCallback((key: string, options?: Record<string, any>) => i18n.t(key, options), [uiLanguage]);

  return {
    t,
    locale: i18n.locale,
  };
}
