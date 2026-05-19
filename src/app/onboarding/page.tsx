"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getStoredAuth,
  updateWorkspace,
  connectTelegramChannel,
  fetchOnboardingStatus,
  completeOnboardingApi,
} from "@/shared/api/authApi";
import { seedConversations } from "@/shared/api/chatApiDomain";
import { useTranslation } from "@/i18n";

type Step = "workspace" | "choose" | "telegram";

export default function OnboardingPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<Step>("workspace");

  const [workspaceName, setWorkspaceName] = useState("");
  const [savingWorkspace, setSavingWorkspace] = useState(false);

  const [demoLoading, setDemoLoading] = useState(false);

  const [botToken, setBotToken] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const auth = getStoredAuth();
    if (!auth) { router.replace("/login"); return; }

    if (auth.user.role === "agent") { router.replace("/inbox"); return; }

    fetchOnboardingStatus()
      .then(({ completed }) => {
        if (!alive || !getStoredAuth()) return;
        if (completed) {
          router.replace("/inbox");
        } else {
          setReady(true);
        }
      })
      .catch(() => {
        if (!alive || !getStoredAuth()) return;
        setReady(true);
      });

    return () => { alive = false; };
  }, [router]);

  const handleWorkspaceContinue = async () => {
    const name = workspaceName.trim();
    if (!name) { setStep("choose"); return; }

    setSavingWorkspace(true);
    try {
      await updateWorkspace({ name });
    } catch {
      // non-critical — continue anyway
    } finally {
      setSavingWorkspace(false);
      if (getStoredAuth()) setStep("choose");
    }
  };

  const handleDemo = async () => {
    setDemoLoading(true);
    setError(null);
    try {
      await seedConversations();
      await completeOnboardingApi();
      router.replace("/inbox");
    } catch (e) {
      if (!getStoredAuth()) return;
      setError(e instanceof Error ? e.message : t("onboarding.error.default"));
      setDemoLoading(false);
    }
  };

  const handleConnectTelegram = async () => {
    if (!botToken.trim()) return;
    setConnecting(true);
    setConnectError(null);
    try {
      await connectTelegramChannel(botToken.trim());
      void completeOnboardingApi();
      setConnected(true);
    } catch (e) {
      if (!getStoredAuth()) return;
      setConnectError(e instanceof Error ? e.message : t("onboarding.error.default"));
    } finally {
      setConnecting(false);
    }
  };

  const handleSkipToInbox = () => {
    void completeOnboardingApi();
    router.replace("/inbox");
  };

  if (!ready) return <div className="min-h-screen bg-[#141414]" />;

  const stepTitle =
    step === "workspace"
      ? t("onboarding.step.workspace.title")
      : step === "choose"
      ? t("onboarding.step.choose.title")
      : t("onboarding.step.telegram.title");

  const stepSubtitle =
    step === "workspace"
      ? t("onboarding.step.workspace.subtitle")
      : step === "choose"
      ? t("onboarding.step.choose.subtitle")
      : t("onboarding.step.telegram.subtitle");

  return (
    <div className="min-h-screen bg-[#141414] flex items-center justify-center px-4">
      <div className="w-full max-w-md">

        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center mx-auto mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" width="22" height="22" className="text-white">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.76c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.076-4.076a1.526 1.526 0 0 1 1.037-.443 48.282 48.282 0 0 0 5.68-.494c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">{stepTitle}</h1>
          <p className="text-[#555] text-sm mt-1">{stepSubtitle}</p>
        </div>

        {error && (
          <div className="mb-4 bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-3 rounded-xl">
            {error}
          </div>
        )}

        {/* ── Step 1: Workspace name ─────────────────────────────────── */}
        {step === "workspace" && (
          <div className="space-y-4">
            <div className="bg-[#1a1a1a] border border-[#2d2d2d] rounded-2xl p-5 space-y-4">
              <div>
                <label className="block text-[11px] text-[#555] uppercase tracking-widest mb-2">
                  {t("onboarding.workspace.label")}
                </label>
                <input
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleWorkspaceContinue()}
                  placeholder={t("onboarding.workspace.placeholder")}
                  autoFocus
                  className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2.5 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                />
              </div>
              <button
                onClick={handleWorkspaceContinue}
                disabled={savingWorkspace}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {savingWorkspace && (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                {t("onboarding.workspace.continue")}
              </button>
            </div>
            <div className="text-center">
              <button
                onClick={() => setStep("choose")}
                className="text-xs text-[#444] hover:text-[#666] transition-colors"
              >
                {t("onboarding.workspace.skip")}
              </button>
            </div>
          </div>
        )}

        {/* ── Step 2: Choose demo or connect ────────────────────────── */}
        {step === "choose" && (
          <div className="space-y-3">
            <button
              onClick={() => setStep("telegram")}
              className="w-full border border-[#2d2d2d] hover:border-[#444] bg-[#1a1a1a] hover:bg-[#222] rounded-2xl p-5 text-left transition-colors group"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-[#229ED9]/15 flex items-center justify-center text-[#229ED9] font-bold text-lg shrink-0">
                  T
                </div>
                <div>
                  <p className="text-sm font-semibold text-white group-hover:text-blue-300 transition-colors">
                    {t("onboarding.choose.telegram.title")}
                  </p>
                  <p className="text-xs text-[#555] mt-0.5">
                    {t("onboarding.choose.telegram.subtitle")}
                  </p>
                </div>
              </div>
            </button>

            <button
              onClick={handleDemo}
              disabled={demoLoading}
              className="w-full border border-[#2d2d2d] hover:border-[#444] bg-[#1a1a1a] hover:bg-[#222] rounded-2xl p-5 text-left transition-colors group disabled:opacity-50"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center shrink-0">
                  {demoLoading ? (
                    <span className="w-4 h-4 border-2 border-[#555] border-t-white rounded-full animate-spin" />
                  ) : (
                    <span className="text-lg">💬</span>
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-white group-hover:text-[#ccc] transition-colors">
                    {demoLoading ? t("onboarding.choose.demo.loading") : t("onboarding.choose.demo.title")}
                  </p>
                  <p className="text-xs text-[#555] mt-0.5">
                    {t("onboarding.choose.demo.subtitle")}
                  </p>
                </div>
              </div>
            </button>

            <div className="text-center pt-1">
              <button
                onClick={handleSkipToInbox}
                className="text-xs text-[#444] hover:text-[#666] transition-colors"
              >
                {t("onboarding.choose.skip")}
              </button>
            </div>
          </div>
        )}

        {/* ── Step 3: Telegram connect ──────────────────────────────── */}
        {step === "telegram" && (
          <div className="space-y-4">
            {connected ? (
              <div className="bg-[#1a1a1a] border border-green-500/30 rounded-2xl p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-green-500/15 flex items-center justify-center mx-auto">
                  <span className="text-green-400 text-xl">✓</span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{t("onboarding.telegram.success.title")}</p>
                  <p className="text-xs text-[#555] mt-1">
                    {t("onboarding.telegram.success.description")}
                  </p>
                </div>
                <button
                  onClick={() => router.replace("/inbox")}
                  className="w-full bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium py-2.5 rounded-lg transition-colors"
                >
                  {t("onboarding.telegram.success.open")}
                </button>
              </div>
            ) : (
              <div className="bg-[#1a1a1a] border border-[#2d2d2d] rounded-2xl p-5 space-y-4">
                <div className="p-3 rounded-lg bg-[#242424] text-xs text-[#666] leading-relaxed">
                  <p className="font-medium text-[#888] mb-1.5">{t("onboarding.telegram.steps.title")}</p>
                  <ol className="list-decimal list-inside space-y-1">
                    <li>{t("onboarding.telegram.steps.1")}</li>
                    <li>{t("onboarding.telegram.steps.2")}</li>
                    <li>{t("onboarding.telegram.steps.3")}</li>
                  </ol>
                </div>

                {connectError && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400">
                    {connectError}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] text-[#555] uppercase tracking-widest mb-2">
                    {t("onboarding.telegram.label")}
                  </label>
                  <input
                    value={botToken}
                    onChange={(e) => setBotToken(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleConnectTelegram()}
                    placeholder="123456789:ABCdef..."
                    autoFocus
                    className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2.5 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors font-mono"
                  />
                </div>

                <button
                  onClick={handleConnectTelegram}
                  disabled={connecting || !botToken.trim()}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  {connecting && (
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  )}
                  {connecting ? t("onboarding.telegram.connecting") : t("onboarding.telegram.connect")}
                </button>
              </div>
            )}

            {!connected && (
              <div className="text-center">
                <button
                  onClick={() => { setStep("choose"); setConnectError(null); setBotToken(""); }}
                  className="text-xs text-[#444] hover:text-[#666] transition-colors"
                >
                  {t("onboarding.telegram.back")}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
