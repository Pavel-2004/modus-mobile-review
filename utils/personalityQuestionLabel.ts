import { i18n } from '@/config/i18n';

/** Localized copy for TIPI / SSVS / BRS items when keys exist; otherwise API `content`. */
export function localizedPersonalityQuestion(
  kind: 'tipi' | 'ssvs' | 'brs',
  key: string,
  apiFallback: string
): string {
  const path = `personality.${kind}Q.${key}`;
  const translated = String(i18n.t(path));
  if (translated.startsWith('[missing')) return apiFallback;
  return translated;
}
