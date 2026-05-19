"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { getStoredAuth } from "@/shared/api/authApi";
import { getTeamMembersApi, type TeamMember } from "@/shared/api/authApi";
import { LeftNav } from "@/widgets/LeftNav/LeftNav";
import {
  getRulesApi,
  createRuleApi,
  updateRuleApi,
  deleteRuleApi,
  type AutomationRule,
  type AutomationTrigger,
  type AutomationAction,
  type CreateRulePayload,
} from "@/shared/api/automationApi";

// ─── helpers ─────────────────────────────────────────────────────────────────

const TRIGGER_LABELS: Record<AutomationTrigger, string> = {
  conversation_created: "New conversation",
  message_received: "Message contains keyword",
  idle_timeout: "No reply within",
};

const triggerColor: Record<AutomationTrigger, string> = {
  conversation_created: "bg-green-500/15 text-green-400",
  message_received: "bg-blue-500/15 text-blue-400",
  idle_timeout: "bg-yellow-500/15 text-yellow-400",
};

const actionSummary = (action: AutomationAction): string => {
  if (action.type === "send_message") return `Send: "${action.text.slice(0, 40)}${action.text.length > 40 ? "…" : ""}"`;
  if (action.mode === "round_robin") return "Assign: round-robin";
  return `Assign to agent`;
};

const msToMinutes = (ms: number | null): number => Math.round((ms ?? 300000) / 60000);
const minutesToMs = (min: number): number => Math.max(1, min) * 60000;

// ─── blank form state ─────────────────────────────────────────────────────────

type FormAction = { _id: string; type: "send_message"; text: string } | { _id: string; type: "assign"; mode: "round_robin" | "manual"; agentId: string };

const newActionId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

const blankForm = () => ({
  name: "",
  triggerType: "conversation_created" as AutomationTrigger,
  keywords: "",
  delayMinutes: 5,
  actions: [] as FormAction[],
});

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AutomationPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [agents, setAgents] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [form, setForm] = useState(blankForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const syncAuth = () => {
      const auth = getStoredAuth();
      if (!auth) {
        setReady(false);
        router.replace("/login");
        return;
      }
      setIsAdmin(auth.user.role === "admin");
      setReady(true);
    };

    const handleStorage = (e: StorageEvent) => { if (e.key === "auth") syncAuth(); };

    syncAuth();
    window.addEventListener("auth:changed", syncAuth);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("auth:changed", syncAuth);
      window.removeEventListener("storage", handleStorage);
    };
  }, [router]);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setLoading(true);
    setLoadError("");
    Promise.allSettled([getRulesApi(), getTeamMembersApi()])
      .then(([rulesResult, agentsResult]) => {
        if (!alive) return;
        if (rulesResult.status === "fulfilled") {
          setRules(rulesResult.value);
        } else {
          setLoadError(rulesResult.reason instanceof Error ? rulesResult.reason.message : "Failed to load automation rules");
        }
        if (agentsResult.status === "fulfilled") {
          setAgents(agentsResult.value);
        } else {
          setLoadError((current) => current || (agentsResult.reason instanceof Error ? agentsResult.reason.message : "Failed to load team members"));
        }
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [ready]);

  if (!ready) return <div className="h-screen bg-[#141414]" />;

  // ── form helpers ────────────────────────────────────────────────────────────

  const openForm = () => {
    setForm(blankForm());
    setEditingRuleId(null);
    setFormError("");
    setShowForm(true);
  };

  const openFormForEdit = (rule: AutomationRule) => {
    setForm({
      name: rule.name,
      triggerType: rule.triggerType,
      keywords: rule.conditions?.keywords?.join(", ") ?? "",
      delayMinutes: msToMinutes(rule.delayMs),
      actions: rule.actions.map((a) => ({ _id: newActionId(), ...a } as FormAction)),
    });
    setEditingRuleId(rule.id);
    setFormError("");
    setShowForm(true);
  };

  const closeForm = () => { setShowForm(false); setEditingRuleId(null); };

  const addAction = () =>
    setForm((f) => ({ ...f, actions: [...f.actions, { _id: newActionId(), type: "send_message" as const, text: "" }] }));

  const updateAction = (idx: number, patch: Partial<{ type: "send_message" | "assign"; text: string; mode: "round_robin" | "manual"; agentId: string }>) =>
    setForm((f) => {
      const actions = [...f.actions];
      actions[idx] = { ...actions[idx], ...patch } as FormAction;
      return { ...f, actions };
    });

  const removeAction = (idx: number) =>
    setForm((f) => ({ ...f, actions: f.actions.filter((_, i) => i !== idx) }));

  const buildPayload = (): CreateRulePayload => {
    const actions: AutomationAction[] = form.actions.map((a) => {
      if (a.type === "send_message") return { type: "send_message", text: a.text };
      return { type: "assign", mode: a.mode, ...(a.mode === "manual" && a.agentId ? { agentId: a.agentId } : {}) };
    });
    return {
      name: form.name.trim(),
      triggerType: form.triggerType,
      conditions:
        form.triggerType === "message_received" && form.keywords.trim()
          ? { keywords: form.keywords.split(",").map((k) => k.trim()).filter(Boolean) }
          : null,
      actions,
      delayMs: form.triggerType === "idle_timeout" ? minutesToMs(form.delayMinutes) : null,
    };
  };

  const handleSave = async () => {
    const payload = buildPayload();
    if (!payload.name) { setFormError("Rule name is required"); return; }
    if (!payload.actions.length) { setFormError("Add at least one action"); return; }
    setSaving(true); setFormError("");
    try {
      if (editingRuleId) {
        const updated = await updateRuleApi(editingRuleId, payload);
        setRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      } else {
        const rule = await createRuleApi(payload);
        setRules((prev) => [...prev, rule]);
      }
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save rule");
    } finally { setSaving(false); }
  };

  const toggleActive = async (rule: AutomationRule) => {
    setLoadError("");
    try {
      const updated = await updateRuleApi(rule.id, { isActive: !rule.isActive });
      setRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to update rule");
    }
  };

  const handleDelete = async (id: string) => {
    setLoadError("");
    try {
      await deleteRuleApi(id);
      setRules((prev) => prev.filter((r) => r.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to delete rule");
      setConfirmDeleteId(null);
    }
  };

  // ─── render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-screen bg-[#141414] text-white">
      <LeftNav />

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="h-14 border-b border-[#2d2d2d] flex items-center px-6 gap-4 shrink-0">
          <h1 className="text-sm font-semibold text-white">Automation</h1>
          <div className="ml-auto">
            {isAdmin && !showForm && (
              <button
                onClick={openForm}
                className="text-xs px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-500 transition-colors"
              >
                + New rule
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-6 py-8">
        {loadError && (
          <div className="mb-4 bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-3 rounded-xl">
            {loadError}
          </div>
        )}
        {/* Create form */}
        {showForm && (
          <div className="mb-6 rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] p-5">
            <h2 className="text-sm font-semibold text-white mb-4">{editingRuleId ? "Edit rule" : "New rule"}</h2>

            {/* Name */}
            <div className="mb-4">
              <label className="text-[11px] text-[#555] uppercase tracking-widest block mb-1">Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Welcome message"
                className="w-full bg-[#242424] border border-[#2d2d2d] rounded-md px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-[#444] transition-colors"
              />
            </div>

            {/* Trigger */}
            <div className="mb-4">
              <label className="text-[11px] text-[#555] uppercase tracking-widest block mb-1">Trigger</label>
              <select
                value={form.triggerType}
                onChange={(e) => setForm((f) => ({ ...f, triggerType: e.target.value as AutomationTrigger }))}
                className="w-full bg-[#242424] border border-[#2d2d2d] rounded-md px-3 py-2 text-sm text-[#aaa] outline-none focus:border-[#444] transition-colors"
              >
                <option value="conversation_created">New conversation created</option>
                <option value="message_received">Message contains keyword</option>
                <option value="idle_timeout">No agent reply within…</option>
              </select>
            </div>

            {/* Keyword input */}
            {form.triggerType === "message_received" && (
              <div className="mb-4">
                <label className="text-[11px] text-[#555] uppercase tracking-widest block mb-1">Keywords (comma-separated)</label>
                <input
                  type="text"
                  value={form.keywords}
                  onChange={(e) => setForm((f) => ({ ...f, keywords: e.target.value }))}
                  placeholder="price, cost, tariff"
                  className="w-full bg-[#242424] border border-[#2d2d2d] rounded-md px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-[#444] transition-colors"
                />
              </div>
            )}

            {/* Idle delay input */}
            {form.triggerType === "idle_timeout" && (
              <div className="mb-4 flex items-center gap-2">
                <label className="text-[11px] text-[#555] uppercase tracking-widest whitespace-nowrap">Delay (minutes)</label>
                <input
                  type="number"
                  min={1}
                  value={form.delayMinutes}
                  onChange={(e) => setForm((f) => ({ ...f, delayMinutes: parseInt(e.target.value, 10) || 5 }))}
                  className="w-24 bg-[#242424] border border-[#2d2d2d] rounded-md px-3 py-2 text-sm text-white outline-none focus:border-[#444] transition-colors"
                />
              </div>
            )}

            {/* Actions */}
            <div className="mb-4">
              <label className="text-[11px] text-[#555] uppercase tracking-widest block mb-2">Actions</label>
              <div className="space-y-2">
                {form.actions.map((action, idx) => (
                  <div key={action._id} className="flex gap-2 items-start">
                    <select
                      value={action.type}
                      onChange={(e) => updateAction(idx, { type: e.target.value as "send_message" | "assign", text: "", mode: "round_robin", agentId: "" })}
                      className="bg-[#242424] border border-[#2d2d2d] rounded-md px-2 py-1.5 text-xs text-[#aaa] outline-none focus:border-[#444]"
                    >
                      <option value="send_message">Send message</option>
                      <option value="assign">Assign conversation</option>
                    </select>

                    {action.type === "send_message" && (
                      <input
                        type="text"
                        value={action.text}
                        onChange={(e) => updateAction(idx, { text: e.target.value })}
                        placeholder="Message text…"
                        className="flex-1 bg-[#242424] border border-[#2d2d2d] rounded-md px-2 py-1.5 text-xs text-white placeholder-[#444] outline-none focus:border-[#444]"
                      />
                    )}

                    {action.type === "assign" && (
                      <select
                        value={action.mode === "manual" ? action.agentId : "round_robin"}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === "round_robin") updateAction(idx, { mode: "round_robin", agentId: "" });
                          else updateAction(idx, { mode: "manual", agentId: val });
                        }}
                        className="flex-1 bg-[#242424] border border-[#2d2d2d] rounded-md px-2 py-1.5 text-xs text-[#aaa] outline-none focus:border-[#444]"
                      >
                        <option value="round_robin">Round-robin (least loaded)</option>
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                      </select>
                    )}

                    <button
                      onClick={() => removeAction(idx)}
                      className="text-[#444] hover:text-red-400 text-sm px-1 transition-colors"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              <button
                onClick={addAction}
                className="mt-2 text-xs text-[#555] hover:text-white transition-colors"
              >
                + Add action
              </button>
            </div>

            {formError && (
              <p className="text-xs text-red-400 mb-3">{formError}</p>
            )}

            <div className="flex gap-2 justify-end">
              <button
                onClick={closeForm}
                className="text-xs px-3 py-1.5 rounded-md text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleSave()}
                disabled={saving}
                className="text-xs px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {saving ? "Saving…" : editingRuleId ? "Save changes" : "Create rule"}
              </button>
            </div>
          </div>
        )}

        {/* Rules list */}
        {loading ? (
          <p className="text-sm text-[#555] text-center py-16">Loading…</p>
        ) : rules.length === 0 && !showForm ? (
          <div className="text-center py-20">
            <p className="text-[#555] text-sm mb-1">No automation rules yet</p>
            <p className="text-[#333] text-xs mb-6">Rules run automatically when conditions are met</p>
            {isAdmin && (
              <button
                onClick={openForm}
                className="text-xs px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors"
              >
                Create your first rule
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className={`rounded-xl border px-4 py-3.5 flex items-start gap-4 transition-colors ${
                  rule.isActive ? "border-[#2d2d2d] bg-[#1a1a1a]" : "border-[#222] bg-[#161616] opacity-60"
                }`}
              >
                {/* Toggle — admin only; agents see static indicator */}
                {isAdmin ? (
                  <button
                    onClick={() => void toggleActive(rule)}
                    className={`mt-0.5 rounded-full shrink-0 relative transition-colors ${
                      rule.isActive ? "bg-blue-600" : "bg-[#333]"
                    }`}
                    style={{ height: "18px", width: "32px" }}
                    title={rule.isActive ? "Disable" : "Enable"}
                  >
                    <span
                      className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-all ${
                        rule.isActive ? "left-[14px]" : "left-0.5"
                      }`}
                    />
                  </button>
                ) : (
                  <span
                    className={`mt-0.5 shrink-0 w-2 h-2 rounded-full ${rule.isActive ? "bg-blue-500" : "bg-[#444]"}`}
                    style={{ marginTop: "6px" }}
                  />
                )}

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="text-sm font-medium text-white">{rule.name}</p>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${triggerColor[rule.triggerType]}`}>
                      {TRIGGER_LABELS[rule.triggerType]}
                      {rule.triggerType === "idle_timeout" && rule.delayMs
                        ? ` ${msToMinutes(rule.delayMs)}m`
                        : ""}
                    </span>
                  </div>

                  {rule.conditions?.keywords?.length && (
                    <p className="text-[11px] text-[#555] mb-1">
                      Keywords: {rule.conditions.keywords.join(", ")}
                    </p>
                  )}

                  <div className="space-y-0.5">
                    {rule.actions.map((a, i) => (
                      <p key={i} className="text-xs text-[#666]">
                        → {actionSummary(a)}
                      </p>
                    ))}
                  </div>
                </div>

                {/* Edit + Delete — admin only */}
                {isAdmin && (
                  <div className="flex items-center gap-1 shrink-0">
                    {!showForm && (
                      <button
                        onClick={() => openFormForEdit(rule)}
                        className="text-[11px] px-2 py-1 rounded text-[#444] hover:text-white hover:bg-[#2a2a2a] transition-colors"
                        title="Edit rule"
                      >
                        Edit
                      </button>
                    )}
                    {confirmDeleteId === rule.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => void handleDelete(rule.id)}
                          className="text-[11px] px-2 py-1 rounded bg-red-600/20 text-red-400 hover:bg-red-600/30 transition-colors"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[11px] px-2 py-1 rounded text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(rule.id)}
                        className="text-[#333] hover:text-red-400 text-sm transition-colors"
                        title="Delete rule"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
        </div>{/* end scroll */}
      </div>{/* end content col */}
    </div>
  );
}
