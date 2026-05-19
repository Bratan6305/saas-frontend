"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { login, register, getStoredAuth } from "@/shared/api/authApi";
import { useTranslation } from "@/i18n";

type Mode = "login" | "register";

export default function LoginPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const auth = getStoredAuth();
    if (auth) {
      router.replace(auth.user.role === "agent" ? "/inbox" : "/onboarding");
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const authState = mode === "login"
        ? await login(email, password)
        : await register(email, password, name);
      router.replace(authState.user.role === "agent" ? "/inbox" : "/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("auth.error.default"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#141414] flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        {/* Logo / title */}
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-white tracking-tight">{t("auth.title")}</h1>
          <p className="text-[#555] text-sm mt-1">
            {mode === "login" ? t("auth.login.subtitle") : t("auth.register.subtitle")}
          </p>
        </div>

        {/* Card */}
        <div className="bg-[#1a1a1a] border border-[#2d2d2d] rounded-2xl p-6 space-y-4">
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-3 py-2 rounded-lg">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "register" && (
              <div>
                <label className="block text-[11px] text-[#555] uppercase tracking-widest mb-1">
                  {t("auth.label.name")}
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder={t("auth.placeholder.name")}
                  className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2.5 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] text-[#555] uppercase tracking-widest mb-1">
                {t("auth.label.email")}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder={t("auth.placeholder.email")}
                className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2.5 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#555] uppercase tracking-widest mb-1">
                {t("auth.label.password")}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder={t("auth.placeholder.password")}
                className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2.5 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium py-2.5 rounded-lg transition-colors mt-1"
            >
              {loading
                ? mode === "login"
                  ? t("auth.action.signingIn")
                  : t("auth.action.creatingAccount")
                : mode === "login"
                ? t("auth.action.signIn")
                : t("auth.action.createAccount")}
            </button>
          </form>

          <div className="text-center pt-1">
            <button
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError(null);
              }}
              className="text-xs text-[#555] hover:text-[#999] transition-colors"
            >
              {mode === "login" ? t("auth.switch.register") : t("auth.switch.login")}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
