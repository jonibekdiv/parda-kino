// Til (uz/ru/en) va mavzu (dark/light) konteksti
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DICT, LANGS } from './i18n.js';

const UiContext = createContext(null);
export const useUi = () => useContext(UiContext);

const stored = (key, fallback) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};

export function UiProvider({ children }) {
  const [lang, setLang] = useState(() => stored('lang', 'uz'));
  const [theme, setTheme] = useState(() => stored('theme', window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('lang', lang);
  }, [lang]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  const index = Math.max(0, LANGS.indexOf(lang));
  const t = useCallback((key) => DICT[key]?.[index] ?? key, [index]);

  const value = useMemo(() => ({
    lang, setLang, theme, toggleTheme: () => setTheme((v) => (v === 'dark' ? 'light' : 'dark')), t,
    genreName: (g) => g[lang] ?? g.uz,
    description: (m) => ({ uz: m.descriptionUz, ru: m.descriptionRu, en: m.descriptionEn }[lang] || m.descriptionUz || m.descriptionEn),
    // server xabarlari o'zbekcha; boshqa tillarda xato kodi bo'yicha tarjima qilinadi
    errorText: (error) => {
      const data = error?.response?.data;
      if (!error?.response) return t('err.network');
      if (lang === 'uz') return data?.error || t('err.generic');
      return DICT[`err.${data?.code}`]?.[index] ?? t('err.generic');
    },
    date: (v) => new Date(v).toLocaleDateString({ uz: 'uz-UZ', ru: 'ru-RU', en: 'en-GB' }[lang]),
  }), [lang, theme, t, index]);

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useSeo(title, description) {
  useEffect(() => {
    if (!title) return;
    document.title = `${title} — Parda`;
    if (description) document.querySelector('meta[name="description"]')?.setAttribute('content', description.slice(0, 200));
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) canonical = document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'canonical' }));
    canonical.href = window.location.origin + window.location.pathname;
  }, [title, description]);
}
