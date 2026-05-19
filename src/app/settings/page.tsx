"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  getStoredAuth,
  type AuthState,
  type TeamMember,
  fetchChannels,
  fetchWorkspace,
  connectTelegramChannel,
  disconnectTelegramChannel,
  updateWorkspace,
  getTeamMembersApi,
  createAgentApi,
  deactivateAgentApi,
  reactivateAgentApi,
  type ChannelsData,
} from "@/shared/api/authApi";
import { seedConversations } from "@/shared/api/chatApiDomain";
import { LeftNav } from "@/widgets/LeftNav/LeftNav";
import { initials, timeAgo } from "@/entities/chat/ChatItem";
import { useTranslation } from "@/i18n";
import {
  fetchPipelines,
  createPipeline,
  updatePipeline,
  archivePipeline,
  createStage,
  updateStage,
  deleteStage,
  reorderStages,
  type Pipeline,
  type PipelineStage,
} from "@/shared/api/pipelineApi";
import {
  fetchServices,
  createService,
  updateService,
  deleteService,
  fetchResources,
  createResource,
  updateResource,
  deleteResource,
  type BookingService,
  type BookingResource,
} from "@/shared/api/bookingApi";
import { useTemplates } from "@/shared/hooks/useTemplates";
import { getUnknownVariables, ALLOWED_VARIABLES } from "@/shared/api/templatesApi";

type Tab = "workspace" | "team" | "channels" | "automation" | "pipelines" | "bookings" | "templates";
const TAB_IDS: Tab[] = ["workspace", "team", "channels", "automation", "pipelines", "bookings", "templates"];

type ConfirmModal = { message: string; onConfirm: () => void };

export default function SettingsPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("workspace");

  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<ConfirmModal | null>(null);

  // Channels state
  const [channels, setChannels] = useState<ChannelsData | null>(null);
  const [showTokenForm, setShowTokenForm] = useState(false);
  const [botToken, setBotToken] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  // Workspace state
  const [workspaceName, setWorkspaceName] = useState("");
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [workspaceSaved, setWorkspaceSaved] = useState(false);
  const [bookingSlug, setBookingSlug] = useState("");
  const [editingSlug, setEditingSlug] = useState("");
  const [savingSlug, setSavingSlug] = useState(false);
  const [slugSaved, setSlugSaved] = useState(false);
  const [slugError, setSlugError] = useState<string | null>(null);
  const [urlCopied, setUrlCopied] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoSuccess, setDemoSuccess] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  // Pipeline state
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [pipelinesLoaded, setPipelinesLoaded] = useState(false);
  const [pipelineError, setPipelineError] = useState<string | null>(null);
  const [creatingPipeline, setCreatingPipeline] = useState(false);
  const [newPipelineName, setNewPipelineName] = useState("");
  const [newPipelineColor, setNewPipelineColor] = useState("#3b82f6");
  const [expandedPipelineId, setExpandedPipelineId] = useState<string | null>(null);
  const [newStageName, setNewStageName] = useState("");
  const [newStageColor, setNewStageColor] = useState("#6b7280");
  const [addingStageForPipeline, setAddingStageForPipeline] = useState<string | null>(null);
  const [addingStageLoading, setAddingStageLoading] = useState(false);
  const [editingStage, setEditingStage] = useState<{ stageId: string; name: string; color: string } | null>(null);
  const [creatingPipelineLoading, setCreatingPipelineLoading] = useState(false);
  const [dragStageId, setDragStageId] = useState<string | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<string | null>(null);

  // Booking settings state
  const [services, setServices] = useState<BookingService[]>([]);
  const [resources, setResources] = useState<BookingResource[]>([]);
  const [bookingsLoaded, setBookingsLoaded] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [creatingService, setCreatingService] = useState(false);
  const [newServiceName, setNewServiceName] = useState("");
  const [newServiceDuration, setNewServiceDuration] = useState(60);
  const [newServicePrice, setNewServicePrice] = useState("");
  const [newServiceDescription, setNewServiceDescription] = useState("");
  const [creatingServiceLoading, setCreatingServiceLoading] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editServiceName, setEditServiceName] = useState("");
  const [editServiceDuration, setEditServiceDuration] = useState(60);
  const [editServicePrice, setEditServicePrice] = useState("");
  const [creatingResource, setCreatingResource] = useState(false);
  const [newResourceName, setNewResourceName] = useState("");
  const [newResourceTimezone, setNewResourceTimezone] = useState("UTC");
  const [creatingResourceLoading, setCreatingResourceLoading] = useState(false);
  const [editingResourceId, setEditingResourceId] = useState<string | null>(null);
  const [editResourceName, setEditResourceName] = useState("");
  const [editResourceTimezone, setEditResourceTimezone] = useState("UTC");

  // Template state
  const { templates, create: createTpl, update: updateTpl, remove: removeTpl } = useTemplates();
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplContent, setTplContent] = useState("");
  const [tplCategory, setTplCategory] = useState("general");
  const [tplSaving, setTplSaving] = useState(false);
  const [tplError, setTplError] = useState<string | null>(null);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editTplName, setEditTplName] = useState("");
  const [editTplContent, setEditTplContent] = useState("");
  const [editTplCategory, setEditTplCategory] = useState("general");
  const [editTplSaving, setEditTplSaving] = useState(false);
  const [editTplError, setEditTplError] = useState<string | null>(null);

  // Team state
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamLoaded, setTeamLoaded] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [showAddAgent, setShowAddAgent] = useState(false);
  const [newAgentName, setNewAgentName] = useState("");
  const [newAgentEmail, setNewAgentEmail] = useState("");
  const [newAgentPassword, setNewAgentPassword] = useState("");
  const [addAgentError, setAddAgentError] = useState("");
  const [addAgentLoading, setAddAgentLoading] = useState(false);

  const loadPipelines = useCallback(async () => {
    try {
      setPipelineError(null);
      const list = await fetchPipelines();
      setPipelines(list);
    } catch (e) {
      setPipelineError(e instanceof Error ? e.message : t("pipeline.error.default"));
    } finally {
      setPipelinesLoaded(true);
    }
  }, [t]);

  const handleCreatePipeline = async () => {
    const name = newPipelineName.trim();
    if (!name) return;
    setCreatingPipelineLoading(true);
    try {
      const p = await createPipeline({ name, color: newPipelineColor });
      setPipelines((prev) => [...prev, p]);
      setNewPipelineName("");
      setCreatingPipeline(false);
      setExpandedPipelineId(p.id);
    } catch (e) {
      setPipelineError(e instanceof Error ? e.message : t("pipeline.error.default"));
    } finally {
      setCreatingPipelineLoading(false);
    }
  };

  const handleArchivePipeline = (id: string) => {
    setConfirmModal({
      message: t("pipeline.confirm.archive"),
      onConfirm: () => {
        setConfirmModal(null);
        void (async () => {
          try {
            await archivePipeline(id);
            setPipelines((prev) => prev.filter((p) => p.id !== id));
            if (expandedPipelineId === id) setExpandedPipelineId(null);
          } catch (e) {
            setPipelineError(e instanceof Error ? e.message : t("pipeline.error.default"));
          }
        })();
      },
    });
  };

  const handleSetDefault = async (id: string) => {
    try {
      const updated = await updatePipeline(id, { isDefault: true });
      setPipelines((prev) => prev.map((p) => ({
        ...p,
        isDefault: p.id === id ? updated.isDefault : false,
      })));
    } catch (e) {
      setPipelineError(e instanceof Error ? e.message : t("pipeline.error.default"));
    }
  };

  const handleAddStage = async (pipelineId: string) => {
    const name = newStageName.trim();
    if (!name) return;
    setAddingStageLoading(true);
    try {
      const stage = await createStage(pipelineId, { name, color: newStageColor });
      setPipelines((prev) =>
        prev.map((p) =>
          p.id === pipelineId ? { ...p, stages: [...p.stages, stage] } : p,
        ),
      );
      setNewStageName("");
      setNewStageColor("#6b7280");
      setAddingStageForPipeline(null);
    } catch (e) {
      setPipelineError(e instanceof Error ? e.message : t("pipeline.error.default"));
    } finally {
      setAddingStageLoading(false);
    }
  };

  const handleSaveStage = async (pipelineId: string) => {
    if (!editingStage) return;
    try {
      const updated = await updateStage(pipelineId, editingStage.stageId, {
        name: editingStage.name,
        color: editingStage.color,
      });
      setPipelines((prev) =>
        prev.map((p) =>
          p.id === pipelineId
            ? { ...p, stages: p.stages.map((s) => (s.id === updated.id ? updated : s)) }
            : p,
        ),
      );
      setEditingStage(null);
    } catch (e) {
      setPipelineError(e instanceof Error ? e.message : t("pipeline.error.default"));
    }
  };

  const handleDeleteStage = async (pipelineId: string, stageId: string) => {
    try {
      await deleteStage(pipelineId, stageId);
      setPipelines((prev) =>
        prev.map((p) =>
          p.id === pipelineId
            ? { ...p, stages: p.stages.filter((s) => s.id !== stageId) }
            : p,
        ),
      );
    } catch (e) {
      setPipelineError(e instanceof Error ? e.message : t("pipeline.error.default"));
    }
  };

  const handleStageReorder = async (pipelineId: string, stages: PipelineStage[], fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    const reordered = [...stages];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    // Optimistic
    setPipelines((prev) =>
      prev.map((p) => (p.id === pipelineId ? { ...p, stages: reordered } : p)),
    );
    try {
      const saved = await reorderStages(pipelineId, reordered.map((s) => s.id));
      setPipelines((prev) =>
        prev.map((p) => (p.id === pipelineId ? { ...p, stages: saved } : p)),
      );
    } catch {
      // Rollback
      setPipelines((prev) =>
        prev.map((p) => (p.id === pipelineId ? { ...p, stages } : p)),
      );
    }
  };

  const loadBookingsSettings = useCallback(async () => {
    try {
      setBookingsError(null);
      const [svcs, rscs] = await Promise.all([fetchServices(), fetchResources()]);
      setServices(svcs);
      setResources(rscs);
    } catch (e) {
      setBookingsError(e instanceof Error ? e.message : t("booking.error.default"));
    } finally {
      setBookingsLoaded(true);
    }
  }, [t]);

  const handleCreateService = async () => {
    const name = newServiceName.trim();
    if (!name) return;
    setCreatingServiceLoading(true);
    try {
      const svc = await createService({
        name,
        description: newServiceDescription.trim() || undefined,
        durationMinutes: newServiceDuration,
        price: newServicePrice ? Number(newServicePrice) : undefined,
      });
      setServices((prev) => [...prev, svc]);
      setNewServiceName("");
      setNewServiceDescription("");
      setNewServiceDuration(60);
      setNewServicePrice("");
      setCreatingService(false);
    } catch (e) {
      setBookingsError(e instanceof Error ? e.message : t("booking.error.default"));
    } finally {
      setCreatingServiceLoading(false);
    }
  };

  const handleSaveService = async (svcId: string) => {
    try {
      const updated = await updateService(svcId, {
        name: editServiceName.trim() || undefined,
        durationMinutes: editServiceDuration,
        price: editServicePrice ? Number(editServicePrice) : undefined,
      });
      setServices((prev) => prev.map((s) => (s.id === svcId ? updated : s)));
      setEditingServiceId(null);
    } catch (e) {
      setBookingsError(e instanceof Error ? e.message : t("booking.error.default"));
    }
  };

  const handleDeleteService = (svcId: string) => {
    setConfirmModal({
      message: t("booking.settings.confirm.deleteService"),
      onConfirm: () => {
        setConfirmModal(null);
        void (async () => {
          try {
            await deleteService(svcId);
            setServices((prev) => prev.filter((s) => s.id !== svcId));
          } catch (e) {
            setBookingsError(e instanceof Error ? e.message : t("booking.error.default"));
          }
        })();
      },
    });
  };

  const handleCreateResource = async () => {
    const name = newResourceName.trim();
    if (!name) return;
    setCreatingResourceLoading(true);
    try {
      const rsc = await createResource({ name, timezone: newResourceTimezone });
      setResources((prev) => [...prev, rsc]);
      setNewResourceName("");
      setNewResourceTimezone("UTC");
      setCreatingResource(false);
    } catch (e) {
      setBookingsError(e instanceof Error ? e.message : t("booking.error.default"));
    } finally {
      setCreatingResourceLoading(false);
    }
  };

  const handleSaveResource = async (rscId: string) => {
    try {
      const updated = await updateResource(rscId, {
        name: editResourceName.trim() || undefined,
        timezone: editResourceTimezone,
      });
      setResources((prev) => prev.map((r) => (r.id === rscId ? updated : r)));
      setEditingResourceId(null);
    } catch (e) {
      setBookingsError(e instanceof Error ? e.message : t("booking.error.default"));
    }
  };

  const handleDeleteResource = (rscId: string) => {
    setConfirmModal({
      message: t("booking.settings.confirm.deleteResource"),
      onConfirm: () => {
        setConfirmModal(null);
        void (async () => {
          try {
            await deleteResource(rscId);
            setResources((prev) => prev.filter((r) => r.id !== rscId));
          } catch (e) {
            setBookingsError(e instanceof Error ? e.message : t("booking.error.default"));
          }
        })();
      },
    });
  };

  const loadChannels = useCallback(async () => {
    try {
      setSettingsError(null);
      const data = await fetchChannels();
      setChannels(data);
    } catch (e) {
      setSettingsError(e instanceof Error ? e.message : "Failed to fetch channels");
    }
  }, []);

  const loadWorkspaceName = useCallback(async () => {
    try {
      const { name, bookingSlug: slug } = await fetchWorkspace();
      if (name) setWorkspaceName(name);
      if (slug) { setBookingSlug(slug); setEditingSlug(slug); }
    } catch { /* non-critical */ }
  }, []);

  const loadTeamMembers = useCallback(async () => {
    try {
      const members = await getTeamMembersApi();
      setTeamMembers(members);
    } catch { /* non-critical */ }
    finally { setTeamLoaded(true); }
  }, []);

  useEffect(() => {
    const syncAuth = () => {
      const storedAuth = getStoredAuth();
      if (!storedAuth) { router.replace("/login"); return; }
      setAuth(storedAuth);
      setReady(true);
      loadChannels();
      loadWorkspaceName();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === "auth") syncAuth();
    };
    syncAuth();
    window.addEventListener("auth:changed", syncAuth);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("auth:changed", syncAuth);
      window.removeEventListener("storage", handleStorage);
    };
  }, [loadChannels, loadWorkspaceName, router]);

  useEffect(() => {
    if (activeTab === "team" && !teamLoaded) loadTeamMembers();
  }, [activeTab, teamLoaded, loadTeamMembers]);

  useEffect(() => {
    if (activeTab === "pipelines" && !pipelinesLoaded) loadPipelines();
  }, [activeTab, pipelinesLoaded, loadPipelines]);

  useEffect(() => {
    if (activeTab === "bookings" && !bookingsLoaded) loadBookingsSettings();
  }, [activeTab, bookingsLoaded, loadBookingsSettings]);

  const handleConnect = async () => {
    if (!botToken.trim()) return;
    setConnecting(true);
    setConnectError(null);
    try {
      await connectTelegramChannel(botToken.trim());
      setBotToken("");
      setShowTokenForm(false);
      await loadChannels();
    } catch (e) {
      setConnectError(e instanceof Error ? e.message : "Failed to connect");
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    setConfirmModal({
      message: t("settings.confirm.disconnect"),
      onConfirm: () => {
        setConfirmModal(null);
        void (async () => {
          try {
            await disconnectTelegramChannel();
            await loadChannels();
          } catch (e) {
            setSettingsError(e instanceof Error ? e.message : "Failed to disconnect Telegram");
          }
        })();
      },
    });
  };

  const handleSaveWorkspace = async () => {
    if (!workspaceName.trim()) return;
    setSavingWorkspace(true);
    try {
      await updateWorkspace({ name: workspaceName.trim() });
      setWorkspaceSaved(true);
      setTimeout(() => setWorkspaceSaved(false), 2000);
    } catch (e) {
      setSettingsError(e instanceof Error ? e.message : "Failed to update workspace");
    } finally {
      setSavingWorkspace(false);
    }
  };

  const handleSaveSlug = async () => {
    const slug = editingSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (!slug) return;
    setSavingSlug(true);
    setSlugError(null);
    try {
      await updateWorkspace({ bookingSlug: slug });
      setBookingSlug(slug);
      setEditingSlug(slug);
      setSlugSaved(true);
      setTimeout(() => setSlugSaved(false), 2000);
    } catch (e) {
      setSlugError(e instanceof Error ? e.message : "Failed to update slug");
    } finally {
      setSavingSlug(false);
    }
  };

  const handleCopyBookingUrl = async () => {
    const url = `${window.location.origin}/book/${bookingSlug}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setUrlCopied(true);
    setTimeout(() => setUrlCopied(false), 2000);
  };

  const handleLoadDemo = async () => {
    setDemoLoading(true);
    setDemoSuccess(false);
    setDemoError(null);
    try {
      await seedConversations();
      setDemoSuccess(true);
      setTimeout(() => router.push("/inbox"), 1200);
    } catch (e) {
      setDemoError(e instanceof Error ? e.message : "Failed to generate demo data");
    } finally {
      setDemoLoading(false);
    }
  };

  const handleCreateTemplate = async () => {
    const name = tplName.trim();
    const content = tplContent.trim();
    if (!name || !content) return;
    setTplSaving(true);
    setTplError(null);
    try {
      await createTpl({ name, content, category: tplCategory.trim() || "general" });
      setTplName("");
      setTplContent("");
      setTplCategory("general");
      setShowTemplateForm(false);
    } catch (e) {
      setTplError(e instanceof Error ? e.message : t("template.error.default"));
    } finally {
      setTplSaving(false);
    }
  };

  const handleSaveTemplate = async (id: string) => {
    const name = editTplName.trim();
    const content = editTplContent.trim();
    if (!name || !content) return;
    setEditTplSaving(true);
    setEditTplError(null);
    try {
      await updateTpl(id, { name, content, category: editTplCategory.trim() || "general" });
      setEditingTemplateId(null);
    } catch (e) {
      setEditTplError(e instanceof Error ? e.message : t("template.error.default"));
    } finally {
      setEditTplSaving(false);
    }
  };

  const handleDeleteTemplate = (id: string, name: string) => {
    setConfirmModal({
      message: `${t("template.confirm.delete")} "${name}"?`,
      onConfirm: () => {
        setConfirmModal(null);
        void removeTpl(id).catch(() => {});
      },
    });
  };

  const handleAddAgent = async () => {
    setAddAgentError("");
    setAddAgentLoading(true);
    try {
      const member = await createAgentApi(newAgentEmail, newAgentPassword, newAgentName);
      setTeamMembers((prev) => [...prev, member]);
      setNewAgentName("");
      setNewAgentEmail("");
      setNewAgentPassword("");
      setShowAddAgent(false);
    } catch (err) {
      setAddAgentError(err instanceof Error ? err.message : "Failed to create agent");
    } finally {
      setAddAgentLoading(false);
    }
  };

  const handleDeactivate = (id: string) => {
    setConfirmModal({
      message: t("settings.confirm.deactivate"),
      onConfirm: () => {
        setConfirmModal(null);
        setActionId(id);
        void (async () => {
          try {
            await deactivateAgentApi(id);
            setTeamMembers((prev) => prev.map((m) => m.id === id ? { ...m, isActive: false } : m));
          } catch (e) {
            setSettingsError(e instanceof Error ? e.message : "Failed to deactivate");
          } finally {
            setActionId(null);
          }
        })();
      },
    });
  };

  const handleReactivate = async (id: string) => {
    setActionId(id);
    try {
      await reactivateAgentApi(id);
      setTeamMembers((prev) => prev.map((m) => m.id === id ? { ...m, isActive: true } : m));
    } catch (e) {
      setSettingsError(e instanceof Error ? e.message : "Failed to reactivate");
    } finally {
      setActionId(null);
    }
  };

  if (!ready) return <div className="h-screen bg-[#141414]" />;

  const tg = channels?.telegram;
  const isAdmin = auth?.user?.role === "admin";

  return (
    <div className="flex h-screen bg-[#141414] text-white">
      <LeftNav />

      {/* Confirm modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setConfirmModal(null)} />
          <div className="relative bg-[#1a1a1a] border border-[#2d2d2d] rounded-xl p-6 max-w-sm w-full mx-4 shadow-xl">
            <p className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-3">
              {t("settings.confirm.title")}
            </p>
            <p className="text-sm text-white mb-5">{confirmModal.message}</p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-lg border border-[#2d2d2d] text-[#555] hover:text-white text-sm transition-colors"
              >
                {t("settings.confirm.cancel")}
              </button>
              <button
                onClick={() => confirmModal.onConfirm()}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition-colors"
              >
                {t("settings.confirm.ok")}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-14 border-b border-[#2d2d2d] flex items-center px-6 shrink-0">
          <h1 className="text-sm font-semibold text-white">{t("settings.title")}</h1>
        </div>

        {/* Tab bar */}
        <div className="border-b border-[#2d2d2d] px-6 flex gap-1 shrink-0">
          {TAB_IDS.map((id) => (
            <button
              key={id}
              onClick={() => { setActiveTab(id); setSettingsError(null); }}
              className={`py-3 px-3 text-xs font-medium transition-colors border-b-2 -mb-px ${
                activeTab === id
                  ? "border-blue-500 text-white"
                  : "border-transparent text-[#555] hover:text-[#888]"
              }`}
            >
              {t(`settings.tab.${id}`)}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-xl mx-auto px-6 py-8 space-y-8">

            {settingsError && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-400">
                {settingsError}
              </div>
            )}

            {/* ── WORKSPACE TAB ── */}
            {activeTab === "workspace" && (
              <>
                <section>
                  <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-4">
                    {t("settings.workspace.section")}
                  </h2>
                  <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] px-4 py-4">
                    <label className="block text-[11px] text-[#555] uppercase tracking-widest mb-2">
                      {t("settings.workspace.name")}
                    </label>
                    {isAdmin ? (
                      <div className="flex gap-2">
                        <input
                          value={workspaceName}
                          onChange={(e) => setWorkspaceName(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleSaveWorkspace()}
                          placeholder={auth?.user?.name ?? "My workspace"}
                          className="flex-1 bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                        />
                        <button
                          onClick={handleSaveWorkspace}
                          disabled={savingWorkspace || !workspaceName.trim()}
                          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors shrink-0"
                        >
                          {workspaceSaved
                            ? t("settings.workspace.saved")
                            : savingWorkspace
                            ? t("settings.workspace.saving")
                            : t("settings.workspace.save")}
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm text-[#888]">{workspaceName || "—"}</p>
                    )}
                  </div>
                </section>

                {isAdmin && (
                  <section>
                    <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-4">
                      {t("book.workspace.bookingPage")}
                    </h2>
                    <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] px-4 py-4 space-y-3">
                      {bookingSlug && (
                        <div>
                          <label className="block text-[11px] text-[#555] uppercase tracking-widest mb-2">
                            {t("book.workspace.bookingUrl")}
                          </label>
                          <div className="flex items-center gap-2">
                            <p className="text-xs text-[#888] bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 flex-1 truncate font-mono">
                              /book/{bookingSlug}
                            </p>
                            <button
                              onClick={handleCopyBookingUrl}
                              className="px-3 py-2 rounded-lg border border-[#2d2d2d] text-xs text-[#555] hover:text-white transition-colors shrink-0"
                            >
                              {urlCopied ? t("book.workspace.copied") : t("book.workspace.copyUrl")}
                            </button>
                          </div>
                        </div>
                      )}
                      <div>
                        <label className="block text-[11px] text-[#555] uppercase tracking-widest mb-2">
                          {t("book.workspace.slug")}
                        </label>
                        <div className="flex gap-2">
                          <input
                            value={editingSlug}
                            onChange={(e) => setEditingSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                            onKeyDown={(e) => e.key === "Enter" && void handleSaveSlug()}
                            placeholder="my-business"
                            className="flex-1 bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors font-mono"
                          />
                          <button
                            onClick={handleSaveSlug}
                            disabled={savingSlug || !editingSlug.trim()}
                            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors shrink-0"
                          >
                            {slugSaved
                              ? t("book.workspace.slugSaved")
                              : savingSlug
                              ? t("book.workspace.savingSlug")
                              : t("book.workspace.saveSlug")}
                          </button>
                        </div>
                        <p className="mt-1.5 text-[10px] text-[#444]">{t("book.workspace.slugHint")}</p>
                        {slugError && (
                          <p className="mt-1.5 text-[10px] text-red-400">{slugError}</p>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                {isAdmin && (
                  <section>
                    <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-4">
                      {t("settings.workspace.tools")}
                    </h2>
                    <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] px-4 py-4 space-y-3">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-white">{t("settings.workspace.demo.title")}</p>
                          <p className="text-xs text-[#555] mt-0.5">
                            {t("settings.workspace.demo.description")}
                          </p>
                        </div>
                        <button
                          onClick={handleLoadDemo}
                          disabled={demoLoading}
                          className="px-4 py-2 rounded-lg bg-[#242424] border border-[#2d2d2d] hover:border-[#444] hover:text-white text-[#888] text-sm font-medium transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
                        >
                          {demoLoading && (
                            <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          )}
                          {demoLoading ? t("settings.workspace.demo.generating") : t("settings.workspace.demo.generate")}
                        </button>
                      </div>
                      {demoSuccess && (
                        <div className="px-3 py-2 rounded-lg text-xs bg-green-500/10 border border-green-500/20 text-green-400">
                          {t("settings.workspace.demo.success")}
                        </div>
                      )}
                      {demoError && (
                        <div className="px-3 py-2 rounded-lg text-xs bg-red-500/10 border border-red-500/20 text-red-400">
                          {demoError}
                        </div>
                      )}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* ── TEAM TAB ── */}
            {activeTab === "team" && (
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest">
                    {t("settings.team.section")}
                  </h2>
                  {isAdmin && !showAddAgent && (
                    <button
                      onClick={() => setShowAddAgent(true)}
                      className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                    >
                      {t("settings.team.add")}
                    </button>
                  )}
                </div>

                {isAdmin && showAddAgent && (
                  <div className="mb-4 p-4 rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] flex flex-col gap-2.5">
                    <p className="text-xs font-medium text-[#888] mb-0.5">{t("settings.team.newAgent")}</p>
                    <input
                      type="text"
                      value={newAgentName}
                      onChange={(e) => setNewAgentName(e.target.value)}
                      placeholder={t("settings.team.placeholder.name")}
                      className="bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                    />
                    <input
                      type="email"
                      value={newAgentEmail}
                      onChange={(e) => setNewAgentEmail(e.target.value)}
                      placeholder={t("settings.team.placeholder.email")}
                      className="bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                    />
                    <input
                      type="password"
                      value={newAgentPassword}
                      onChange={(e) => setNewAgentPassword(e.target.value)}
                      placeholder={t("settings.team.placeholder.password")}
                      className="bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                    />
                    {addAgentError && (
                      <p className="text-xs text-red-400">{addAgentError}</p>
                    )}
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={handleAddAgent}
                        disabled={addAgentLoading || !newAgentName.trim() || !newAgentEmail.trim() || !newAgentPassword.trim()}
                        className="flex-1 text-xs py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {addAgentLoading ? t("settings.team.creating") : t("settings.team.create")}
                      </button>
                      <button
                        onClick={() => { setShowAddAgent(false); setAddAgentError(""); }}
                        className="text-xs px-3 py-2 rounded-lg border border-[#2d2d2d] text-[#555] hover:text-white transition-colors"
                      >
                        {t("settings.team.cancel")}
                      </button>
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] divide-y divide-[#2d2d2d]">
                  {!teamLoaded ? (
                    <div className="divide-y divide-[#2d2d2d]">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="flex items-center gap-3 px-4 py-3.5 animate-pulse">
                          <div className="w-8 h-8 rounded-full bg-[#272727] shrink-0" />
                          <div className="flex-1 space-y-2">
                            <div className="h-2.5 bg-[#272727] rounded w-28" />
                            <div className="h-2 bg-[#272727] rounded w-40" />
                          </div>
                          <div className="h-4 w-10 bg-[#272727] rounded-full" />
                        </div>
                      ))}
                    </div>
                  ) : teamMembers.length === 0 ? (
                    <div className="px-4 py-8 flex flex-col items-center gap-3">
                      <p className="text-xs text-[#555] text-center">{t("settings.team.empty")}</p>
                      {isAdmin && (
                        <button
                          onClick={() => setShowAddAgent(true)}
                          className="text-xs px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors"
                        >
                          {t("settings.team.addFirst")}
                        </button>
                      )}
                    </div>
                  ) : (
                    teamMembers.map((m) => {
                      const isMe = m.id === auth?.user?.id;
                      const isPending = actionId === m.id;
                      return (
                        <div
                          key={m.id}
                          className={`flex items-center gap-3 px-4 py-3 ${!m.isActive ? "opacity-50" : ""}`}
                        >
                          <div className="w-8 h-8 rounded-full bg-[#2d2d2d] flex items-center justify-center text-xs font-semibold text-[#888] select-none shrink-0">
                            {initials(m.name)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs text-[#ccc] truncate">
                              {m.name}
                              {isMe && <span className="ml-1 text-[#555]">({t("settings.team.you")})</span>}
                            </p>
                            <p className="text-[10px] text-[#555] truncate">{m.email}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              {m.assignedConversationsCount > 0 && (
                                <span className="text-[10px] text-[#444]">
                                  {m.assignedConversationsCount} {t("settings.team.assigned")}
                                </span>
                              )}
                              {m.lastSeenAt && (
                                <span className="text-[10px] text-[#3a3a3a]">
                                  {m.assignedConversationsCount > 0 ? "·" : ""} {t("settings.team.active")} {timeAgo(m.lastSeenAt)}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                              m.role === "admin"
                                ? "bg-blue-900/40 text-blue-400"
                                : "bg-[#2a2a2a] text-[#555]"
                            }`}>
                              {m.role === "admin" ? t("panel.role.admin") : t("panel.role.agent")}
                            </span>
                            {!m.isActive && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#2a2a2a] text-[#555]">
                                {t("settings.team.inactive")}
                              </span>
                            )}
                            {isAdmin && !isMe && m.role !== "admin" && (
                              m.isActive ? (
                                <button
                                  onClick={() => handleDeactivate(m.id)}
                                  disabled={isPending}
                                  className="text-[11px] text-[#555] hover:text-red-400 transition-colors disabled:opacity-40"
                                >
                                  {isPending ? "…" : t("settings.team.deactivate")}
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleReactivate(m.id)}
                                  disabled={isPending}
                                  className="text-[11px] text-[#555] hover:text-green-400 transition-colors disabled:opacity-40"
                                >
                                  {isPending ? "…" : t("settings.team.reactivate")}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            )}

            {/* ── CHANNELS TAB ── */}
            {activeTab === "channels" && (
              <section>
                <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-4">
                  {t("settings.channels.section")}
                </h2>

                <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] divide-y divide-[#2d2d2d]">
                  {/* Telegram */}
                  <div className="px-4 py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-[#229ED9]/15 flex items-center justify-center text-[#229ED9] text-sm font-bold shrink-0">
                          T
                        </div>
                        <div>
                          <p className="text-sm font-medium text-white">Telegram</p>
                          {tg?.connected && tg.botName ? (
                            <p className="text-xs text-[#555]">
                              {tg.botName}
                              {tg.botUsername ? ` · @${tg.botUsername}` : ""}
                            </p>
                          ) : (
                            <p className="text-xs text-[#555]">{t("settings.channels.telegram.subtitle")}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {channels === null ? (
                          <span className="text-xs text-[#444]">{t("settings.channels.loading")}</span>
                        ) : tg?.connected ? (
                          <>
                            <span className="text-xs px-2 py-0.5 rounded-full bg-green-500/15 text-green-400 font-medium">
                              {t("settings.channels.connected")}
                            </span>
                            {isAdmin && (
                              <button
                                onClick={handleDisconnect}
                                className="text-xs text-[#444] hover:text-red-400 transition-colors"
                              >
                                {t("settings.channels.disconnect")}
                              </button>
                            )}
                          </>
                        ) : isAdmin ? (
                          <button
                            onClick={() => { setShowTokenForm(true); setConnectError(null); }}
                            className="text-xs px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors"
                          >
                            {t("settings.channels.connect")}
                          </button>
                        ) : (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-[#2a2a2a] text-[#555]">
                            {t("settings.channels.notConnected")}
                          </span>
                        )}
                      </div>
                    </div>

                    {tg?.connected && !tg.webhookSet && (
                      <div className="mt-3 p-3 rounded-lg bg-yellow-600/10 border border-yellow-600/20">
                        <p className="text-xs text-yellow-400">
                          {t("settings.channels.telegram.webhookWarning")}
                        </p>
                      </div>
                    )}

                    {showTokenForm && !tg?.connected && (
                      <div className="mt-4 space-y-3">
                        <div className="p-3 rounded-lg bg-[#242424] border border-[#2d2d2d] text-xs text-[#666] leading-relaxed">
                          <p className="font-medium text-[#888] mb-1">{t("settings.channels.telegram.howTo.title")}</p>
                          <ol className="list-decimal list-inside space-y-0.5">
                            <li>{t("settings.channels.telegram.howTo.step1")}</li>
                            <li>{t("settings.channels.telegram.howTo.step2")}</li>
                            <li>{t("settings.channels.telegram.howTo.step3")}</li>
                          </ol>
                        </div>
                        {connectError && (
                          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400">
                            {connectError}
                          </div>
                        )}
                        <div className="flex gap-2">
                          <input
                            value={botToken}
                            onChange={(e) => setBotToken(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleConnect()}
                            placeholder="123456789:ABCdef..."
                            className="flex-1 bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors font-mono"
                            autoFocus
                          />
                          <button
                            onClick={handleConnect}
                            disabled={connecting || !botToken.trim()}
                            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors shrink-0 flex items-center gap-2"
                          >
                            {connecting && (
                              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            )}
                            {connecting ? t("settings.channels.connecting") : t("settings.channels.connect")}
                          </button>
                          <button
                            onClick={() => { setShowTokenForm(false); setConnectError(null); setBotToken(""); }}
                            className="px-3 py-2 rounded-lg border border-[#2d2d2d] text-[#555] hover:text-white text-sm transition-colors"
                          >
                            {t("settings.channels.cancel")}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Instagram — coming soon */}
                  <div className="px-4 py-4 flex items-center justify-between opacity-40">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-pink-500/15 flex items-center justify-center text-pink-400 text-sm font-bold shrink-0">
                        IG
                      </div>
                      <div>
                        <p className="text-sm font-medium text-white">Instagram</p>
                        <p className="text-xs text-[#555]">{t("settings.channels.instagram.subtitle")}</p>
                      </div>
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded-full border border-[#2d2d2d] text-[#555]">
                      {t("settings.channels.comingSoon")}
                    </span>
                  </div>

                  {/* WhatsApp — coming soon */}
                  <div className="px-4 py-4 flex items-center justify-between opacity-40">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-green-500/15 flex items-center justify-center text-green-400 text-sm font-bold shrink-0">
                        WA
                      </div>
                      <div>
                        <p className="text-sm font-medium text-white">WhatsApp</p>
                        <p className="text-xs text-[#555]">{t("settings.channels.whatsapp.subtitle")}</p>
                      </div>
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded-full border border-[#2d2d2d] text-[#555]">
                      {t("settings.channels.comingSoon")}
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* ── PIPELINES TAB ── */}
            {activeTab === "pipelines" && (
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest">
                    {t("pipeline.settings.section")}
                  </h2>
                  {isAdmin && !creatingPipeline && (
                    <button
                      onClick={() => setCreatingPipeline(true)}
                      className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                    >
                      {t("pipeline.settings.new")}
                    </button>
                  )}
                </div>

                {pipelineError && (
                  <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                    {pipelineError}
                  </div>
                )}

                {isAdmin && creatingPipeline && (
                  <div className="mb-4 rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] p-4 space-y-3">
                    <p className="text-xs font-medium text-[#888]">{t("pipeline.settings.new")}</p>
                    <div className="flex gap-2">
                      <input
                        autoFocus
                        value={newPipelineName}
                        onChange={(e) => setNewPipelineName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleCreatePipeline()}
                        placeholder={t("pipeline.settings.placeholder")}
                        className="flex-1 bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                      />
                      <input
                        type="color"
                        value={newPipelineColor}
                        onChange={(e) => setNewPipelineColor(e.target.value)}
                        className="w-10 h-9 rounded-lg border border-[#2d2d2d] bg-[#242424] cursor-pointer"
                        title={t("pipeline.color")}
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={handleCreatePipeline}
                        disabled={creatingPipelineLoading || !newPipelineName.trim()}
                        className="flex-1 text-xs py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {creatingPipelineLoading ? t("pipeline.creating") : t("pipeline.create")}
                      </button>
                      <button
                        onClick={() => { setCreatingPipeline(false); setNewPipelineName(""); }}
                        className="text-xs px-3 py-2 rounded-lg border border-[#2d2d2d] text-[#555] hover:text-white transition-colors"
                      >
                        {t("pipeline.stage.cancel")}
                      </button>
                    </div>
                  </div>
                )}

                {!pipelinesLoaded ? (
                  <div className="space-y-2">
                    {[0, 1].map((i) => (
                      <div key={i} className="h-14 rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] animate-pulse" />
                    ))}
                  </div>
                ) : pipelines.length === 0 ? (
                  <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] px-4 py-8 text-center">
                    <p className="text-xs text-[#555]">{t("pipeline.empty.title")}</p>
                    <p className="text-[11px] text-[#3a3a3a] mt-1">{t("pipeline.empty.description")}</p>
                    {isAdmin && (
                      <button
                        onClick={() => setCreatingPipeline(true)}
                        className="mt-3 text-xs px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                      >
                        {t("pipeline.create")}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pipelines.map((pipeline) => {
                      const isExpanded = expandedPipelineId === pipeline.id;
                      return (
                        <div key={pipeline.id} className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] overflow-hidden">
                          {/* Pipeline header */}
                          <div
                            className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-[#222] transition-colors"
                            onClick={() => setExpandedPipelineId(isExpanded ? null : pipeline.id)}
                          >
                            {pipeline.color && (
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: pipeline.color }} />
                            )}
                            <p className="text-sm font-medium text-white flex-1 truncate">{pipeline.name}</p>
                            {pipeline.isDefault && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-400">
                                {t("pipeline.default")}
                              </span>
                            )}
                            <span className="text-[10px] text-[#444]">{pipeline.stages.length} stages</span>
                            {isAdmin && (
                              <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                                {!pipeline.isDefault && (
                                  <button
                                    onClick={() => handleSetDefault(pipeline.id)}
                                    className="text-[11px] text-[#444] hover:text-blue-400 transition-colors"
                                  >
                                    ★
                                  </button>
                                )}
                                <button
                                  onClick={() => handleArchivePipeline(pipeline.id)}
                                  className="text-[11px] text-[#444] hover:text-red-400 transition-colors"
                                >
                                  {t("pipeline.archive")}
                                </button>
                              </div>
                            )}
                            <span className="text-[#555] text-xs ml-1">{isExpanded ? "▲" : "▼"}</span>
                          </div>

                          {/* Stages list */}
                          {isExpanded && (
                            <div className="border-t border-[#2d2d2d] px-4 py-3 space-y-1.5">
                              {pipeline.stages.length === 0 && (
                                <p className="text-xs text-[#444] italic py-1">{t("pipeline.stages.empty")}</p>
                              )}
                              {pipeline.stages.map((stage, idx) => (
                                <div
                                  key={stage.id}
                                  draggable={isAdmin}
                                  onDragStart={() => setDragStageId(stage.id)}
                                  onDragOver={(e) => { e.preventDefault(); setDragOverStageId(stage.id); }}
                                  onDragLeave={() => setDragOverStageId(null)}
                                  onDrop={() => {
                                    setDragOverStageId(null);
                                    if (!dragStageId || dragStageId === stage.id) { setDragStageId(null); return; }
                                    const fromIdx = pipeline.stages.findIndex((s) => s.id === dragStageId);
                                    void handleStageReorder(pipeline.id, pipeline.stages, fromIdx, idx);
                                    setDragStageId(null);
                                  }}
                                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 transition-colors ${
                                    dragOverStageId === stage.id ? "bg-blue-500/10 border border-blue-500/30" : "bg-[#242424] border border-transparent"
                                  }`}
                                >
                                  {isAdmin && <span className="text-[#333] cursor-grab text-xs">⋮⋮</span>}
                                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: stage.color ?? "#555" }} />

                                  {editingStage?.stageId === stage.id ? (
                                    <div className="flex-1 flex items-center gap-2">
                                      <input
                                        autoFocus
                                        value={editingStage.name}
                                        onChange={(e) => setEditingStage((prev) => prev ? { ...prev, name: e.target.value } : null)}
                                        className="flex-1 bg-[#1e1e1e] border border-[#3d3d3d] rounded px-2 py-1 text-xs text-white outline-none"
                                      />
                                      <input
                                        type="color"
                                        value={editingStage.color}
                                        onChange={(e) => setEditingStage((prev) => prev ? { ...prev, color: e.target.value } : null)}
                                        className="w-6 h-6 rounded border border-[#3d3d3d] bg-transparent cursor-pointer"
                                      />
                                      <button onClick={() => handleSaveStage(pipeline.id)} className="text-[11px] text-blue-400 hover:text-blue-300">{t("pipeline.stage.save")}</button>
                                      <button onClick={() => setEditingStage(null)} className="text-[11px] text-[#444] hover:text-[#666]">{t("pipeline.stage.cancel")}</button>
                                    </div>
                                  ) : (
                                    <>
                                      <p className="text-xs text-[#ccc] flex-1 truncate">{stage.name}</p>
                                      {stage.isFinal && (
                                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-green-500/15 text-green-500">{t("pipeline.stage.isFinal")}</span>
                                      )}
                                      {isAdmin && (
                                        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 shrink-0">
                                          <button
                                            onClick={() => setEditingStage({ stageId: stage.id, name: stage.name, color: stage.color ?? "#6b7280" })}
                                            className="text-[11px] text-[#444] hover:text-[#888] transition-colors"
                                          >
                                            {t("pipeline.stage.edit")}
                                          </button>
                                          <button
                                            onClick={() => handleDeleteStage(pipeline.id, stage.id)}
                                            className="text-[11px] text-[#444] hover:text-red-400 transition-colors"
                                          >
                                            {t("pipeline.stage.delete")}
                                          </button>
                                        </div>
                                      )}
                                    </>
                                  )}
                                </div>
                              ))}

                              {/* Add stage form */}
                              {isAdmin && (
                                addingStageForPipeline === pipeline.id ? (
                                  <div className="flex items-center gap-2 mt-2">
                                    <input
                                      autoFocus
                                      value={newStageName}
                                      onChange={(e) => setNewStageName(e.target.value)}
                                      onKeyDown={(e) => e.key === "Enter" && handleAddStage(pipeline.id)}
                                      placeholder={t("pipeline.stage.name")}
                                      className="flex-1 bg-[#242424] border border-[#3d3d3d] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#444] outline-none focus:border-blue-500"
                                    />
                                    <input
                                      type="color"
                                      value={newStageColor}
                                      onChange={(e) => setNewStageColor(e.target.value)}
                                      className="w-8 h-7 rounded border border-[#2d2d2d] bg-[#242424] cursor-pointer"
                                    />
                                    <button
                                      onClick={() => handleAddStage(pipeline.id)}
                                      disabled={addingStageLoading || !newStageName.trim()}
                                      className="text-xs px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-40"
                                    >
                                      {addingStageLoading ? t("pipeline.stage.creating") : t("pipeline.stage.create")}
                                    </button>
                                    <button
                                      onClick={() => { setAddingStageForPipeline(null); setNewStageName(""); }}
                                      className="text-xs text-[#444] hover:text-[#666]"
                                    >
                                      {t("pipeline.stage.cancel")}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => { setAddingStageForPipeline(pipeline.id); setNewStageName(""); }}
                                    className="text-xs text-[#444] hover:text-blue-400 transition-colors mt-1"
                                  >
                                    {t("pipeline.stage.add")}
                                  </button>
                                )
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* ── BOOKINGS TAB ── */}
            {activeTab === "bookings" && (
              <>
                {bookingsError && (
                  <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                    {bookingsError}
                  </div>
                )}

                {/* Services */}
                <section>
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest">
                      {t("booking.settings.services.section")}
                    </h2>
                    {isAdmin && !creatingService && (
                      <button
                        onClick={() => setCreatingService(true)}
                        className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                      >
                        {t("booking.settings.services.new")}
                      </button>
                    )}
                  </div>

                  {isAdmin && creatingService && (
                    <div className="mb-4 rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] p-4 space-y-3">
                      <input
                        autoFocus
                        value={newServiceName}
                        onChange={(e) => setNewServiceName(e.target.value)}
                        placeholder={t("booking.settings.services.name")}
                        className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                      />
                      <input
                        value={newServiceDescription}
                        onChange={(e) => setNewServiceDescription(e.target.value)}
                        placeholder={t("booking.settings.services.description")}
                        className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                      />
                      <div className="flex gap-2">
                        <div className="flex-1">
                          <label className="block text-[10px] text-[#555] mb-1">{t("booking.settings.services.duration")}</label>
                          <input
                            type="number"
                            value={newServiceDuration}
                            onChange={(e) => setNewServiceDuration(Number(e.target.value))}
                            min={5}
                            className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500 transition-colors"
                          />
                        </div>
                        <div className="flex-1">
                          <label className="block text-[10px] text-[#555] mb-1">{t("booking.settings.services.price")}</label>
                          <input
                            type="number"
                            value={newServicePrice}
                            onChange={(e) => setNewServicePrice(e.target.value)}
                            placeholder="0.00"
                            min={0}
                            className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={handleCreateService}
                          disabled={creatingServiceLoading || !newServiceName.trim()}
                          className="flex-1 text-xs py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {creatingServiceLoading ? t("booking.settings.services.creating") : t("booking.settings.services.create")}
                        </button>
                        <button
                          onClick={() => { setCreatingService(false); setNewServiceName(""); }}
                          className="text-xs px-3 py-2 rounded-lg border border-[#2d2d2d] text-[#555] hover:text-white transition-colors"
                        >
                          {t("booking.settings.services.cancel")}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] divide-y divide-[#2d2d2d]">
                    {!bookingsLoaded ? (
                      <div className="px-4 py-3 text-xs text-[#444]">{t("common.loading")}</div>
                    ) : services.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[#555]">
                        {t("booking.settings.services.empty")}
                      </div>
                    ) : services.map((svc) => (
                      <div key={svc.id} className="flex items-center gap-3 px-4 py-3">
                        {editingServiceId === svc.id ? (
                          <div className="flex-1 flex items-center gap-2">
                            <input
                              autoFocus
                              value={editServiceName}
                              onChange={(e) => setEditServiceName(e.target.value)}
                              className="flex-1 bg-[#242424] border border-[#3d3d3d] rounded px-2 py-1 text-xs text-white outline-none"
                            />
                            <input
                              type="number"
                              value={editServiceDuration}
                              onChange={(e) => setEditServiceDuration(Number(e.target.value))}
                              min={5}
                              className="w-16 bg-[#242424] border border-[#3d3d3d] rounded px-2 py-1 text-xs text-white outline-none"
                            />
                            <input
                              type="number"
                              value={editServicePrice}
                              onChange={(e) => setEditServicePrice(e.target.value)}
                              placeholder="price"
                              className="w-16 bg-[#242424] border border-[#3d3d3d] rounded px-2 py-1 text-xs text-white outline-none"
                            />
                            <button onClick={() => handleSaveService(svc.id)} className="text-[11px] text-blue-400 hover:text-blue-300">{t("booking.settings.services.save")}</button>
                            <button onClick={() => setEditingServiceId(null)} className="text-[11px] text-[#444] hover:text-[#666]">{t("booking.settings.services.cancel")}</button>
                          </div>
                        ) : (
                          <>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-[#ccc] truncate">{svc.name}</p>
                              <p className="text-[10px] text-[#555]">
                                {svc.durationMinutes} {t("booking.minutes")}
                                {svc.price != null && ` · $${svc.price}`}
                              </p>
                            </div>
                            {isAdmin && (
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  onClick={() => { setEditingServiceId(svc.id); setEditServiceName(svc.name); setEditServiceDuration(svc.durationMinutes); setEditServicePrice(svc.price != null ? String(svc.price) : ""); }}
                                  className="text-[11px] text-[#444] hover:text-[#888] transition-colors"
                                >
                                  {t("booking.settings.services.edit")}
                                </button>
                                <button
                                  onClick={() => handleDeleteService(svc.id)}
                                  className="text-[11px] text-[#444] hover:text-red-400 transition-colors"
                                >
                                  {t("booking.settings.services.delete")}
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                {/* Resources */}
                <section>
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest">
                      {t("booking.settings.resources.section")}
                    </h2>
                    {isAdmin && !creatingResource && (
                      <button
                        onClick={() => setCreatingResource(true)}
                        className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                      >
                        {t("booking.settings.resources.new")}
                      </button>
                    )}
                  </div>

                  {isAdmin && creatingResource && (
                    <div className="mb-4 rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] p-4 space-y-3">
                      <input
                        autoFocus
                        value={newResourceName}
                        onChange={(e) => setNewResourceName(e.target.value)}
                        placeholder={t("booking.settings.resources.name")}
                        className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                      />
                      <input
                        value={newResourceTimezone}
                        onChange={(e) => setNewResourceTimezone(e.target.value)}
                        placeholder="UTC"
                        className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={handleCreateResource}
                          disabled={creatingResourceLoading || !newResourceName.trim()}
                          className="flex-1 text-xs py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {creatingResourceLoading ? t("booking.settings.resources.creating") : t("booking.settings.resources.create")}
                        </button>
                        <button
                          onClick={() => { setCreatingResource(false); setNewResourceName(""); }}
                          className="text-xs px-3 py-2 rounded-lg border border-[#2d2d2d] text-[#555] hover:text-white transition-colors"
                        >
                          {t("booking.settings.resources.cancel")}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] divide-y divide-[#2d2d2d]">
                    {!bookingsLoaded ? (
                      <div className="px-4 py-3 text-xs text-[#444]">{t("common.loading")}</div>
                    ) : resources.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[#555]">
                        {t("booking.settings.resources.empty")}
                      </div>
                    ) : resources.map((rsc) => (
                      <div key={rsc.id} className="flex items-center gap-3 px-4 py-3">
                        {editingResourceId === rsc.id ? (
                          <div className="flex-1 flex items-center gap-2">
                            <input
                              autoFocus
                              value={editResourceName}
                              onChange={(e) => setEditResourceName(e.target.value)}
                              className="flex-1 bg-[#242424] border border-[#3d3d3d] rounded px-2 py-1 text-xs text-white outline-none"
                            />
                            <input
                              value={editResourceTimezone}
                              onChange={(e) => setEditResourceTimezone(e.target.value)}
                              className="w-24 bg-[#242424] border border-[#3d3d3d] rounded px-2 py-1 text-xs text-white outline-none"
                            />
                            <button onClick={() => handleSaveResource(rsc.id)} className="text-[11px] text-blue-400 hover:text-blue-300">{t("booking.settings.resources.save")}</button>
                            <button onClick={() => setEditingResourceId(null)} className="text-[11px] text-[#444] hover:text-[#666]">{t("booking.settings.resources.cancel")}</button>
                          </div>
                        ) : (
                          <>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-[#ccc] truncate">{rsc.name}</p>
                              <p className="text-[10px] text-[#555]">{rsc.timezone}</p>
                            </div>
                            {isAdmin && (
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  onClick={() => { setEditingResourceId(rsc.id); setEditResourceName(rsc.name); setEditResourceTimezone(rsc.timezone); }}
                                  className="text-[11px] text-[#444] hover:text-[#888] transition-colors"
                                >
                                  {t("booking.settings.resources.edit")}
                                </button>
                                <button
                                  onClick={() => handleDeleteResource(rsc.id)}
                                  className="text-[11px] text-[#444] hover:text-red-400 transition-colors"
                                >
                                  {t("booking.settings.resources.delete")}
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* ── TEMPLATES TAB ── */}
            {activeTab === "templates" && (
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest">
                    {t("template.settings.section")}
                  </h2>
                  {!showTemplateForm && (
                    <button
                      onClick={() => setShowTemplateForm(true)}
                      className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                    >
                      + {t("template.settings.new")}
                    </button>
                  )}
                </div>

                {/* Variable hint */}
                <div className="rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2.5 mb-4">
                  <p className="text-[10px] text-[#555] mb-1">{t("template.settings.variablesHint")}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLOWED_VARIABLES.map((v) => (
                      <code key={v} className="text-[10px] bg-[#242424] border border-[#2d2d2d] text-blue-400 px-1.5 py-0.5 rounded">
                        {`{${v}}`}
                      </code>
                    ))}
                  </div>
                </div>

                {/* Create form */}
                {showTemplateForm && (
                  <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] px-4 py-4 mb-4 space-y-3">
                    <p className="text-xs font-medium text-[#888] uppercase tracking-widest">
                      {t("template.settings.new")}
                    </p>
                    <div>
                      <label className="block text-[10px] text-[#555] mb-1">{t("template.settings.name")}</label>
                      <input
                        value={tplName}
                        onChange={(e) => setTplName(e.target.value)}
                        placeholder={t("template.settings.namePlaceholder")}
                        maxLength={100}
                        className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-[#444] transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#555] mb-1">{t("template.settings.category")}</label>
                      <input
                        value={tplCategory}
                        onChange={(e) => setTplCategory(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
                        placeholder="general"
                        className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-[#444] transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#555] mb-1">{t("template.settings.content")}</label>
                      <textarea
                        value={tplContent}
                        onChange={(e) => setTplContent(e.target.value)}
                        placeholder={t("template.settings.contentPlaceholder")}
                        rows={4}
                        maxLength={2000}
                        className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-[#444] transition-colors resize-none"
                      />
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[10px] text-[#444]">{tplContent.length}/2000</span>
                        {getUnknownVariables(tplContent).length > 0 && (
                          <span className="text-[10px] text-yellow-500">
                            {t("template.settings.unknownVars")}: {getUnknownVariables(tplContent).map((v) => `{${v}}`).join(", ")}
                          </span>
                        )}
                      </div>
                    </div>
                    {/* Preview */}
                    {tplContent.trim() && (
                      <div className="rounded-lg bg-[#242424] border border-[#2d2d2d] px-3 py-2">
                        <p className="text-[10px] text-[#444] mb-1">{t("template.settings.preview")}</p>
                        <p className="text-xs text-[#aaa] whitespace-pre-wrap break-words">{tplContent}</p>
                      </div>
                    )}
                    {tplError && <p className="text-[10px] text-red-400">{tplError}</p>}
                    <div className="flex gap-2">
                      <button
                        onClick={handleCreateTemplate}
                        disabled={!tplName.trim() || !tplContent.trim() || tplSaving}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-medium transition-colors"
                      >
                        {tplSaving ? t("template.settings.saving") : t("template.settings.save")}
                      </button>
                      <button
                        onClick={() => { setShowTemplateForm(false); setTplError(null); setTplName(""); setTplContent(""); setTplCategory("general"); }}
                        className="px-4 py-2 rounded-lg border border-[#2d2d2d] text-[#555] hover:text-white text-xs transition-colors"
                      >
                        {t("template.settings.cancel")}
                      </button>
                    </div>
                  </div>
                )}

                {/* Template list */}
                {templates.length === 0 && !showTemplateForm ? (
                  <p className="text-xs text-[#444] italic">{t("template.settings.empty")}</p>
                ) : (
                  <div className="space-y-2">
                    {templates.map((tmpl) =>
                      editingTemplateId === tmpl.id ? (
                        <div key={tmpl.id} className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] px-4 py-4 space-y-3">
                          <div>
                            <label className="block text-[10px] text-[#555] mb-1">{t("template.settings.name")}</label>
                            <input
                              value={editTplName}
                              onChange={(e) => setEditTplName(e.target.value)}
                              maxLength={100}
                              className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-[#444] transition-colors"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[#555] mb-1">{t("template.settings.category")}</label>
                            <input
                              value={editTplCategory}
                              onChange={(e) => setEditTplCategory(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
                              className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-[#444] transition-colors"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[#555] mb-1">{t("template.settings.content")}</label>
                            <textarea
                              value={editTplContent}
                              onChange={(e) => setEditTplContent(e.target.value)}
                              rows={4}
                              maxLength={2000}
                              className="w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-sm text-white placeholder-[#444] outline-none focus:border-[#444] transition-colors resize-none"
                            />
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-[10px] text-[#444]">{editTplContent.length}/2000</span>
                              {getUnknownVariables(editTplContent).length > 0 && (
                                <span className="text-[10px] text-yellow-500">
                                  {t("template.settings.unknownVars")}: {getUnknownVariables(editTplContent).map((v) => `{${v}}`).join(", ")}
                                </span>
                              )}
                            </div>
                          </div>
                          {editTplError && <p className="text-[10px] text-red-400">{editTplError}</p>}
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleSaveTemplate(tmpl.id)}
                              disabled={!editTplName.trim() || !editTplContent.trim() || editTplSaving}
                              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-medium transition-colors"
                            >
                              {editTplSaving ? t("template.settings.saving") : t("template.settings.save")}
                            </button>
                            <button
                              onClick={() => { setEditingTemplateId(null); setEditTplError(null); }}
                              className="px-4 py-2 rounded-lg border border-[#2d2d2d] text-[#555] hover:text-white text-xs transition-colors"
                            >
                              {t("template.settings.cancel")}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div key={tmpl.id} className="group rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] px-4 py-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <p className="text-sm font-medium text-white truncate">{tmpl.name}</p>
                                <span className="text-[10px] text-[#444] bg-[#242424] border border-[#2d2d2d] px-1.5 py-0.5 rounded shrink-0">
                                  {tmpl.category}
                                </span>
                              </div>
                              <p className="text-xs text-[#666] leading-relaxed line-clamp-2">{tmpl.content}</p>
                              {tmpl.variables.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  {tmpl.variables.map((v) => (
                                    <code key={v} className="text-[10px] text-blue-400/60 bg-[#1e1e1e] px-1 py-0.5 rounded">
                                      {`{${v}}`}
                                    </code>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="flex gap-2 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => {
                                  setEditingTemplateId(tmpl.id);
                                  setEditTplName(tmpl.name);
                                  setEditTplContent(tmpl.content);
                                  setEditTplCategory(tmpl.category);
                                  setEditTplError(null);
                                }}
                                className="text-[11px] text-[#555] hover:text-[#aaa] transition-colors"
                              >
                                {t("template.settings.edit")}
                              </button>
                              <button
                                onClick={() => handleDeleteTemplate(tmpl.id, tmpl.name)}
                                className="text-[11px] text-[#555] hover:text-red-400 transition-colors"
                              >
                                {t("template.settings.delete")}
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}
              </section>
            )}

            {/* ── AUTOMATION TAB ── */}
            {activeTab === "automation" && (
              <section>
                <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-4">
                  {t("settings.automation.section")}
                </h2>
                <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] px-4 py-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-white">{t("settings.automation.title")}</p>
                      <p className="text-xs text-[#555] mt-1 leading-relaxed">
                        {t("settings.automation.description")}
                      </p>
                    </div>
                    <button
                      onClick={() => router.push("/automation")}
                      className="px-4 py-2 rounded-lg bg-[#242424] border border-[#2d2d2d] hover:border-[#444] hover:text-white text-[#888] text-sm font-medium transition-colors shrink-0"
                    >
                      {t("settings.automation.open")}
                    </button>
                  </div>
                </div>
                {!isAdmin && (
                  <p className="mt-3 text-xs text-[#444]">
                    {t("settings.automation.agentNote")}
                  </p>
                )}
              </section>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
