import { useCallback } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import {
  getNegotiationBreakdown,
  getNegotiationList,
  getNegotiationSummary,
} from "../api/negotiationReports";
import type { Dimension } from "../types/report";
import type { ReportParams } from "../utils/reportParams";
import { useReportResource } from "./useReportResource";

/** A dimensão vem por parâmetro porque a página pode sobrescrever a da URL (quem não é superuser não agrupa por cliente). */
export function useNegotiationReport(params: ReportParams, isSuperuser: boolean, dimension: Dimension) {
  const { query, metric, page, listPage } = params;

  const summary = useReportResource(useCallback(() => getNegotiationSummary(query), [query]));
  // Ordenado pela métrica do gráfico, para a tabela e o gráfico responderem à mesma pergunta.
  const breakdown = useReportResource(
    useCallback(() => getNegotiationBreakdown(query, dimension, metric, page), [query, dimension, metric, page]),
  );
  // A lista traz nomes de clientes, que só superuser pode ver.
  const list = useReportResource(useCallback(() => getNegotiationList(query, listPage), [query, listPage]), isSuperuser);

  const { refetch: refetchSummary } = summary;
  const { refetch: refetchBreakdown } = breakdown;
  const { refetch: refetchList } = list;
  const refetchAll = useCallback(() => {
    void refetchSummary();
    void refetchBreakdown();
    void refetchList();
  }, [refetchSummary, refetchBreakdown, refetchList]);

  useEntitySync(SSE_ENTITIES.negotiations, refetchAll);

  return { summary, breakdown, list, refetchAll };
}
