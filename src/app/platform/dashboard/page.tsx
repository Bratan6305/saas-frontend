"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  getStoredPlatformAuth,
  clearPlatformAuth,
  fetchPlatformMetrics,
  fetchPlatformWorkspaces,
  type PlatformMetrics,
  type WorkspaceRow,
} from "@/shared/api/platformApi";

const fmt = (n: number) => n.toLocaleString();

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const fmtRelative = (iso: string | null): string => {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const d = Math.floor(diff / 86_400_000);
  if (d === 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 30) return `${d}d ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
};

const StatusBadge = ({ status }: { status: WorkspaceRow["status"] }) => {
  const cfg = {
    active: { dot: "bg-emerald-500", label: "active" },
    suspended: { dot: "bg-amber-500", label: "suspended" },
    archived: { dot: "bg-[#444]", label: "archived" },
  }[status];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
      <span className="text-[#888] text-xs">{cfg.label}</span>
    </span>
  );
};

const MetricCard = ({ label, value, sub }: { label: string; value: number; sub?: string }) => (
  <div className="bg-[#161616] border border-[#222] rounded-xl px-5 py-4">
    <p className="text-[#555] text-xs mb-1">{label}</p>
    <p className="text-2xl font-semibold text-white tabular-nums">{fmt(value)}</p>
    {sub && <p className="text-[#444] text-xs mt-0.5">{sub}</p>}
  </div>
);

export default function PlatformDashboardPage() {
  const router = useRouter();
  const [adminName, setAdminName] = useState("");
  const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [m, ws] = await Promise.all([
        fetchPlatformMetrics(),
        fetchPlatformWorkspaces(),
      ]);
      setMetrics(m);
      setWorkspaces(ws);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Auth guard is handled by PlatformLayout — just read name for display
    setAdminName(getStoredPlatformAuth()?.admin.name ?? "");
    void load();
  }, [load]);

  const handleLogout = () => {
    clearPlatformAuth();
    router.replace("/platform/login");
  };

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white">
      {/* Header — isolated from workspace layout */}
      <header className="border-b border-[#1e1e1e] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-violet-600 flex items-center justify-center flex-shrink-0">
            <span className="text-white text-xs font-bold select-none">P</span>
          </div>
          <span className="font-semibold text-sm">Platform Admin</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-[#555]">{adminName}</span>
          <button
            onClick={handleLogout}
            className="text-sm text-[#666] hover:text-white transition-colors"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="px-6 py-8 max-w-5xl mx-auto">
        {/* Title row */}
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-lg font-semibold">Platform Dashboard</h1>
          <button
            onClick={load}
            disabled={loading}
            className="text-xs text-[#555] hover:text-[#888] disabled:opacity-40 transition-colors"
          >
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>

        {error && (
          <div className="mb-6 text-sm text-red-400 bg-red-400/10 rounded-lg px-4 py-3">
            {error}
          </div>
        )}

        {/* Metrics grid */}
        {metrics && (
          <div className="grid grid-cols-3 gap-3 mb-8">
            <MetricCard label="Total workspaces" value={metrics.totalWorkspaces} />
            <MetricCard
              label="Active workspaces"
              value={metrics.activeWorkspaces}
              sub={`${metrics.totalWorkspaces ? Math.round((metrics.activeWorkspaces / metrics.totalWorkspaces) * 100) : 0}% of total`}
            />
            <MetricCard label="Suspended" value={metrics.suspendedWorkspaces} />
            <MetricCard label="Total users" value={metrics.totalUsers} />
            <MetricCard label="Total conversations" value={metrics.totalConversations} />
            <MetricCard label="Connected channels" value={metrics.connectedChannels} />
          </div>
        )}

        {loading && !metrics && (
          <div className="grid grid-cols-3 gap-3 mb-8">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-[#161616] border border-[#222] rounded-xl px-5 py-4 h-[74px] animate-pulse" />
            ))}
          </div>
        )}

        {/* Recent workspaces table */}
        <div>
          <h2 className="text-sm font-medium text-[#888] mb-3">Recent workspaces</h2>
          <div className="border border-[#1e1e1e] rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#1e1e1e]">
                  <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Workspace</th>
                  <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Owner</th>
                  <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Status</th>
                  <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Created</th>
                  <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Last active</th>
                </tr>
              </thead>
              <tbody>
                {loading && workspaces.length === 0 &&
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-[#1a1a1a] last:border-0">
                      <td className="px-4 py-3" colSpan={5}>
                        <div className="h-4 bg-[#1e1e1e] rounded animate-pulse w-3/4" />
                      </td>
                    </tr>
                  ))
                }
                {!loading && workspaces.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#444] text-sm">
                      No workspaces yet
                    </td>
                  </tr>
                )}
                {workspaces.map((ws) => (
                  <tr
                    key={ws.id}
                    onClick={() => router.push(`/platform/workspaces/${ws.id}`)}
                    className="border-b border-[#1a1a1a] last:border-0 hover:bg-[#141414] transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 text-white font-medium">{ws.name}</td>
                    <td className="px-4 py-3">
                      {ws.ownerEmail ? (
                        <div>
                          <p className="text-[#ccc]">{ws.ownerName ?? ws.ownerEmail}</p>
                          <p className="text-[#555] text-xs">{ws.ownerEmail}</p>
                        </div>
                      ) : (
                        <span className="text-[#444]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ws.status} />
                    </td>
                    <td className="px-4 py-3 text-[#666] text-xs tabular-nums">{fmtDate(ws.createdAt)}</td>
                    <td className="px-4 py-3 text-[#666] text-xs tabular-nums">{fmtRelative(ws.lastActivityAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
