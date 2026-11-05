import { useCallback, useEffect, useRef, useState } from "react";

export interface ReportResource<T> {
  data: T | null;
  isLoading: boolean;
  error: unknown;
  refetch: () => Promise<void>;
}

/** Mantém os dados anteriores na tela enquanto uma consulta nova carrega, para um clique num chip
    ou preset não apagar a página. */
export function useReportResource<T>(load: () => Promise<T>, enabled = true): ReportResource<T> {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState<unknown>(null);
  // Uma resposta que chega depois de uma requisição mais nova não pode pintar por cima dela.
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
