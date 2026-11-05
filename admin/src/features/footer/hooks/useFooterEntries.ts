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
  /** Move uma entrada uma posição; rejeita com a lista já restaurada. */
  move: (id: string, direction: -1 | 1) => Promise<void>;
}

/** Local à página: nada mais no console lê entradas de rodapé, então um provider acima do router
    só as buscaria em todas as outras telas. */
export function useFooterEntries(): FooterEntriesState {
  const [entries, setFooterEntries] = useState<FooterEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  // Uma sincronização que chega depois de outra mais nova não pode pintar a lista velha por cima.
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
    // Otimista: uma seta que espera a ida e volta parece toque perdido.
    requestRef.current++;
    setFooterEntries(next);
    try {
      setFooterEntries(await reorderFooterEntries(next.map((c) => c.id)));
    } catch (err) {
      setFooterEntries(previous);
      // Mismatch quer dizer que a lista mudou em outro lugar; a lista nova é a resposta.
      void refetch();
      throw err;
    }
  }, [entries, refetch]);

  return { entries, isLoading, error, refetch, create, update, remove, move };
}
