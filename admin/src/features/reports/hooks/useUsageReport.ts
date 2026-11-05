import { useCallback, useMemo } from "react";
import { getInactiveCodes, getUsageBreakdown, getUsageSummary } from "../api/usageReports";
import type { ReportQuery } from "../types/report";
import type { UsageDimension, UsageSummaryResponse } from "../types/usage";
import { isRawOnlyDimension } from "../utils/usageParams";
import { useReportResource, type ReportResource } from "./useReportResource";

/** Um ping não transmite evento, então não há useEntitySync aqui: a página busca de novo ao
    mudar período e filtro e ao repetir. */
export function useUsageReport(query: ReportQuery, requested: UsageDimension, page: number) {
  // Marcado com a consulta: o resource mantém os dados do período anterior enquanto um novo carrega.
  const tagged = useReportResource(
    useCallback(async () => ({ query, data: await getUsageSummary(query) }), [query]),
  );
  const summary: ReportResource<UsageSummaryResponse> = useMemo(
    () => ({ ...tagged, data: tagged.data?.data ?? null }),
    [tagged],
  );
  const current = tagged.data?.query === query;
  const rollup = tagged.data?.data.rollup ?? false;
  // Tipo de dispositivo e SO só existem em linhas brutas; um período que passe delas daria 400.
  const dimension: UsageDimension = isRawOnlyDimension(requested) && rollup ? "code" : requested;
  // Uma dimensão só bruta espera o resumo deste período: o do anterior pode dizer que não há rollup.
  const breakdown = useReportResource(
    useCallback(() => getUsageBreakdown(query, dimension, page), [query, dimension, page]),
    !isRawOnlyDimension(dimension) || current,
  );
  const inactive = useReportResource(useCallback(() => getInactiveCodes(query), [query]));

  const { refetch: refetchSummary } = summary;
  const { refetch: refetchBreakdown } = breakdown;
  const { refetch: refetchInactive } = inactive;
  const refetchAll = useCallback(() => {
    void refetchSummary();
    void refetchBreakdown();
    void refetchInactive();
  }, [refetchSummary, refetchBreakdown, refetchInactive]);

  return { summary, breakdown, inactive, dimension, rollup, refetchAll };
}
