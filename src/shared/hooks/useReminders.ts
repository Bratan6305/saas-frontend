"use client";

import { useState, useEffect, useCallback } from "react";
import { getSocket } from "@/shared/api/socket";
import { getStoredAuth } from "@/shared/api/authApi";
import {
  fetchReminders,
  createReminder,
  updateReminder,
  deleteReminder,
  type Reminder,
  type ReminderType,
  type ReminderTargetType,
  type ReminderStatus,
} from "@/shared/api/remindersApi";

function upsert(current: Reminder[], incoming: Reminder): Reminder[] {
  const idx = current.findIndex((r) => r.id === incoming.id);
  if (idx !== -1) {
    const next = [...current];
    next[idx] = incoming;
    return next;
  }
  return [incoming, ...current];
}

export function useReminders(params: {
  targetType: ReminderTargetType;
  targetId: string;
}) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchReminders({
        targetType: params.targetType,
        targetId: params.targetId,
      });
      setReminders(Array.isArray(data) ? data : []);
    } catch {
      setReminders([]);
    } finally {
      setLoading(false);
    }
  }, [params.targetType, params.targetId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Realtime: reminder.fired → upsert
  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth) return;
    const socket = getSocket();

    const handle = (payload: Reminder) => {
      if (
        payload.targetType === params.targetType &&
        payload.targetId === params.targetId
      ) {
        setReminders((prev) =>
          upsert(Array.isArray(prev) ? prev : [], payload),
        );
      }
    };

    socket.on("reminder.fired", handle);
    return () => { socket.off("reminder.fired", handle); };
  }, [params.targetType, params.targetId]);

  const create = useCallback(
    async (dto: {
      type: ReminderType;
      scheduledAt: string;
      note?: string;
    }) => {
      const created = await createReminder({
        ...dto,
        targetType: params.targetType,
        targetId: params.targetId,
      });
      setReminders((prev) =>
        upsert(Array.isArray(prev) ? prev : [], created),
      );
      return created;
    },
    [params.targetType, params.targetId],
  );

  const dismiss = useCallback(async (id: string) => {
    const updated = await updateReminder(id, { status: "dismissed" });
    setReminders((prev) =>
      upsert(Array.isArray(prev) ? prev : [], updated),
    );
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteReminder(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const active = reminders.filter((r) => r.status === "pending" || r.status === "failed");
  const past = reminders.filter((r) => r.status === "sent" || r.status === "dismissed");

  return { reminders, active, past, loading, create, dismiss, remove, reload: load };
}

export type { Reminder, ReminderType, ReminderTargetType, ReminderStatus };
