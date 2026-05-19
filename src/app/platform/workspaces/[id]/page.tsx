"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import {
  fetchWorkspaceOverview,
  fetchWorkspaceTeam,
  fetchWorkspaceConversations,
  fetchWorkspaceAutomation,
  suspendWorkspace,
  reactivateWorkspace,
  startImpersonation,
  type WorkspaceOverview,
  type SupportTeamMember,
  type SupportConversation,
  type SupportAutomationRule,
} from "@/shared/api/platformApi";
import { storeImpersonation } from "@/shared/api/authApi";

const fmtDate = (iso: string | null | undefined): string => {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
  });
};

const fmtRelative = (iso: string | null | undefined): string => {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const d = Math.floor(diff / 86_400_000);
  if (d === 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 30) return `${d}d ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
};

const StatusBadge = ({ status }: { status: string }) => {
  const cfg: Record<string, { dot: string; label: string }> = {
    active: { dot: "bg-emerald-500", label: "active" },
    suspended: { dot: "bg-amber-500", label: "suspended" },
    archived: { dot: "bg-[#444]", label: "archived" },
  };
  const { dot, label } = cfg[status] ?? cfg.active;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      <span className="text-[#888] text-xs">{label}</span>
    </span>
  );
};

const RoleBadge = ({ role }: { role: string }) =>
  role === "admin" ? (
    <span className="text-xs bg-violet-600/20 text-violet-400 px-1.5 py-0.5 rounded">admin</span>
  ) : (
    <span className="text-xs text-[#555]">agent</span>
  );

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="mb-8">
    <h2 className="text-xs font-medium text-[#555] uppercase tracking-wider mb-3">{title}</h2>
    {children}
  </div>
);

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="bg-[#161616] border border-[#222] rounded-xl p-5">{children}</div>
);

const InfoRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex items-start justify-between py-2.5 border-b border-[#1e1e1e] last:border-0">
    <span className="text-xs text-[#555] w-36 flex-shrink-0">{label}</span>
    <span className="text-sm text-[#ccc] text-right">{value}</span>
  </div>
);

export default function WorkspaceInspectionPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";

  const [overview, setOverview] = useState<WorkspaceOverview | null>(null);
  const [team, setTeam] = useState<SupportTeamMember[]>([]);
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [convTotal, setConvTotal] = useState(0);
  const [automation, setAutomation] = useState<SupportAutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [lifecyclePhase, setLifecyclePhase] = useState<"idle" | "confirming" | "loading">("idle");
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState("");

  const [impersonating, setImpersonating] = useState(false);
  const [impersonateError, setImpersonateError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [ov, tm, cv, au] = await Promise.all([
        fetchWorkspaceOverview(id),
        fetchWorkspaceTeam(id),
        fetchWorkspaceConversations(id),
        fetchWorkspaceAutomation(id),
      ]);
      setOverview(ov);
      setTeam(tm);
      setConversations(cv.conversations);
      setConvTotal(cv.total);
      setAutomation(au);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load workspace");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const handleSuspend = async () => {
    setLifecyclePhase("loading");
    setLifecycleError(null);
    try {
      await suspendWorkspace(id, suspendReason.trim() || undefined);
      setSuspendReason("");
      setLifecyclePhase("idle");
      await load();
    } catch (err) {
      setLifecycleError(err instanceof Error ? err.message : "Failed to suspend workspace");
      setLifecyclePhase("confirming");
    }
  };

  const handleReactivate = async () => {
    setLifecyclePhase("loading");
    setLifecycleError(null);
    try {
      await reactivateWorkspace(id);
      setLifecyclePhase("idle");
      await load();
    } catch (err) {
      setLifecycleError(err instanceof Error ? err.message : "Failed to reactivate workspace");
      setLifecyclePhase("idle");
    }
  };

  const handleImpersonate = async () => {
    if (!ws) return;
    setImpersonating(true);
    setImpersonateError(null);
    try {
      const session = await startImpersonation(id);
      storeImpersonation({ ...session, returnUrl: `/platform/workspaces/${id}` });
      router.push("/inbox");
    } catch (err) {
      setImpersonateError(err instanceof Error ? err.message : "Failed to start impersonation");
      setImpersonating(false);
    }
  };

  const ws = overview?.workspace;

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white">
      {/* Header */}
      <header className="border-b border-[#1e1e1e] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/platform/dashboard")}
            className="text-[#555] hover:text-white text-sm transition-colors"
          >
            ← Dashboard
          </button>
          {ws && (
            <>
              <span className="text-[#333]">/</span>
              <span className="text-sm text-[#888]">{ws.name}</span>
              <StatusBadge status={ws.status} />
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          {ws?.status === "active" && (
            <button
              onClick={handleImpersonate}
              disabled={impersonating}
              className="text-xs text-violet-400 hover:text-violet-300 border border-violet-500/30 hover:border-violet-500/50 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
            >
              {impersonating ? "Starting…" : "Impersonate"}
            </button>
          )}
          <span className="text-xs text-[#333] font-mono select-all">{id}</span>
        </div>
      </header>
      {impersonateError && (
        <div className="border-b border-red-900/40 bg-red-900/10 px-6 py-2 text-xs text-red-400">
          {impersonateError}
        </div>
      )}

      <main className="px-6 py-8 max-w-4xl mx-auto">
        {error && (
          <div className="mb-6 text-sm text-red-400 bg-red-400/10 rounded-lg px-4 py-3">
            {error}
          </div>
        )}

        {loading && (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 bg-[#161616] border border-[#222] rounded-xl animate-pulse" />
            ))}
          </div>
        )}

        {!loading && overview && (
          <>
            {/* Lifecycle controls */}
            {ws?.status === "suspended" && (
              <div className="mb-6 bg-amber-500/10 border border-amber-500/30 rounded-xl p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-amber-400 mb-1">Workspace suspended</p>
                    {ws.suspendedAt && (
                      <p className="text-xs text-[#888]">Since {fmtDate(ws.suspendedAt)}</p>
                    )}
                    {ws.suspendedReason && (
                      <p className="text-xs text-[#666] mt-1">Reason: {ws.suspendedReason}</p>
                    )}
                  </div>
                  <button
                    onClick={handleReactivate}
                    disabled={lifecyclePhase === "loading"}
                    className="flex-shrink-0 text-xs bg-emerald-600/20 text-emerald-400 border border-emerald-600/30 px-3 py-1.5 rounded-lg hover:bg-emerald-600/30 transition-colors disabled:opacity-50"
                  >
                    {lifecyclePhase === "loading" ? "Reactivating…" : "Reactivate workspace"}
                  </button>
                </div>
                {lifecycleError && (
                  <p className="mt-3 text-xs text-red-400">{lifecycleError}</p>
                )}
              </div>
            )}

            {ws?.status === "active" && (
              <div className="mb-6">
                {lifecyclePhase === "idle" && (
                  <button
                    onClick={() => setLifecyclePhase("confirming")}
                    className="text-xs text-amber-500 hover:text-amber-400 border border-amber-500/30 hover:border-amber-500/50 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    Suspend workspace
                  </button>
                )}
                {(lifecyclePhase === "confirming" || lifecyclePhase === "loading") && (
                  <div className="bg-[#161616] border border-amber-500/30 rounded-xl p-5 space-y-3">
                    <p className="text-sm text-amber-400 font-medium">Suspend this workspace?</p>
                    <p className="text-xs text-[#666]">All active connections will be immediately disconnected. The team will lose API and WebSocket access until reactivated.</p>
                    <input
                      type="text"
                      value={suspendReason}
                      onChange={(e) => setSuspendReason(e.target.value)}
                      placeholder="Reason (optional)"
                      className="w-full bg-[#111] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm text-[#ccc] placeholder-[#444] focus:outline-none focus:border-[#444]"
                    />
                    {lifecycleError && (
                      <p className="text-xs text-red-400">{lifecycleError}</p>
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={handleSuspend}
                        disabled={lifecyclePhase === "loading"}
                        className="text-xs bg-amber-600/20 text-amber-400 border border-amber-600/30 px-3 py-1.5 rounded-lg hover:bg-amber-600/30 transition-colors disabled:opacity-50"
                      >
                        {lifecyclePhase === "loading" ? "Suspending…" : "Confirm suspend"}
                      </button>
                      <button
                        onClick={() => { setLifecyclePhase("idle"); setLifecycleError(null); setSuspendReason(""); }}
                        disabled={lifecyclePhase === "loading"}
                        className="text-xs text-[#555] hover:text-[#888] px-3 py-1.5 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Workspace info */}
            <Section title="Workspace">
              <Card>
                <InfoRow label="Name" value={ws?.name} />
                <InfoRow label="Status" value={<StatusBadge status={ws?.status ?? "active"} />} />
                <InfoRow label="Owner" value={
                  ws?.ownerEmail ? (
                    <div>
                      <p className="text-[#ccc]">{ws.ownerName ?? ws.ownerEmail}</p>
                      <p className="text-[#555] text-xs">{ws.ownerEmail}</p>
                    </div>
                  ) : "—"
                } />
                <InfoRow label="Created" value={fmtDate(ws?.createdAt)} />
                <InfoRow label="Last active" value={fmtRelative(ws?.lastActivityAt)} />
                <InfoRow label="Onboarding" value={
                  ws?.onboardingCompletedAt
                    ? <span className="text-emerald-400 text-xs">Completed</span>
                    : <span className="text-[#555] text-xs">Pending</span>
                } />
                <InfoRow label="Team" value={`${overview.teamCount} member${overview.teamCount !== 1 ? "s" : ""}`} />
                <InfoRow label="Conversations" value={overview.conversationCount.toLocaleString()} />
              </Card>
            </Section>

            {/* Channels */}
            <Section title="Channels">
              <Card>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm text-[#888]">Telegram</span>
                  </div>
                  {overview.channels.telegram.connected ? (
                    <div className="text-right">
                      <div className="flex items-center gap-1.5 justify-end">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span className="text-xs text-[#888]">connected</span>
                      </div>
                      {overview.channels.telegram.botUsername && (
                        <p className="text-xs text-[#555] font-mono mt-0.5">
                          @{overview.channels.telegram.botUsername}
                        </p>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-[#444]">not connected</span>
                  )}
                </div>
              </Card>
            </Section>

            {/* Team */}
            <Section title={`Team · ${team.length}`}>
              <div className="border border-[#1e1e1e] rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#1e1e1e]">
                      <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Member</th>
                      <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Role</th>
                      <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Status</th>
                      <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Last seen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {team.length === 0 && (
                      <tr><td colSpan={4} className="px-4 py-6 text-center text-[#444] text-sm">No members</td></tr>
                    )}
                    {team.map((u) => (
                      <tr key={u.id} className="border-b border-[#1a1a1a] last:border-0">
                        <td className="px-4 py-3">
                          <p className="text-[#ccc]">{u.name}</p>
                          <p className="text-[#555] text-xs">{u.email}</p>
                        </td>
                        <td className="px-4 py-3"><RoleBadge role={u.role} /></td>
                        <td className="px-4 py-3">
                          {u.isActive
                            ? <span className="text-xs text-emerald-400">active</span>
                            : <span className="text-xs text-[#555]">deactivated</span>}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#555]">{fmtRelative(u.lastSeenAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            {/* Conversations */}
            <Section title={`Conversations · ${convTotal.toLocaleString()} total`}>
              <div className="border border-[#1e1e1e] rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#1e1e1e]">
                      <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Status</th>
                      <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Channel</th>
                      <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Assigned to</th>
                      <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Last message</th>
                    </tr>
                  </thead>
                  <tbody>
                    {conversations.length === 0 && (
                      <tr><td colSpan={4} className="px-4 py-6 text-center text-[#444] text-sm">No conversations</td></tr>
                    )}
                    {conversations.map((c) => (
                      <tr key={c.id} className="border-b border-[#1a1a1a] last:border-0">
                        <td className="px-4 py-3">
                          <span className="text-xs text-[#888]">{c.status}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#555] font-mono">{c.channel}</td>
                        <td className="px-4 py-3 text-xs text-[#666]">{c.assignedToName ?? "—"}</td>
                        <td className="px-4 py-3 text-xs text-[#555]">{fmtRelative(c.lastMessageAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            {/* Automation */}
            <Section title={`Automation · ${automation.length} rule${automation.length !== 1 ? "s" : ""}`}>
              {automation.length === 0 ? (
                <Card>
                  <p className="text-[#444] text-sm text-center">No automation rules</p>
                </Card>
              ) : (
                <div className="border border-[#1e1e1e] rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#1e1e1e]">
                        <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Rule</th>
                        <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Trigger</th>
                        <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Actions</th>
                        <th className="text-left px-4 py-3 text-xs text-[#444] font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {automation.map((r) => (
                        <tr key={r.id} className="border-b border-[#1a1a1a] last:border-0">
                          <td className="px-4 py-3 text-[#ccc]">{r.name}</td>
                          <td className="px-4 py-3 text-xs text-[#555] font-mono">{r.triggerType}</td>
                          <td className="px-4 py-3 text-xs text-[#666]">{r.actionsCount}</td>
                          <td className="px-4 py-3">
                            {r.isActive
                              ? <span className="text-xs text-emerald-400">active</span>
                              : <span className="text-xs text-[#555]">disabled</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          </>
        )}
      </main>
    </div>
  );
}
