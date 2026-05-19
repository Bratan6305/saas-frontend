"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getStoredAuth } from "@/shared/api/authApi";
import { getSocket } from "@/shared/api/socket";
import { LeftNav } from "@/widgets/LeftNav/LeftNav";
import { initials, timeAgo } from "@/entities/chat/ChatItem";
import { ChannelIcon } from "@/shared/ui/ChannelIcon";
import { useTranslation } from "@/i18n";
import {
  fetchPipelines,
  fetchPipelineContacts,
  moveContactToStage,
  type Pipeline,
  type PipelineStage,
  type PipelineContact,
} from "@/shared/api/pipelineApi";

// ── Helpers ────────────────────────────────────────────────────────────────

const STATUS_DOT: Record<string, string> = {
  OPEN: "bg-green-400",
  open: "bg-green-400",
  PENDING: "bg-yellow-400",
  pending: "bg-yellow-400",
  CLOSED: "bg-gray-500",
  closed: "bg-gray-500",
};

// ── KanbanCard ─────────────────────────────────────────────────────────────

function KanbanCard({
  contact,
  isDragging,
  onDragStart,
}: {
  contact: PipelineContact;
  isDragging: boolean;
  onDragStart: (contactId: string, fromStageId: string | null) => void;
}) {
  const { t } = useTranslation();
  const conv = contact.conversation;

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onDragStart(contact.id, contact.stageId);
      }}
      className={`bg-[#1e1e1e] border rounded-xl p-3 cursor-grab active:cursor-grabbing select-none transition-all ${
        isDragging
          ? "border-blue-500/60 opacity-50 shadow-lg"
          : "border-[#2d2d2d] hover:border-[#3d3d3d] hover:bg-[#222]"
      }`}
    >
      {/* Contact row */}
      <div className="flex items-start gap-2.5">
        <div className="w-7 h-7 rounded-full bg-[#2d2d2d] flex items-center justify-center text-[10px] font-semibold text-[#888] shrink-0 select-none">
          {initials(contact.name ?? contact.email ?? "?")}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-white truncate">
            {contact.name ?? contact.email ?? contact.phone ?? "—"}
          </p>
          {contact.email && contact.name && (
            <p className="text-[10px] text-[#555] truncate">{contact.email}</p>
          )}
        </div>
        {conv && (
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1 ${STATUS_DOT[conv.status] ?? "bg-gray-600"}`}
          />
        )}
      </div>

      {/* Tags */}
      {contact.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2">
          {contact.tags.map((tag) => (
            <span
              key={tag.id}
              className="text-[10px] px-1.5 py-0.5 rounded-full"
              style={{
                backgroundColor: tag.color ? `${tag.color}22` : "#2d2d2d",
                color: tag.color ?? "#666",
                border: `1px solid ${tag.color ? `${tag.color}44` : "#3d3d3d"}`,
              }}
            >
              {tag.name}
            </span>
          ))}
        </div>
      )}

      {/* Last conversation info */}
      {conv ? (
        <div className="mt-2 flex items-center gap-1.5">
          <ChannelIcon channel={conv.channel} size="xs" />
          <span className="text-[10px] text-[#555] truncate flex-1">
            {conv.lastMessageAt ? timeAgo(conv.lastMessageAt) : ""}
          </span>
          <Link
            href={`/inbox?conv=${conv.id}`}
            onClick={(e) => e.stopPropagation()}
            className="text-[10px] text-[#444] hover:text-blue-400 transition-colors shrink-0"
            title={t("pipeline.contact.viewInbox")}
          >
            ↗
          </Link>
        </div>
      ) : (
        <p className="mt-2 text-[10px] text-[#3a3a3a] italic">
          {t("pipeline.contact.noMessage")}
        </p>
      )}
    </div>
  );
}

// ── KanbanColumn ───────────────────────────────────────────────────────────

function KanbanColumn({
  stage,
  contacts,
  draggingContactId,
  dragOverStageId,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  stage: PipelineStage;
  contacts: PipelineContact[];
  draggingContactId: string | null;
  dragOverStageId: string | null;
  onDragStart: (contactId: string, fromStageId: string | null) => void;
  onDragOver: (stageId: string) => void;
  onDragLeave: () => void;
  onDrop: (stageId: string) => void;
}) {
  const { t } = useTranslation();
  const isOver = dragOverStageId === stage.id;

  return (
    <div
      className="flex flex-col w-64 shrink-0"
      onDragOver={(e) => { e.preventDefault(); onDragOver(stage.id); }}
      onDragLeave={onDragLeave}
      onDrop={(e) => { e.preventDefault(); onDrop(stage.id); }}
    >
      {/* Column header */}
      <div className="flex items-center gap-2 mb-2 px-1">
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: stage.color ?? "#555" }}
        />
        <p className="text-xs font-semibold text-[#ccc] truncate flex-1">{stage.name}</p>
        <span className="text-[10px] text-[#444] shrink-0">{contacts.length}</span>
        {stage.isFinal && (
          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-green-500/15 text-green-500 shrink-0">
            ✓
          </span>
        )}
      </div>

      {/* Drop zone */}
      <div
        className={`flex-1 rounded-xl p-1.5 space-y-2 min-h-[120px] transition-colors ${
          isOver
            ? "bg-blue-500/10 border border-blue-500/30"
            : "bg-[#181818] border border-[#222]"
        }`}
      >
        {contacts.length === 0 && !isOver && (
          <div className="flex items-center justify-center h-20">
            <p className="text-[11px] text-[#333] italic">{t("pipeline.board.empty")}</p>
          </div>
        )}
        {contacts.map((c) => (
          <KanbanCard
            key={c.id}
            contact={c}
            isDragging={draggingContactId === c.id}
            onDragStart={onDragStart}
          />
        ))}
        {isOver && (
          <div className="h-10 rounded-lg border-2 border-dashed border-blue-500/40 flex items-center justify-center">
            <span className="text-[10px] text-blue-400">Drop here</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ── PipelinesPage ──────────────────────────────────────────────────────────

export default function PipelinesPage() {
  const router = useRouter();
  const { t } = useTranslation();

  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [selectedPipelineId, setSelectedPipelineId] = useState<string | null>(null);
  const [contacts, setContacts] = useState<PipelineContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Drag state
  const [draggingContactId, setDraggingContactId] = useState<string | null>(null);
  const [dragFromStageId, setDragFromStageId] = useState<string | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<string | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedPipeline = pipelines.find((p) => p.id === selectedPipelineId) ?? null;

  // ── Auth guard ───────────────────────────────────────────────────────────

  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth) { router.replace("/login"); return; }
  }, [router]);

  // ── Load pipelines ───────────────────────────────────────────────────────

  useEffect(() => {
    let alive = true;
    fetchPipelines()
      .then((list) => {
        if (!alive) return;
        setPipelines(list);
        const defaultOrFirst = list.find((p) => p.isDefault) ?? list[0] ?? null;
        setSelectedPipelineId(defaultOrFirst?.id ?? null);
        setLoading(false);
      })
      .catch((e) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : t("pipeline.error.default"));
        setLoading(false);
      });
    return () => { alive = false; };
  }, [t]);

  // ── Load contacts for selected pipeline ──────────────────────────────────

  useEffect(() => {
    if (!selectedPipelineId) { setContacts([]); return; }
    let alive = true;
    setContactsLoading(true);
    fetchPipelineContacts(selectedPipelineId)
      .then((list) => { if (alive) { setContacts(list); setContactsLoading(false); } })
      .catch(() => { if (alive) setContactsLoading(false); });
    return () => { alive = false; };
  }, [selectedPipelineId]);

  // ── Realtime socket ──────────────────────────────────────────────────────

  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth) return;
    const socket = getSocket();

    const handleContactMoved = (data: {
      contactId: string;
      fromStageId: string | null;
      fromPipelineId: string | null;
      toStageId: string | null;
      toPipelineId: string | null;
    }) => {
      setContacts((prev) => {
        // Remove from board if moved to different pipeline
        if (data.toPipelineId !== selectedPipelineId) {
          return prev.filter((c) => c.id !== data.contactId);
        }
        // Update stageId in place
        return prev.map((c) =>
          c.id === data.contactId
            ? { ...c, stageId: data.toStageId, pipelineId: data.toPipelineId }
            : c,
        );
      });
    };

    const handlePipelineUpdated = (data: {
      action: string;
      pipeline?: Pipeline;
      pipelineId?: string;
      stage?: { id: string; pipelineId: string; name: string; color: string | null; order: number; isFinal: boolean };
      stageId?: string;
      stages?: { id: string; pipelineId: string; name: string; color: string | null; order: number; isFinal: boolean }[];
    }) => {
      setPipelines((prev) => {
        switch (data.action) {
          case "created":
            if (data.pipeline) return [...prev, data.pipeline];
            return prev;
          case "updated":
            if (data.pipeline) return prev.map((p) => p.id === data.pipeline!.id ? data.pipeline! : p);
            return prev;
          case "archived":
            return prev.filter((p) => p.id !== data.pipelineId);
          case "stage_created":
          case "stage_updated":
            if (data.stage) {
              return prev.map((p) => {
                if (p.id !== data.stage!.pipelineId) return p;
                const exists = p.stages.some((s) => s.id === data.stage!.id);
                const stages = exists
                  ? p.stages.map((s) => s.id === data.stage!.id ? data.stage! : s)
                  : [...p.stages, data.stage!].sort((a, b) => a.order - b.order);
                return { ...p, stages };
              });
            }
            return prev;
          case "stage_deleted":
            return prev.map((p) =>
              p.id === data.pipelineId
                ? { ...p, stages: p.stages.filter((s) => s.id !== data.stageId) }
                : p,
            );
          case "stages_reordered":
            if (data.stages) {
              return prev.map((p) =>
                p.id === data.stages![0]?.pipelineId ? { ...p, stages: data.stages! } : p,
              );
            }
            return prev;
          default:
            return prev;
        }
      });
    };

    socket.on("pipeline.contact_moved", handleContactMoved);
    socket.on("pipeline.updated", handlePipelineUpdated);

    return () => {
      socket.off("pipeline.contact_moved", handleContactMoved);
      socket.off("pipeline.updated", handlePipelineUpdated);
    };
  }, [selectedPipelineId]);

  // ── Drag handlers ─────────────────────────────────────────────────────────

  const handleDragStart = useCallback((contactId: string, fromStageId: string | null) => {
    setDraggingContactId(contactId);
    setDragFromStageId(fromStageId);
  }, []);

  const handleDragOver = useCallback((stageId: string) => {
    if (leaveTimerRef.current) { clearTimeout(leaveTimerRef.current); leaveTimerRef.current = null; }
    setDragOverStageId(stageId);
  }, []);

  const handleDragLeave = useCallback(() => {
    leaveTimerRef.current = setTimeout(() => setDragOverStageId(null), 80);
  }, []);

  const handleDrop = useCallback(
    async (toStageId: string) => {
      setDragOverStageId(null);
      const contactId = draggingContactId;
      const fromStageId = dragFromStageId;
      setDraggingContactId(null);
      setDragFromStageId(null);

      if (!contactId || !selectedPipelineId || toStageId === fromStageId) return;

      // Optimistic update
      setContacts((prev) =>
        prev.map((c) =>
          c.id === contactId ? { ...c, stageId: toStageId, pipelineId: selectedPipelineId } : c,
        ),
      );

      try {
        await moveContactToStage(contactId, { pipelineId: selectedPipelineId, stageId: toStageId });
      } catch {
        // Rollback
        setContacts((prev) =>
          prev.map((c) =>
            c.id === contactId ? { ...c, stageId: fromStageId, pipelineId: selectedPipelineId } : c,
          ),
        );
      }
    },
    [draggingContactId, dragFromStageId, selectedPipelineId],
  );

  const handleDragEnd = useCallback(() => {
    setDraggingContactId(null);
    setDragFromStageId(null);
    setDragOverStageId(null);
  }, []);

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex h-screen bg-[#141414] text-white">
        <LeftNav />
        <div className="flex-1 flex items-center justify-center">
          <span className="text-xs text-[#444]">{t("common.loading")}</span>
        </div>
      </div>
    );
  }

  const stages = selectedPipeline?.stages ?? [];
  const contactsByStage = new Map<string, PipelineContact[]>();
  for (const stage of stages) contactsByStage.set(stage.id, []);
  for (const c of contacts) {
    if (c.stageId && contactsByStage.has(c.stageId)) {
      contactsByStage.get(c.stageId)!.push(c);
    }
  }

  return (
    <div className="flex h-screen bg-[#141414] text-white" onDragEnd={handleDragEnd}>
      <LeftNav />

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-14 border-b border-[#2d2d2d] flex items-center gap-3 px-4 shrink-0">
          {/* Pipeline selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
            {pipelines.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedPipelineId(p.id)}
                className={`text-xs px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors shrink-0 ${
                  selectedPipelineId === p.id
                    ? "bg-[#222] text-white border border-[#3d3d3d]"
                    : "text-[#555] hover:text-[#888] hover:bg-[#1a1a1a]"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {p.color && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                  )}
                  {p.name}
                  {p.isDefault && (
                    <span className="text-[9px] text-[#444]">★</span>
                  )}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            <Link
              href="/settings?tab=pipelines"
              className="text-xs text-[#444] hover:text-[#777] transition-colors"
            >
              {t("pipeline.settings.section")} →
            </Link>
          </div>
        </div>

        {/* Error state */}
        {error && (
          <div className="mx-4 mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400">
            {error}
          </div>
        )}

        {/* Empty state */}
        {pipelines.length === 0 && !error && (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <p className="text-sm font-medium text-white">{t("pipeline.empty.title")}</p>
            <p className="text-xs text-[#555]">{t("pipeline.empty.description")}</p>
            <Link
              href="/settings?tab=pipelines"
              className="mt-2 text-xs px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors"
            >
              {t("pipeline.create")}
            </Link>
          </div>
        )}

        {/* Kanban board */}
        {selectedPipeline && (
          <div className="flex-1 overflow-x-auto overflow-y-hidden min-h-0">
            {contactsLoading ? (
              <div className="h-full flex items-center justify-center">
                <span className="text-xs text-[#444]">{t("common.loading")}</span>
              </div>
            ) : stages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center gap-3">
                <p className="text-xs text-[#555]">{t("pipeline.stages.empty")}</p>
                <Link
                  href="/settings?tab=pipelines"
                  className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                >
                  {t("pipeline.stage.add")}
                </Link>
              </div>
            ) : (
              <div className="flex gap-3 p-4 h-full items-start">
                {stages.map((stage) => (
                  <KanbanColumn
                    key={stage.id}
                    stage={stage}
                    contacts={contactsByStage.get(stage.id) ?? []}
                    draggingContactId={draggingContactId}
                    dragOverStageId={dragOverStageId}
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
