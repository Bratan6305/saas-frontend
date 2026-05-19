"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { getSocket } from "@/shared/api/socket";
import {
  fetchContact,
  updateContact,
  addContactTag,
  removeContactTag,
  fetchContactNotes,
  addContactNote,
  updateContactNote,
  deleteContactNote,
  fetchAllTags,
  createTag,
  type Contact,
  type ContactNote,
  type ContactTag,
} from "@/shared/api/contactApi";
import { getStoredAuth } from "@/shared/api/authApi";

export type { Contact, ContactNote, ContactTag };

type State = {
  contact: Contact | null;
  notes: ContactNote[];
  allTags: ContactTag[];
  loading: boolean;
  error: string | null;
};

export function useContact(contactId: string | null) {
  const [state, setState] = useState<State>({
    contact: null,
    notes: [],
    allTags: [],
    loading: false,
    error: null,
  });

  const contactIdRef = useRef(contactId);
  contactIdRef.current = contactId;

  // Load contact + notes + tags when contactId changes
  useEffect(() => {
    if (!contactId) {
      setState({ contact: null, notes: [], allTags: [], loading: false, error: null });
      return;
    }

    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));

    Promise.all([
      fetchContact(contactId),
      fetchContactNotes(contactId),
      fetchAllTags(),
    ])
      .then(([contact, notes, allTags]) => {
        if (!alive) return;
        setState({ contact, notes, allTags, loading: false, error: null });
      })
      .catch((e) => {
        if (!alive) return;
        setState((s) => ({
          ...s,
          loading: false,
          error: e instanceof Error ? e.message : "Failed to load contact",
        }));
      });

    return () => { alive = false; };
  }, [contactId]);

  // Realtime: contact.updated socket event
  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth || !contactId) return;

    const socket = getSocket();

    const handleContactUpdated = (data: Contact) => {
      if (data.id !== contactIdRef.current) return;
      setState((s) => ({ ...s, contact: data }));
    };

    socket.on("contact.updated", handleContactUpdated);
    return () => { socket.off("contact.updated", handleContactUpdated); };
  }, [contactId]);

  // ── Actions ──────────────────────────────────────────────────────────────

  const update = useCallback(
    async (dto: Parameters<typeof updateContact>[1]) => {
      if (!contactId) return;
      const updated = await updateContact(contactId, dto);
      setState((s) => ({ ...s, contact: updated }));
    },
    [contactId],
  );

  const addTag = useCallback(
    async (tagId: string) => {
      if (!contactId) return;
      const updated = await addContactTag(contactId, tagId);
      setState((s) => ({ ...s, contact: updated }));
    },
    [contactId],
  );

  const removeTag = useCallback(
    async (tagId: string) => {
      if (!contactId) return;
      const updated = await removeContactTag(contactId, tagId);
      setState((s) => ({ ...s, contact: updated }));
    },
    [contactId],
  );

  const addNote = useCallback(
    async (content: string) => {
      if (!contactId) return;
      const note = await addContactNote(contactId, content);
      setState((s) => ({ ...s, notes: [...s.notes, note] }));
    },
    [contactId],
  );

  const editNote = useCallback(
    async (noteId: string, content: string) => {
      if (!contactId) return;
      const updated = await updateContactNote(contactId, noteId, content);
      setState((s) => ({
        ...s,
        notes: s.notes.map((n) => (n.id === noteId ? updated : n)),
      }));
    },
    [contactId],
  );

  const removeNote = useCallback(
    async (noteId: string) => {
      if (!contactId) return;
      await deleteContactNote(contactId, noteId);
      setState((s) => ({ ...s, notes: s.notes.filter((n) => n.id !== noteId) }));
    },
    [contactId],
  );

  const createNewTag = useCallback(
    async (name: string, color?: string): Promise<ContactTag> => {
      const tag = await createTag(name, color);
      setState((s) => ({ ...s, allTags: [...s.allTags, tag].sort((a, b) => a.name.localeCompare(b.name)) }));
      return tag;
    },
    [],
  );

  return {
    ...state,
    update,
    addTag,
    removeTag,
    addNote,
    editNote,
    removeNote,
    createNewTag,
  };
}
