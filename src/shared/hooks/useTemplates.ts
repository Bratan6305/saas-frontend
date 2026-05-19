"use client";

import { useState, useEffect, useCallback } from "react";
import { getSocket } from "@/shared/api/socket";
import { getStoredAuth } from "@/shared/api/authApi";
import {
  fetchTemplates,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  type Template,
} from "@/shared/api/templatesApi";

function upsert(current: Template[], incoming: Template): Template[] {
  const idx = current.findIndex((t) => t.id === incoming.id);
  if (idx !== -1) {
    const next = [...current];
    next[idx] = incoming;
    return next;
  }
  return [...current, incoming];
}

export function useTemplates() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchTemplates();
      setTemplates(Array.isArray(data) ? data : []);
    } catch {
      setTemplates([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Realtime sync: template.updated → create/update/delete state
  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth) return;
    const socket = getSocket();

    const handle = (payload: {
      action: "created" | "updated" | "deleted";
      template?: Template;
      templateId?: string;
    }) => {
      if (payload.action === "deleted" && payload.templateId) {
        setTemplates((prev) => prev.filter((t) => t.id !== payload.templateId));
      } else if (payload.template) {
        setTemplates((prev) =>
          upsert(Array.isArray(prev) ? prev : [], payload.template!),
        );
      }
    };

    socket.on("template.updated", handle);
    return () => { socket.off("template.updated", handle); };
  }, []);

  const create = useCallback(
    async (dto: { name: string; content: string; category?: string }) => {
      const created = await createTemplate(dto);
      setTemplates((prev) => upsert(Array.isArray(prev) ? prev : [], created));
      return created;
    },
    [],
  );

  const update = useCallback(
    async (id: string, dto: { name?: string; content?: string; category?: string }) => {
      const updated = await updateTemplate(id, dto);
      setTemplates((prev) => upsert(Array.isArray(prev) ? prev : [], updated));
      return updated;
    },
    [],
  );

  const remove = useCallback(async (id: string) => {
    await deleteTemplate(id);
    setTemplates((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Group by category for UI rendering
  const byCategory = templates.reduce<Record<string, Template[]>>((acc, t) => {
    (acc[t.category] ??= []).push(t);
    return acc;
  }, {});

  return { templates, byCategory, loading, create, update, remove, reload: load };
}

export type { Template };
