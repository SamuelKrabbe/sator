import { useCallback, useMemo } from "react";
import { getInactiveCodes, getUsageBreakdown, getUsageSummary } from "../api/usageReports";
import type { ReportQuery } from "../types/report";
import type { UsageDimension, UsageSummaryResponse } from "../types/usage";
import { isRawOnlyDimension } from "../utils/usageParams";
import { useReportResource, type ReportResource } from "./useReportResource";

// A ping broadcasts no event, so there is no useEntitySync here: the page refetches on
// range and filter changes and on retry.
export function useUsageReport(query: ReportQuery, requested: UsageDimension, page: number) {
  // Tagged with its query: the resource keeps the last range's data while a new one loads.
  const tagged = useReportResource(
    useCallback(async () => ({ query, data: await getUsageSummary(query) }), [query]),
  );
  const summary: ReportResource<UsageSummaryResponse> = useMemo(
    () => ({ ...tagged, data: tagged.data?.data ?? null }),
    [tagged],
  );
  const current = tagged.data?.query === query;
  const rollup = tagged.data?.data.rollup ?? false;
  // Device type and OS exist only in raw rows; a range reaching past them would be a 400.
  const dimension: UsageDimension = isRawOnlyDimension(requested) && rollup ? "code" : requested;
  // A raw-only dimension waits for this range's summary: the last range's may say no rollup.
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
