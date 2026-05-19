"use client";

import { useState, useEffect, useRef } from "react";
import { useTranslation, type Locale } from "@/i18n";

const LOCALES: Locale[] = ["en", "ru", "uk"];

export const LanguageSwitcher = () => {
  const { locale, setLocale, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title={t(`lang.${locale}`)}
        className="w-10 h-8 rounded-md flex items-center justify-center text-[10px] font-semibold text-[#3d3d3d] hover:text-[#999] hover:bg-[#1c1c1c] transition-colors uppercase tracking-wider select-none"
      >
        {locale}
      </button>

      {open && (
        <div className="absolute bottom-0 left-full ml-2 bg-[#1e1e1e] border border-[#2d2d2d] rounded-lg shadow-xl py-1 min-w-[130px] z-50">
          {LOCALES.map((l) => (
            <button
              key={l}
              onClick={() => { setLocale(l); setOpen(false); }}
              className={`w-full text-left px-3 py-2 text-xs transition-colors ${
                locale === l
                  ? "text-white bg-[#2a2a2a]"
                  : "text-[#666] hover:text-white hover:bg-[#242424]"
              }`}
            >
              {t(`lang.${l}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
