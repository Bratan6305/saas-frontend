"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { Chat } from "@/shared/api/chatApi";
import { initials, timeAgo } from "@/entities/chat/ChatItem";
import {
  type AuthUser,
  type TeamMember,
  getStoredAuth,
  clearAuth,
  authHeaders,
  getTeamMembersApi,
  getStoredImpersonation,
  clearImpersonation,
  endImpersonationApi,
} from "@/shared/api/authApi";
import { resetSocket } from "@/shared/api/socket";
import { useTranslation } from "@/i18n";
import { getNoteApi, saveNoteApi } from "@/shared/api/chatApiDomain";
import { ChannelIcon } from "@/shared/ui/ChannelIcon";
import { useContact, type ContactTag } from "@/shared/hooks/useContact";
import { useBookings } from "@/shared/hooks/useBookings";
import {
  fetchServices,
  fetchResources,
  type BookingService,
  type BookingResource,
} from "@/shared/api/bookingApi";
import { useReminders } from "@/shared/hooks/useReminders";

const STATUS_COLOR: Record<string, string> = {
  OPEN: "text-green-400",
  PENDING: "text-yellow-400",
  CLOSED: "text-gray-500",
  NEW: "text-blue-400",
};

const TAG_COLORS = [
  "#3b82f6", "#8b5cf6", "#ec4899", "#f97316",
  "#eab308", "#22c55e", "#06b6d4", "#ef4444",
];

type RightPanelProps = {
  chat: Chat | null;
  onStatusChange: (chatId: string, status: string) => void;
  onAssign: (chatId: string, assignedToId: string | null) => void;
  isReadOnly?: boolean;
};

// ── Contact Details ────────────────────────────────────────────────────────

function ContactDetails({
  contactId,
  isReadOnly,
}: {
  contactId: string;
  isReadOnly: boolean;
}) {
  const { t } = useTranslation();
  const {
    contact,
    notes,
    allTags,
    loading,
    update,
    addTag,
    removeTag,
    addNote,
    editNote,
    removeNote,
    createNewTag,
  } = useContact(contactId);

  // ── Field editing state ──────────────────────────────────────────────────
  const [fields, setFields] = useState({ name: "", phone: "", email: "", source: "" });
  const [savingFields, setSavingFields] = useState(false);
  const [savedFields, setSavedFields] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  useEffect(() => {
    if (contact) {
      setFields({
        name: contact.name ?? "",
        phone: contact.phone ?? "",
        email: contact.email ?? "",
        source: contact.source ?? "",
      });
    }
  }, [contact]);

  const scheduleFieldSave = useCallback(
    (next: typeof fields) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        if (!isMountedRef.current) return;
        setSavingFields(true);
        try {
          await update({
            name: next.name || undefined,
            phone: next.phone || undefined,
            email: next.email || undefined,
            source: next.source || undefined,
          });
          if (!isMountedRef.current) return;
          setSavedFields(true);
          setTimeout(() => { if (isMountedRef.current) setSavedFields(false); }, 2000);
        } catch { /* ignore */ } finally {
          if (isMountedRef.current) setSavingFields(false);
        }
      }, 1000);
    },
    [update],
  );

  const handleField = (key: keyof typeof fields, value: string) => {
    const next = { ...fields, [key]: value };
    setFields(next);
    scheduleFieldSave(next);
  };

  // ── Tag picker state ──────────────────────────────────────────────────────
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [tagSearch, setTagSearch] = useState("");
  const [creatingTag, setCreatingTag] = useState(false);
  const [newTagColor, setNewTagColor] = useState(TAG_COLORS[0]);
  const tagPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!tagPickerOpen) return;
    const handler = (e: MouseEvent) => {
      if (tagPickerRef.current && !tagPickerRef.current.contains(e.target as Node)) {
        setTagPickerOpen(false);
        setTagSearch("");
        setCreatingTag(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [tagPickerOpen]);

  const currentTagIds = new Set((contact?.tags ?? []).map((t) => t.id));
  const filteredTags = allTags.filter(
    (t) =>
      !currentTagIds.has(t.id) &&
      t.name.toLowerCase().includes(tagSearch.toLowerCase()),
  );
  const canCreate = tagSearch.trim() && !allTags.some((t) => t.name.toLowerCase() === tagSearch.toLowerCase());

  const handleAddTag = async (tag: ContactTag) => {
    setTagPickerOpen(false);
    setTagSearch("");
    await addTag(tag.id);
  };

  const handleCreateTag = async () => {
    const name = tagSearch.trim();
    if (!name) return;
    const tag = await createNewTag(name, newTagColor);
    setTagSearch("");
    setCreatingTag(false);
    setTagPickerOpen(false);
    await addTag(tag.id);
  };

  // ── Note editing state ────────────────────────────────────────────────────
  const [noteInput, setNoteInput] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  const handleAddNote = async () => {
    const text = noteInput.trim();
    if (!text) return;
    setAddingNote(true);
    try {
      await addNote(text);
      setNoteInput("");
    } catch { /* ignore */ } finally {
      setAddingNote(false);
    }
  };

  const handleSaveEditNote = async (noteId: string) => {
    const text = editingNoteText.trim();
    if (!text) return;
    await editNote(noteId, text);
    setEditingNoteId(null);
  };

  if (loading) {
    return (
      <div className="px-4 py-3 text-[11px] text-[#444]">{t("common.loading")}</div>
    );
  }

  if (!contact) return null;

  return (
    <>
      {/* ── Contact details ───────────────────────────────────────────────── */}
      <div className="px-4 py-3 border-b border-[#2d2d2d]">
        <div className="flex items-center justify-between mb-2">
          <p className="text-[11px] font-semibold text-[#555] uppercase tracking-widest">
            {t("contact.section")}
          </p>
          {savingFields && (
            <span className="text-[10px] text-[#444]">{t("contact.saving")}</span>
          )}
          {savedFields && !savingFields && (
            <span className="text-[10px] text-green-500">{t("contact.saved")}</span>
          )}
        </div>
        <div className="space-y-2">
          {(
            [
              { key: "name", label: t("contact.name"), placeholder: t("contact.placeholder.name") },
              { key: "phone", label: t("contact.phone"), placeholder: t("contact.placeholder.phone") },
              { key: "email", label: t("contact.email"), placeholder: t("contact.placeholder.email") },
              { key: "source", label: t("contact.source"), placeholder: t("contact.placeholder.source") },
            ] as const
          ).map(({ key, label, placeholder }) => (
            <div key={key}>
              <label className="block text-[10px] text-[#444] mb-0.5">{label}</label>
              <input
                value={fields[key]}
                onChange={(e) => !isReadOnly && handleField(key, e.target.value)}
                readOnly={isReadOnly}
                placeholder={placeholder}
                className={`w-full bg-[#242424] border border-[#2d2d2d] rounded px-2 py-1.5 text-xs text-[#ccc] placeholder-[#3a3a3a] outline-none focus:border-[#444] transition-colors ${isReadOnly ? "opacity-40 cursor-not-allowed" : ""}`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* ── Tags ─────────────────────────────────────────────────────────── */}
      <div className="px-4 py-3 border-b border-[#2d2d2d]">
        <p className="text-[11px] font-semibold text-[#555] uppercase tracking-widest mb-2">
          {t("contact.tags.section")}
        </p>

        <div className="flex flex-wrap gap-1.5 mb-2">
          {contact.tags.length === 0 && (
            <span className="text-[11px] text-[#3a3a3a] italic">{t("contact.tags.empty")}</span>
          )}
          {contact.tags.map((tag) => (
            <span
              key={tag.id}
              className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: tag.color ? `${tag.color}22` : "#2d2d2d",
                color: tag.color ?? "#888",
                border: `1px solid ${tag.color ? `${tag.color}44` : "#3d3d3d"}`,
              }}
            >
              {tag.name}
              {!isReadOnly && (
                <button
                  onClick={() => removeTag(tag.id)}
                  className="opacity-60 hover:opacity-100 leading-none transition-opacity"
                  aria-label="Remove tag"
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>

        {!isReadOnly && (
          <div ref={tagPickerRef} className="relative">
            <button
              onClick={() => setTagPickerOpen((v) => !v)}
              className="text-[11px] text-[#444] hover:text-[#777] transition-colors flex items-center gap-1"
            >
              <span className="text-base leading-none">+</span>
              {t("contact.tags.add")}
            </button>

            {tagPickerOpen && (
              <div className="absolute top-full left-0 mt-1 z-20 bg-[#1e1e1e] border border-[#2d2d2d] rounded-lg shadow-xl w-48 py-1">
                <div className="px-2 py-1.5 border-b border-[#2a2a2a]">
                  <input
                    autoFocus
                    value={tagSearch}
                    onChange={(e) => { setTagSearch(e.target.value); setCreatingTag(false); }}
                    placeholder={t("contact.tags.addPlaceholder")}
                    className="w-full bg-transparent text-xs text-white placeholder-[#444] outline-none"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto">
                  {filteredTags.map((tag) => (
                    <button
                      key={tag.id}
                      onClick={() => handleAddTag(tag)}
                      className="w-full text-left px-3 py-1.5 text-xs text-[#aaa] hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: tag.color ?? "#555" }}
                      />
                      {tag.name}
                    </button>
                  ))}
                  {filteredTags.length === 0 && !canCreate && (
                    <p className="px-3 py-2 text-[11px] text-[#444]">No tags found</p>
                  )}
                </div>

                {canCreate && !creatingTag && (
                  <button
                    onClick={() => setCreatingTag(true)}
                    className="w-full text-left px-3 py-1.5 text-xs text-blue-400 hover:bg-[#2a2a2a] transition-colors border-t border-[#2a2a2a]"
                  >
                    {t("contact.tags.create")} &quot;{tagSearch}&quot;
                  </button>
                )}

                {creatingTag && (
                  <div className="px-3 py-2 border-t border-[#2a2a2a] space-y-2">
                    <div className="flex gap-1 flex-wrap">
                      {TAG_COLORS.map((c) => (
                        <button
                          key={c}
                          onClick={() => setNewTagColor(c)}
                          className={`w-4 h-4 rounded-full transition-all ${newTagColor === c ? "ring-2 ring-white ring-offset-1 ring-offset-[#1e1e1e]" : ""}`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <button
                      onClick={handleCreateTag}
                      className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs rounded py-1 transition-colors"
                    >
                      {t("contact.tags.create")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Contact Notes ─────────────────────────────────────────────────── */}
      <div className="px-4 py-3 border-b border-[#2d2d2d]">
        <p className="text-[11px] font-semibold text-[#555] uppercase tracking-widest mb-2">
          {t("contact.notes.section")}
        </p>

        {notes.length === 0 && (
          <p className="text-[11px] text-[#3a3a3a] italic mb-2">{t("contact.notes.empty")}</p>
        )}

        <div className="space-y-2 mb-2">
          {notes.map((note) =>
            editingNoteId === note.id ? (
              <div key={note.id} className="space-y-1">
                <textarea
                  autoFocus
                  value={editingNoteText}
                  onChange={(e) => setEditingNoteText(e.target.value)}
                  rows={2}
                  className="w-full bg-[#242424] border border-[#444] rounded px-2 py-1.5 text-xs text-[#ccc] outline-none resize-none"
                />
                <div className="flex gap-1.5">
                  <button
                    onClick={() => handleSaveEditNote(note.id)}
                    className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors"
                  >
                    {t("contact.notes.save")}
                  </button>
                  <button
                    onClick={() => setEditingNoteId(null)}
                    className="text-[11px] text-[#444] hover:text-[#666] transition-colors"
                  >
                    {t("contact.notes.cancel")}
                  </button>
                </div>
              </div>
            ) : (
              <div
                key={note.id}
                className="group bg-[#242424] border border-[#2d2d2d] rounded px-2.5 py-2"
              >
                <p className="text-xs text-[#aaa] leading-relaxed whitespace-pre-wrap break-words">
                  {note.content}
                </p>
                <div className="flex items-center justify-between mt-1.5">
                  <span className="text-[10px] text-[#3a3a3a]">
                    {note.authorName ?? ""}
                    {note.authorName && " · "}
                    {new Date(note.createdAt).toLocaleDateString("en", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                  {!isReadOnly && (
                    <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => { setEditingNoteId(note.id); setEditingNoteText(note.content); }}
                        className="text-[10px] text-[#555] hover:text-[#888] transition-colors"
                      >
                        {t("contact.notes.edit")}
                      </button>
                      <button
                        onClick={() => removeNote(note.id)}
                        className="text-[10px] text-[#555] hover:text-red-400 transition-colors"
                      >
                        {t("contact.notes.delete")}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ),
          )}
        </div>

        {!isReadOnly && (
          <div className="space-y-1">
            <textarea
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={t("contact.notes.placeholder")}
              rows={2}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) handleAddNote();
              }}
              className="w-full bg-[#242424] border border-[#2d2d2d] rounded px-2 py-1.5 text-xs text-[#ccc] placeholder-[#3a3a3a] outline-none focus:border-[#444] transition-colors resize-none"
            />
            {noteInput.trim() && (
              <button
                onClick={handleAddNote}
                disabled={addingNote}
                className="text-[11px] text-blue-400 hover:text-blue-300 disabled:opacity-50 transition-colors"
              >
                {t("contact.notes.add")}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

// ── Bookings Section ───────────────────────────────────────────────────────

const STATUS_BOOKING_COLOR: Record<string, string> = {
  pending: "text-yellow-400 bg-yellow-900/20 border-yellow-700/30",
  confirmed: "text-green-400 bg-green-900/20 border-green-700/30",
  completed: "text-[#888] bg-[#2a2a2a] border-[#333]",
  cancelled: "text-red-400 bg-red-900/20 border-red-700/30",
};

function BookingsSection({
  contactId,
  conversationId,
  isReadOnly,
}: {
  contactId: string;
  conversationId?: string;
  isReadOnly: boolean;
}) {
  const { t } = useTranslation();
  const { bookings: rawBookings, loading, create, cancel } = useBookings(contactId);
  // Defensive guard: ensure bookings is always an array regardless of async state or API shape
  const bookings = Array.isArray(rawBookings) ? rawBookings : [];

  const [services, setServices] = useState<BookingService[]>([]);
  const [resources, setResources] = useState<BookingResource[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    serviceId: "",
    resourceId: "",
    startAt: "",
    notes: "",
  });
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchServices().then((s) => { if (alive) setServices(s); }).catch(() => {});
    fetchResources().then((r) => { if (alive) setResources(r); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const handleCreate = async () => {
    if (!form.startAt) return;
    setCreating(true);
    setCreateError(null);
    try {
      await create({
        contactId,
        conversationId,
        serviceId: form.serviceId || undefined,
        resourceId: form.resourceId || undefined,
        startAt: new Date(form.startAt).toISOString(),
        notes: form.notes || undefined,
        source: "manual",
      });
      setShowForm(false);
      setForm({ serviceId: "", resourceId: "", startAt: "", notes: "" });
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : t("booking.error.default"));
    } finally {
      setCreating(false);
    }
  };

  const handleCancel = async (bookingId: string) => {
    try {
      await cancel(bookingId);
    } catch { /* best-effort */ } finally {
      setConfirmCancelId(null);
    }
  };

  const statusLabel = (s: string) => {
    const map: Record<string, string> = {
      pending: t("booking.status.pending"),
      confirmed: t("booking.status.confirmed"),
      completed: t("booking.status.completed"),
      cancelled: t("booking.status.cancelled"),
    };
    return map[s] ?? s;
  };

  // Show skeleton during first load — never return null to avoid layout shift
  if (loading) {
    return (
      <div className="px-4 py-3 border-b border-[#2d2d2d]">
        <div className="h-3 bg-[#242424] rounded animate-pulse w-20 mb-3" />
        <div className="space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-14 bg-[#1e1e1e] border border-[#2d2d2d] rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-3 border-b border-[#2d2d2d]">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[11px] font-semibold text-[#555] uppercase tracking-widest">
          {t("booking.section")}
        </p>
        {!isReadOnly && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors"
          >
            {showForm ? t("booking.form.cancel") : "+ " + t("booking.create")}
          </button>
        )}
      </div>

      {/* Create form */}
      {showForm && !isReadOnly && (
        <div className="mb-3 space-y-2 bg-[#1e1e1e] border border-[#2d2d2d] rounded-lg p-3">
          <div>
            <label className="block text-[10px] text-[#444] mb-0.5">{t("booking.service")}</label>
            <select
              value={form.serviceId}
              onChange={(e) => setForm((f) => ({ ...f, serviceId: e.target.value }))}
              className="w-full bg-[#242424] border border-[#2d2d2d] rounded px-2 py-1.5 text-xs text-[#ccc] outline-none"
            >
              <option value="">{t("booking.noService")}</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.durationMinutes} {t("booking.minutes")})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#444] mb-0.5">{t("booking.resource")}</label>
            <select
              value={form.resourceId}
              onChange={(e) => setForm((f) => ({ ...f, resourceId: e.target.value }))}
              className="w-full bg-[#242424] border border-[#2d2d2d] rounded px-2 py-1.5 text-xs text-[#ccc] outline-none"
            >
              <option value="">{t("booking.noResource")}</option>
              {resources.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#444] mb-0.5">{t("booking.startAt")}</label>
            <input
              type="datetime-local"
              value={form.startAt}
              onChange={(e) => setForm((f) => ({ ...f, startAt: e.target.value }))}
              className="w-full bg-[#242424] border border-[#2d2d2d] rounded px-2 py-1.5 text-xs text-[#ccc] outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#444] mb-0.5">{t("booking.notes")}</label>
            <textarea
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder={t("booking.notes.placeholder")}
              rows={2}
              className="w-full bg-[#242424] border border-[#2d2d2d] rounded px-2 py-1.5 text-xs text-[#ccc] placeholder-[#3a3a3a] outline-none resize-none"
            />
          </div>
          {createError && (
            <p className="text-[10px] text-red-400">{createError}</p>
          )}
          <button
            onClick={handleCreate}
            disabled={!form.startAt || creating}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs rounded py-1.5 transition-colors"
          >
            {creating ? t("booking.creating") : t("booking.form.create")}
          </button>
        </div>
      )}

      {/* Bookings list */}
      {bookings.length === 0 && !showForm && (
        <p className="text-[11px] text-[#3a3a3a] italic">{t("booking.empty")}</p>
      )}

      <div className="space-y-2">
        {bookings.map((b) => (
          <div
            key={b.id}
            className="group bg-[#1e1e1e] border border-[#2d2d2d] rounded-lg px-3 py-2 space-y-1"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-[#ccc] truncate">
                  {b.serviceName ?? t("booking.noService")}
                </p>
                {b.resourceName && (
                  <p className="text-[10px] text-[#555] truncate">{b.resourceName}</p>
                )}
              </div>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full border shrink-0 ${STATUS_BOOKING_COLOR[b.status] ?? ""}`}
              >
                {statusLabel(b.status)}
              </span>
            </div>
            <p className="text-[10px] text-[#555]">
              {new Date(b.startAt).toLocaleString("en", {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
            {b.notes && (
              <p className="text-[10px] text-[#444] italic truncate">{b.notes}</p>
            )}
            {!isReadOnly && b.status !== "cancelled" && b.status !== "completed" && (
              <>
                {confirmCancelId === b.id ? (
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => handleCancel(b.id)}
                      className="text-[10px] text-red-400 hover:text-red-300 transition-colors"
                    >
                      {t("booking.confirm.cancel")}
                    </button>
                    <button
                      onClick={() => setConfirmCancelId(null)}
                      className="text-[10px] text-[#444] hover:text-[#666] transition-colors"
                    >
                      {t("booking.form.cancel")}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmCancelId(b.id)}
                    className="opacity-0 group-hover:opacity-100 text-[10px] text-[#444] hover:text-red-400 transition-all"
                  >
                    {t("booking.cancel")}
                  </button>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Reminders Section ─────────────────────────────────────────────────────

const REMINDER_TYPE_KEY: Record<string, string> = {
  booking_reminder: "reminder.type.booking",
  follow_up: "reminder.type.followUp",
  manual: "reminder.type.manual",
};

function RemindersSection({
  contactId,
  isReadOnly,
}: {
  contactId: string;
  isReadOnly: boolean;
}) {
  const { t } = useTranslation();
  const { active, past, loading, create, dismiss, remove } = useReminders({
    targetType: "contact",
    targetId: contactId,
  });

  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ type: "follow_up" as const, scheduledAt: "", note: "" });
  const [createError, setCreateError] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);

  const handleCreate = async () => {
    if (!form.scheduledAt) return;
    setCreating(true);
    setCreateError(null);
    try {
      await create({
        type: form.type,
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        note: form.note || undefined,
      });
      setShowForm(false);
      setForm({ type: "follow_up", scheduledAt: "", note: "" });
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : t("reminder.error.default"));
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="px-4 py-3 border-b border-[#2d2d2d]">
        <div className="h-3 bg-[#242424] rounded animate-pulse w-24 mb-3" />
        <div className="space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-10 bg-[#1e1e1e] border border-[#2d2d2d] rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-3 border-b border-[#2d2d2d]">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[11px] font-semibold text-[#555] uppercase tracking-widest">
          {t("reminder.section")}
        </p>
        {!isReadOnly && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors"
          >
            {showForm ? t("reminder.form.cancel") : "+ " + t("reminder.create")}
          </button>
        )}
      </div>

      {/* Create form */}
      {showForm && !isReadOnly && (
        <div className="mb-3 space-y-2 bg-[#1e1e1e] border border-[#2d2d2d] rounded-lg p-3">
          <div>
            <label className="block text-[10px] text-[#444] mb-0.5">{t("reminder.type")}</label>
            <select
              value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as typeof form.type }))}
              className="w-full bg-[#242424] border border-[#2d2d2d] rounded px-2 py-1.5 text-xs text-[#ccc] outline-none"
            >
              <option value="follow_up">{t("reminder.type.followUp")}</option>
              <option value="manual">{t("reminder.type.manual")}</option>
              <option value="booking_reminder">{t("reminder.type.booking")}</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#444] mb-0.5">{t("reminder.scheduledAt")}</label>
            <input
              type="datetime-local"
              value={form.scheduledAt}
              onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))}
              className="w-full bg-[#242424] border border-[#2d2d2d] rounded px-2 py-1.5 text-xs text-[#ccc] outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#444] mb-0.5">{t("reminder.note")}</label>
            <textarea
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              placeholder={t("reminder.note.placeholder")}
              rows={2}
              className="w-full bg-[#242424] border border-[#2d2d2d] rounded px-2 py-1.5 text-xs text-[#ccc] placeholder-[#3a3a3a] outline-none resize-none"
            />
          </div>
          {createError && <p className="text-[10px] text-red-400">{createError}</p>}
          <button
            onClick={handleCreate}
            disabled={!form.scheduledAt || creating}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs rounded py-1.5 transition-colors"
          >
            {creating ? t("reminder.creating") : t("reminder.form.create")}
          </button>
        </div>
      )}

      {/* Active reminders */}
      {active.length === 0 && !showForm && (
        <p className="text-[11px] text-[#3a3a3a] italic">{t("reminder.empty")}</p>
      )}
      <div className="space-y-1.5">
        {active.map((r) => (
          <div
            key={r.id}
            className="group bg-[#1e1e1e] border border-[#2d2d2d] rounded-lg px-3 py-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-[#888]">
                  {t(REMINDER_TYPE_KEY[r.type] ?? "") || r.type}
                </p>
                {r.note && (
                  <p className="text-[11px] text-[#ccc] mt-0.5 truncate">{r.note}</p>
                )}
                <p className="text-[10px] text-[#555] mt-0.5">
                  {new Date(r.scheduledAt).toLocaleString("en", {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
              {r.status === "failed" && (
                <span className="text-[10px] text-red-400 shrink-0">{t("reminder.status.failed")}</span>
              )}
            </div>
            {!isReadOnly && (
              <div className="flex gap-2 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => dismiss(r.id)}
                  className="text-[10px] text-[#444] hover:text-[#888] transition-colors"
                >
                  {t("reminder.dismiss")}
                </button>
                <button
                  onClick={() => remove(r.id)}
                  className="text-[10px] text-[#444] hover:text-red-400 transition-colors"
                >
                  {t("reminder.delete")}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Past reminders toggle */}
      {past.length > 0 && (
        <div className="mt-2">
          <button
            onClick={() => setShowPast((v) => !v)}
            className="text-[10px] text-[#444] hover:text-[#666] transition-colors"
          >
            {showPast ? t("reminder.past.hide") : `${t("reminder.past.show")} (${past.length})`}
          </button>
          {showPast && (
            <div className="space-y-1.5 mt-1.5">
              {past.map((r) => (
                <div
                  key={r.id}
                  className="bg-[#1a1a1a] border border-[#252525] rounded-lg px-3 py-2 opacity-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-[#666]">
                      {t(REMINDER_TYPE_KEY[r.type] ?? "") || r.type}
                      {r.note ? ` — ${r.note}` : ""}
                    </p>
                    <span className="text-[10px] text-[#444] shrink-0">
                      {r.status === "dismissed" ? t("reminder.status.dismissed") : t("reminder.status.sent")}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── RightPanel ─────────────────────────────────────────────────────────────

export const RightPanel = ({ chat, onStatusChange, onAssign, isReadOnly = false }: RightPanelProps) => {
  const { t } = useTranslation();
  const [noteText, setNoteText] = useState("");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  useEffect(() => {
    let alive = true;
    const auth = getStoredAuth();
    if (alive) setCurrentUser(auth?.user ?? null);
    if (auth) {
      getTeamMembersApi()
        .then((members) => { if (alive) setTeamMembers(members); })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!chat?.id) { setNoteText(""); return; }
    let alive = true;
    const chatId = chat.id;
    getNoteApi(chatId)
      .then((note) => { if (alive && chat?.id === chatId) setNoteText(note); })
      .catch(() => { if (alive && chat?.id === chatId) setNoteText(""); });
    return () => {
      alive = false;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [chat?.id]);

  const handleNoteChange = (value: string) => {
    setNoteText(value);
    if (!chat?.id) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveNoteApi(chat.id, value).catch(() => {});
    }, 1000);
  };

  const handleLogout = async () => {
    const imp = getStoredImpersonation();
    if (imp) {
      try { await endImpersonationApi(imp.token); } catch { /* best-effort */ }
      const returnUrl = imp.returnUrl ?? "/platform/dashboard";
      clearImpersonation();
      resetSocket();
      window.location.replace(returnUrl);
      return;
    }
    try {
      await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/auth/logout`,
        { method: "POST", headers: authHeaders() }
      );
    } catch { /* proceed */ }
    clearAuth();
    resetSocket();
    window.location.replace("/login");
  };

  const statusLabel = (status: string): string => {
    const map: Record<string, string> = {
      OPEN: t("status.open"),
      PENDING: t("status.pending"),
      CLOSED: t("status.closed"),
      NEW: t("status.new"),
    };
    return map[status] ?? status;
  };

  const memberName = (id: string): string => {
    const m = teamMembers.find((x) => x.id === id);
    return m?.name ?? `${id.slice(0, 8)}…`;
  };

  const isAdmin = currentUser?.role === "admin";
  const isAssignedToMe = currentUser != null && chat?.assignedToId === currentUser.id;

  return (
    <div className="w-[280px] bg-[#1a1a1a] text-white flex flex-col border-l border-[#2d2d2d] shrink-0">
      {chat ? (
        <div className="flex-1 overflow-y-auto min-h-0">
          {/* Contact header */}
          <div className="px-4 py-5 border-b border-[#2d2d2d] flex flex-col items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-[#2d2d2d] flex items-center justify-center text-xl font-semibold text-white select-none">
              {initials(chat.title)}
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-white">{chat.title}</p>
              <p className={`text-xs mt-0.5 ${STATUS_COLOR[chat.status] ?? "text-gray-400"}`}>
                {statusLabel(chat.status)}
              </p>
            </div>
          </div>

          {/* Status controls */}
          <div className="px-4 py-3 border-b border-[#2d2d2d]">
            <p className="text-[11px] font-semibold text-[#555] uppercase tracking-widest mb-2">
              {t("panel.status")}
            </p>
            <div className="flex gap-1.5">
              {(["open", "pending", "closed"] as const).map((s) => {
                const uiStatus = s === "open" ? "OPEN" : s === "pending" ? "PENDING" : "CLOSED";
                const isActive = chat.status === uiStatus;
                const colorMap: Record<string, string> = {
                  open: isActive
                    ? "bg-green-600 text-white"
                    : "text-[#666] hover:text-green-400 hover:bg-[#2a2a2a]",
                  pending: isActive
                    ? "bg-yellow-600 text-white"
                    : "text-[#666] hover:text-yellow-400 hover:bg-[#2a2a2a]",
                  closed: isActive
                    ? "bg-gray-600 text-white"
                    : "text-[#666] hover:text-gray-300 hover:bg-[#2a2a2a]",
                };
                const label =
                  s === "open"
                    ? t("status.open")
                    : s === "pending"
                    ? t("status.pending")
                    : t("status.close");
                return (
                  <button
                    key={s}
                    onClick={() => !isActive && !isReadOnly && onStatusChange(chat.id, s)}
                    disabled={isActive || isReadOnly}
                    className={`text-xs px-2.5 py-1 rounded-full transition-colors ${colorMap[s]} ${isReadOnly && !isActive ? "opacity-40 cursor-not-allowed" : ""}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Assignment */}
          <div className="px-4 py-3 border-b border-[#2d2d2d]">
            <p className="text-[11px] font-semibold text-[#555] uppercase tracking-widest mb-2">
              {t("panel.assignedTo")}
            </p>

            {isAdmin ? (
              <select
                value={chat.assignedToId ?? ""}
                onChange={(e) => !isReadOnly && onAssign(chat.id, e.target.value || null)}
                disabled={isReadOnly}
                className={`w-full bg-[#242424] border border-[#2d2d2d] rounded-md px-2 py-1.5 text-xs text-[#aaa] outline-none focus:border-[#444] transition-colors ${isReadOnly ? "opacity-40 cursor-not-allowed" : ""}`}
              >
                <option value="">{t("panel.unassigned")}</option>
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === currentUser?.id ? `${m.name} (${t("panel.you")})` : m.name}
                  </option>
                ))}
              </select>
            ) : chat.assignedToId ? (
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#aaa] truncate min-w-0">
                  {isAssignedToMe ? (
                    <span className="text-blue-400">
                      {t("panel.you")} ({currentUser?.name})
                    </span>
                  ) : (
                    <span>{memberName(chat.assignedToId)}</span>
                  )}
                </p>
                {isAssignedToMe && !isReadOnly && (
                  <button
                    onClick={() => onAssign(chat.id, null)}
                    className="text-[11px] text-[#555] hover:text-red-400 transition-colors shrink-0"
                  >
                    {t("panel.unassign")}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#444] italic">{t("panel.unassigned")}</span>
                {currentUser && !isReadOnly && (
                  <button
                    onClick={() => onAssign(chat.id, currentUser.id)}
                    className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors"
                  >
                    {t("panel.claim")}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Metadata */}
          <div className="px-4 py-3 border-b border-[#2d2d2d] space-y-2">
            <p className="text-[11px] font-semibold text-[#555] uppercase tracking-widest">
              {t("panel.info")}
            </p>
            <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
              <div>
                <p className="text-[10px] text-[#444]">{t("panel.messages")}</p>
                <p className="text-xs text-[#888]">{chat.messages.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#444]">{t("panel.lastActivity")}</p>
                <p className="text-xs text-[#888]">{timeAgo(chat.lastMessageAt)}</p>
              </div>
              {chat.messages[0] && (
                <div className="col-span-2">
                  <p className="text-[10px] text-[#444]">{t("panel.firstMessage")}</p>
                  <p className="text-xs text-[#888]">
                    {new Date(chat.messages[0].createdAt).toLocaleDateString("en", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </div>
              )}
              {chat.channel && (
                <div className="col-span-2">
                  <p className="text-[10px] text-[#444]">{t("panel.source")}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <ChannelIcon channel={chat.channel} size="xs" />
                    <p className="text-xs text-[#888] capitalize">{chat.channel}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Contact CRM sections */}
          {chat.contactId && (
            <ContactDetails contactId={chat.contactId} isReadOnly={isReadOnly} />
          )}

          {/* Bookings */}
          {chat.contactId && (
            <BookingsSection
              contactId={chat.contactId}
              conversationId={chat.id}
              isReadOnly={isReadOnly}
            />
          )}

          {/* Reminders */}
          {chat.contactId && (
            <RemindersSection
              contactId={chat.contactId}
              isReadOnly={isReadOnly}
            />
          )}

          {/* Conversation Notes */}
          <div className="px-4 py-3">
            <p className="text-[11px] font-semibold text-[#555] uppercase tracking-widest mb-2">
              {t("panel.notes")}
            </p>
            <textarea
              value={noteText}
              onChange={(e) => !isReadOnly && handleNoteChange(e.target.value)}
              readOnly={isReadOnly}
              placeholder={t("panel.notesPlaceholder")}
              rows={3}
              className={`w-full bg-[#242424] border border-[#2d2d2d] rounded-lg px-3 py-2 text-xs text-[#aaa] placeholder-[#444] outline-none focus:border-[#444] transition-colors resize-none ${isReadOnly ? "opacity-40 cursor-not-allowed" : ""}`}
            />
          </div>
        </div>
      ) : isAdmin ? (
        <div className="flex-1 overflow-y-auto min-h-0 px-4 py-4">
          <p className="text-[11px] font-semibold text-[#555] uppercase tracking-widest mb-3">
            {t("panel.team")}
          </p>
          <div className="space-y-1">
            {teamMembers.map((m) => (
              <div key={m.id} className="flex items-center gap-2.5 py-2 px-2 rounded-md hover:bg-[#242424] transition-colors">
                <div className="w-7 h-7 rounded-full bg-[#2d2d2d] flex items-center justify-center text-xs font-semibold text-[#888] select-none shrink-0">
                  {initials(m.name)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-[#ccc] truncate">
                    {m.name}
                    {m.id === currentUser?.id && (
                      <span className="ml-1 text-[#555]">({t("panel.you")})</span>
                    )}
                  </p>
                  <p className="text-[10px] text-[#555] truncate">{m.email}</p>
                </div>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${
                  m.role === "admin"
                    ? "bg-blue-900/40 text-blue-400"
                    : "bg-[#2a2a2a] text-[#555]"
                }`}>
                  {m.role === "admin" ? t("panel.role.admin") : t("panel.role.agent")}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-xs text-[#444]">{t("panel.selectConversation")}</p>
        </div>
      )}

      {/* Footer */}
      <div className="px-4 py-3 border-t border-[#2d2d2d] flex items-center justify-between">
        {currentUser && (
          <p className="text-[11px] text-[#444] truncate">{currentUser.email}</p>
        )}
        <button
          onClick={handleLogout}
          className={`text-xs transition-colors shrink-0 ml-auto ${
            isReadOnly
              ? "text-violet-500 hover:text-violet-300"
              : "text-[#555] hover:text-red-400"
          }`}
        >
          {isReadOnly ? "Exit inspection" : t("common.logout")}
        </button>
      </div>
    </div>
  );
};
