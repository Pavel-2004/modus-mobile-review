import type { UILanguage } from '@/config/i18n';

/** BCP 47 tag for `Intl` date/time formatting aligned with app UI language. */
export function bcp47LocaleFromUiLanguage(lang: UILanguage | string): string {
  if (lang === 'es') return 'es';
  if (lang === 'fr') return 'fr';
  return 'en-US';
}
