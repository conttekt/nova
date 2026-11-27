import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import ur from './ur.json';
import type { LanguageCode } from '@/src/types/nova';

export function applyDocumentLanguage(lang: LanguageCode): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === 'ur' ? 'rtl' : 'ltr';
}

const storedLang =
  typeof localStorage !== 'undefined' && localStorage.getItem('nova_lang') === 'ur'
    ? 'ur'
    : 'en';

applyDocumentLanguage(storedLang);

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ur: { translation: ur },
  },
  lng: storedLang,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
