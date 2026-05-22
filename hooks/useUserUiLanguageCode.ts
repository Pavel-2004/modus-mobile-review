import { i18n } from '@/config/i18n';
import { useSettings } from '@/contexts/SettingsContext';

/**
 * Desktop parity: active app locale (i18n) first, then persisted settings.uiLanguage, then en.
 */
export function useUserUiLanguageCode(): string {
  const { uiLanguage } = useSettings();
  const fromI18n = String(i18n.locale ?? '').trim();
  if (fromI18n) return fromI18n;
  const explicit = typeof uiLanguage === 'string' ? uiLanguage.trim() : '';
  if (explicit) return explicit;
  return 'en';
}

