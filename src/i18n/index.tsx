"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import en from "./en.json";
import ru from "./ru.json";
import uk from "./uk.json";

export type Locale = "en" | "ru" | "uk";

// Utility type for type-safe key usage — does not change t() API
export type TranslationKey = keyof typeof en;

const translations: Record<Locale, Record<string, string>> = { en, ru, uk };

type I18nContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

const detectLocale = (): Locale => {
  const lang = (typeof navigator !== "undefined" ? navigator.language : "") ?? "";
  if (lang.startsWith("ru")) return "ru";
  if (lang.startsWith("uk")) return "uk";
  return "en";
};

export const I18nProvider = ({ children }: { children: ReactNode }) => {
  // SSR default "en" — no hydration mismatch
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const stored = localStorage.getItem("locale") as Locale | null;
    if (stored && stored in translations) {
      // User previously chose a locale — apply it
      queueMicrotask(() => {
        setLocaleState(stored);
        document.documentElement.lang = stored;
      });
    } else {
      // First visit — auto-detect from browser; do NOT save to localStorage
      const detected = detectLocale();
      queueMicrotask(() => {
        setLocaleState(detected);
        document.documentElement.lang = detected;
      });
    }
  }, []);

  const setLocale = (l: Locale) => {
    localStorage.setItem("locale", l);
    setLocaleState(l);
    document.documentElement.lang = l;
  };

  const t = (key: string): string =>
    translations[locale][key] ?? translations.en[key] ?? key;

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useTranslation = (): I18nContextValue => {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useTranslation must be used within I18nProvider");
  return ctx;
};
