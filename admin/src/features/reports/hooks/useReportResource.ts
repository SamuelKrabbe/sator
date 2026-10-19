import { useCallback, useEffect, useRef, useState } from "react";

export interface ReportResource<T> {
  data: T | null;
  isLoading: boolean;
  error: unknown;
  refetch: () => Promise<void>;
}

// Keeps the previous data on screen while a new query loads, so a click on a chip
// or a preset does not blank the page.
export function useReportResource<T>(load: () => Promise<T>, enabled = true): ReportResource<T> {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState<unknown>(null);
  // A response landing after a newer request must not paint over it.
  const requestRef = useRef(0);

  const refetch = useCallback(async () => {
    if (!enabled) return;
    const request = ++requestRef.current;
    setIsLoading(true);
    try {
      const next = await load();
      if (request !== requestRef.current) return;
      setData(next);
      setError(null);
    } catch (err) {
      if (request !== requestRef.current) return;
      setError(err);
    } finally {
      if (request === requestRef.current) setIsLoading(false);
    }
  }, [load, enabled]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return { data, isLoading, error, refetch };
}
