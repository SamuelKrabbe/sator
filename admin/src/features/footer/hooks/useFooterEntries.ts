import { useCallback, useEffect, useRef, useState } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import {
  createFooterEntry,
  deleteFooterEntry,
  getFooterEntries,
  reorderFooterEntries,
  updateFooterEntry,
} from "../api";
import type { CreateFooterEntryRequest, FooterEntry, UpdateFooterEntryRequest } from "../types";

export interface FooterEntriesState {
  entries: FooterEntry[];
  isLoading: boolean;
  error: unknown;
  refetch: () => Promise<void>;
  create: (data: CreateFooterEntryRequest) => Promise<FooterEntry>;
  update: (id: string, data: UpdateFooterEntryRequest) => Promise<FooterEntry>;
  remove: (id: string) => Promise<void>;
  /** Moves an entry one place; rejects with the list already restored. */
  move: (id: string, direction: -1 | 1) => Promise<void>;
}

// Local to the page: nothing else in the console reads footer entries, so a provider
// above the router would only fetch them for every other screen.
export function useFooterEntries(): FooterEntriesState {
  const [entries, setFooterEntries] = useState<FooterEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  // A sync landing after a newer one must not paint the older list over it.
  const requestRef = useRef(0);

  const refetch = useCallback(async () => {
    const request = ++requestRef.current;
    try {
      const next = await getFooterEntries();
      if (request !== requestRef.current) return;
      setFooterEntries(next);
      setError(null);
    } catch (err) {
      if (request !== requestRef.current) return;
      setError(err);
    } finally {
      if (request === requestRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  useEntitySync(SSE_ENTITIES.footerEntries, () => void refetch());

  const create = useCallback(async (data: CreateFooterEntryRequest) => {
    const created = await createFooterEntry(data);
    await refetch();
    return created;
  }, [refetch]);

  const update = useCallback(async (id: string, data: UpdateFooterEntryRequest) => {
    const updated = await updateFooterEntry(id, data);
    await refetch();
    return updated;
  }, [refetch]);

  const remove = useCallback(async (id: string) => {
    await deleteFooterEntry(id);
    await refetch();
  }, [refetch]);

  const move = useCallback(async (id: string, direction: -1 | 1) => {
    const from = entries.findIndex((c) => c.id === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= entries.length) return;

    const previous = entries;
    const next = [...entries];
    [next[from], next[to]] = [next[to], next[from]];
    // Optimistic: an arrow that waits a round trip reads as a missed tap.
    requestRef.current++;
    setFooterEntries(next);
    try {
      setFooterEntries(await reorderFooterEntries(next.map((c) => c.id)));
    } catch (err) {
      setFooterEntries(previous);
      // A mismatch means the list changed elsewhere; the fresh one is the answer.
      void refetch();
      throw err;
    }
  }, [entries, refetch]);

  return { entries, isLoading, error, refetch, create, update, remove, move };
}
