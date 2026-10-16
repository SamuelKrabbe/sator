import { useCallback, useEffect, useRef, useState } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import {
  createCredit,
  deleteCredit,
  getCredits,
  reorderCredits,
  updateCredit,
} from "../api";
import type { CreateCreditRequest, Credit, UpdateCreditRequest } from "../types";

export interface CreditsState {
  credits: Credit[];
  isLoading: boolean;
  error: unknown;
  refetch: () => Promise<void>;
  create: (data: CreateCreditRequest) => Promise<Credit>;
  update: (id: string, data: UpdateCreditRequest) => Promise<Credit>;
  remove: (id: string) => Promise<void>;
  /** Moves a credit one place; rejects with the list already restored. */
  move: (id: string, direction: -1 | 1) => Promise<void>;
}

// Local to the page: nothing else in the console reads credits, so a provider
// above the router would only fetch them for every other screen.
export function useCredits(): CreditsState {
  const [credits, setCredits] = useState<Credit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  // A sync landing after a newer one must not paint the older list over it.
  const requestRef = useRef(0);

  const refetch = useCallback(async () => {
    const request = ++requestRef.current;
    try {
      const next = await getCredits();
      if (request !== requestRef.current) return;
      setCredits(next);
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

  useEntitySync(SSE_ENTITIES.credits, () => void refetch());

  const create = useCallback(async (data: CreateCreditRequest) => {
    const created = await createCredit(data);
    await refetch();
    return created;
  }, [refetch]);

  const update = useCallback(async (id: string, data: UpdateCreditRequest) => {
    const updated = await updateCredit(id, data);
    await refetch();
    return updated;
  }, [refetch]);

  const remove = useCallback(async (id: string) => {
    await deleteCredit(id);
    await refetch();
  }, [refetch]);

  const move = useCallback(async (id: string, direction: -1 | 1) => {
    const from = credits.findIndex((c) => c.id === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= credits.length) return;

    const previous = credits;
    const next = [...credits];
    [next[from], next[to]] = [next[to], next[from]];
    // Optimistic: an arrow that waits a round trip reads as a missed tap.
    requestRef.current++;
    setCredits(next);
    try {
      setCredits(await reorderCredits(next.map((c) => c.id)));
    } catch (err) {
      setCredits(previous);
      // A mismatch means the list changed elsewhere; the fresh one is the answer.
      void refetch();
      throw err;
    }
  }, [credits, refetch]);

  return { credits, isLoading, error, refetch, create, update, remove, move };
}
