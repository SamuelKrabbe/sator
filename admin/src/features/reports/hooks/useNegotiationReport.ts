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

// The dimension is passed in because the page may override the URL's (a non-superuser cannot group by client).
export function useNegotiationReport(params: ReportParams, isSuperuser: boolean, dimension: Dimension) {
  const { query, metric, page, listPage } = params;

  const summary = useReportResource(useCallback(() => getNegotiationSummary(query), [query]));
  // Sorted by the chart's metric, so the table and the chart answer the same question.
  const breakdown = useReportResource(
    useCallback(() => getNegotiationBreakdown(query, dimension, metric, page), [query, dimension, metric, page]),
  );
  // The list carries client names, which only a superuser may see.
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
