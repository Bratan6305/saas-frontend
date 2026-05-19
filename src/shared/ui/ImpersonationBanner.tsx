"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  getStoredImpersonation,
  clearImpersonation,
  endImpersonationApi,
  type ImpersonationSession,
} from "@/shared/api/authApi";
import { resetSocket } from "@/shared/api/socket";
import { useTranslation } from "@/i18n";

const fmtTtl = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
};

export function ImpersonationBanner() {
  const router = useRouter();
  const { t } = useTranslation();
  const [session, setSession] = useState<ImpersonationSession | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const sync = () => {
      const imp = getStoredImpersonation();
      setSession(imp);
      if (imp) {
        setSecondsLeft(
          Math.max(0, Math.floor((new Date(imp.expiresAt).getTime() - Date.now()) / 1000)),
        );
      }
    };

    sync();
    window.addEventListener("impersonation:changed", sync);
    return () => window.removeEventListener("impersonation:changed", sync);
  }, []);

  useEffect(() => {
    if (!session) return;

    const tick = setInterval(() => {
      const current = getStoredImpersonation();
      if (!current) {
        setSession(null);
        return;
      }
      const left = Math.max(
        0,
        Math.floor((new Date(current.expiresAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(left);
      if (left === 0) {
        clearImpersonation();
        resetSocket();
        router.push("/platform/dashboard");
      }
    }, 1000);

    return () => clearInterval(tick);
  }, [session, router]);

  const handleExit = useCallback(async () => {
    const imp = getStoredImpersonation();
    if (imp) void endImpersonationApi(imp.token);
    const returnUrl = session?.returnUrl ?? "/platform/dashboard";
    clearImpersonation();
    resetSocket();
    setSession(null);
    router.push(returnUrl);
  }, [router, session?.returnUrl]);

  if (!session) return null;

  const isExpiringSoon = secondsLeft < 300;

  return (
    <div className="fixed top-0 left-0 right-0 z-[9999] flex items-center justify-between bg-violet-950 border-b border-violet-700/60 px-4 py-2 shadow-lg">
      <div className="flex items-center gap-3 min-w-0">
        <span className="flex-shrink-0 flex items-center gap-1.5 text-[11px] font-semibold bg-violet-700/60 text-violet-200 px-2 py-0.5 rounded uppercase tracking-wide">
          <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
          {t("impersonation.badge")}
        </span>
        <span className="text-xs text-violet-200 truncate">
          <span className="font-medium text-white">{session.workspace.name}</span>
          <span className="text-violet-400"> · </span>
          <span className="font-medium text-white">{session.user.name}</span>
          <span className="text-violet-400"> ({session.user.email})</span>
          <span className="text-violet-500 ml-1">· {t("impersonation.readOnly")}</span>
        </span>
      </div>
      <div className="flex items-center gap-3 flex-shrink-0 ml-4">
        <span className={`text-xs font-mono tabular-nums ${isExpiringSoon ? "text-amber-400" : "text-violet-500"}`}>
          {fmtTtl(secondsLeft)}
        </span>
        <button
          onClick={handleExit}
          className="text-xs text-violet-300 hover:text-white border border-violet-600/50 hover:border-violet-400 px-2.5 py-1 rounded transition-colors"
        >
          {t("impersonation.exit")}
        </button>
      </div>
    </div>
  );
}
