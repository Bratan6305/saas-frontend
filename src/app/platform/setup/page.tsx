"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { platformSeedAdmin, type SeedError } from "@/shared/api/platformApi";

type State =
  | { phase: "form" }
  | { phase: "success"; email: string }
  | { phase: "already_initialized" };

export default function PlatformSetupPage() {
  const router = useRouter();
  const [state, setState] = useState<State>({ phase: "form" });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [seedSecret, setSeedSecret] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await platformSeedAdmin({ name: name.trim(), email: email.trim(), password, seedSecret });
      setState({ phase: "success", email: email.trim() });
    } catch (err) {
      const e = err as SeedError;
      if (e.status === 409 || e.status === 403) {
        // 409 = admin already exists, 403 = wrong seed secret treated as "forbidden"
        if (e.status === 409) {
          setState({ phase: "already_initialized" });
        } else {
          setError("Invalid seed secret. Check PLATFORM_SEED_SECRET in your .env file.");
        }
      } else {
        setError(e.message ?? "Setup failed");
      }
    } finally {
      setLoading(false);
    }
  };

  // ── Already initialized ───────────────────────────────────────────────────
  if (state.phase === "already_initialized") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0f0f0f]">
        <div className="w-full max-w-sm text-center">
          <div className="w-10 h-10 rounded-full bg-[#1e1e1e] flex items-center justify-center mx-auto mb-4">
            <span className="text-[#666] text-lg">✓</span>
          </div>
          <h1 className="text-white font-semibold mb-2">Platform already initialized</h1>
          <p className="text-[#555] text-sm mb-6">
            A platform admin account already exists. Go to login to continue.
          </p>
          <button
            onClick={() => router.replace("/platform/login")}
            className="w-full bg-violet-600 hover:bg-violet-700 text-white rounded-lg py-2.5 text-sm font-medium transition-colors"
          >
            Go to login
          </button>
        </div>
      </div>
    );
  }

  // ── Success ───────────────────────────────────────────────────────────────
  if (state.phase === "success") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0f0f0f]">
        <div className="w-full max-w-sm text-center">
          <div className="w-10 h-10 rounded-full bg-violet-600/20 flex items-center justify-center mx-auto mb-4">
            <span className="text-violet-400 text-lg">✓</span>
          </div>
          <h1 className="text-white font-semibold mb-2">Platform admin created</h1>
          <p className="text-[#555] text-sm mb-1">Account created for</p>
          <p className="text-[#888] text-sm font-mono mb-6">{state.email}</p>
          <button
            onClick={() => router.replace("/platform/login")}
            className="w-full bg-violet-600 hover:bg-violet-700 text-white rounded-lg py-2.5 text-sm font-medium transition-colors"
          >
            Go to login
          </button>
        </div>
      </div>
    );
  }

  // ── Form ──────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0f0f0f]">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-violet-600 flex items-center justify-center">
              <span className="text-white text-sm font-bold">P</span>
            </div>
            <span className="text-white font-semibold text-lg">Platform Setup</span>
          </div>
          <p className="text-[#555] text-sm">Create the first platform admin account.</p>
          <p className="text-[#3a3a3a] text-xs mt-1">Development only — run once.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-sm text-[#888] mb-1.5">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Platform Admin"
              required
              autoFocus
              className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-white placeholder-[#444] outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm text-[#888] mb-1.5">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@example.com"
              required
              className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-white placeholder-[#444] outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm text-[#888] mb-1.5">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={8}
              className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-white placeholder-[#444] outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm text-[#888] mb-1.5">
              Seed secret
              <span className="ml-2 text-[#3a3a3a] text-xs font-mono">PLATFORM_SEED_SECRET</span>
            </label>
            <input
              type="password"
              value={seedSecret}
              onChange={(e) => setSeedSecret(e.target.value)}
              placeholder="••••••••"
              required
              className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-white placeholder-[#444] outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          {error && (
            <p className="text-sm text-red-400 bg-red-400/10 rounded-lg px-3 py-2">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-violet-600 hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg py-2.5 text-sm font-medium transition-colors mt-1"
          >
            {loading ? "Creating…" : "Create platform admin"}
          </button>
        </form>

        <p className="text-center text-[#333] text-xs mt-6">
          Already have an account?{" "}
          <button
            onClick={() => router.push("/platform/login")}
            className="text-[#555] hover:text-[#888] transition-colors"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}
