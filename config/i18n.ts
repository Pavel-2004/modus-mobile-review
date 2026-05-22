import { I18n } from 'i18n-js';
import { getLocales } from 'expo-localization';
import en from '@/locales/en.json';
import es from '@/locales/es.json';
import fr from '@/locales/fr.json';

export const i18n = new I18n({ en, es, fr });

i18n.defaultLocale = 'en';
i18n.enableFallback = true;

const deviceLocale = getLocales()[0]?.languageCode || 'en';
const supportedLocales = ['en', 'es', 'fr'];
i18n.locale = supportedLocales.includes(deviceLocale) ? deviceLocale : 'en';

export type UILanguage = 'en' | 'es' | 'fr';
