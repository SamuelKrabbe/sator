import { Box, Button, Flex, IconButton, Stack, Text, useBreakpointValue } from "@chakra-ui/react";
import { useState } from "react";
import { MdFileDownload, MdOutlineRequestQuote } from "react-icons/md";
import { ConfirmDialog, EmptyState, ErrorState, LoadingState, TablePagination } from "@/components/common";
import { toaster, AppSelect } from "@/components/ui";
// Direct path: the layout barrel re-exports AccountSurface, which reaches pages again.
import { usePageHeader, PageActions } from "@/components/layout/PageHeaderContext";
import { useAuth } from "@/features/auth";
import { usePartners } from "@/features/partners";
import { useLanguage } from "@/i18n";
import { ApiError } from "@/lib/api";
import { anonymizeNegotiationsOfClient, exportNegotiationsCsv } from "../api/negotiationReports";
import { useNegotiationReport } from "../hooks/useNegotiationReport";
import type { Dimension } from "../types/report";
import { formatMetric, formatRangeDate } from "../utils/format";
import { DIMENSIONS, useReportParams } from "../utils/reportParams";
import { filterForRow } from "../utils/rowFilter";
import { DIMENSION_KEYS, METRIC_KEYS } from "../utils/labels";
import { BreakdownTable } from "./BreakdownTable";
import { ColumnChart } from "./ColumnChart";
import { CompareControl } from "./CompareControl";
import { CustomRangeFields, DateRangeControl } from "./DateRangeControl";
import { FilterChips } from "./FilterChips";
import { NegotiationsList } from "./NegotiationsList";
import { Scorecards } from "./Scorecards";

const BREAKDOWN_PAGE_SIZE = 25;

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function NegotiationsReportPage() {
  usePageHeader("pageTitles.negotiations");
  const { t, locale } = useLanguage();
  const { userIsSuperuser } = useAuth();
  const { partners, allBrands } = usePartners();
  const params = useReportParams();
  const { filters, range, query, metric, page, listPage, preset, custom, compareWith } = params;
  // Grouping by client lists names, which only a superuser may see.
  const dimension: Dimension = !userIsSuperuser && params.dimension === "client" ? "partner" : params.dimension;
  const { summary, breakdown, list, refetchAll } = useNegotiationReport(params, userIsSuperuser, dimension);
  const showExportLabel = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;

  const [isExporting, setIsExporting] = useState(false);
  const [anonymizeOpen, setAnonymizeOpen] = useState(false);
  const [isAnonymizing, setIsAnonymizing] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const { blob, filename } = await exportNegotiationsCsv(query);
      saveBlob(blob, filename);
    } catch {
      toaster.create({ title: t("reports.exportError"), type: "error", duration: 4000, closable: true });
    } finally {
      setIsExporting(false);
    }
  };

  const handleAnonymizeClient = async () => {
    setIsAnonymizing(true);
    try {
      const { count } = await anonymizeNegotiationsOfClient(filters.client);
      toaster.create({ title: t("reports.anonymizedClientToast", { count }), type: "success", duration: 3000, closable: true });
      // The name is gone, so a filter on it would match nothing.
      params.setFilter("client", "");
      refetchAll();
    } catch {
      toaster.create({ title: t("reports.anonymizeError"), type: "error", duration: 4000, closable: true });
    } finally {
      setIsAnonymizing(false);
      setAnonymizeOpen(false);
    }
  };

  const errorMessage = (err: unknown): string => {
    if (err instanceof ApiError && err.status === 403) return t("reports.forbiddenError");
    if (err instanceof ApiError && err.status === 400) return t("reports.invalidQueryError");
    return t("reports.loadError");
  };

  const dimensionOptions = DIMENSIONS.filter((d) => userIsSuperuser || d !== "client").map((d) => ({
    value: d,
    label: t(DIMENSION_KEYS[d]),
  }));

  const data = summary.data;
  const showUsd = !!data && (data.totals.value_usd > 0 || data.compare_totals.value_usd > 0 || !!breakdown.data?.rows.some((r) => r.value_usd > 0 || r.compare.value_usd > 0));

  return (
    <Box>
      <PageActions>
        <DateRangeControl preset={preset} onPresetChange={params.setPreset} />
        <CompareControl value={compareWith} onChange={params.setCompareWith} />
        {userIsSuperuser ? (
          showExportLabel ? (
            <Button variant="outline" borderRadius="control" size="sm" loading={isExporting} onClick={handleExport}>
              <MdFileDownload />
              {isExporting ? t("reports.exportingCsv") : t("reports.exportCsv")}
            </Button>
          ) : (
            <IconButton aria-label={t("reports.exportCsv")} variant="ghost" color="muted" boxSize="44px" minW="44px" disabled={isExporting} onClick={handleExport}>
              <MdFileDownload />
            </IconButton>
          )
        ) : (
          // PageActions pushes its last child to the end; without export that would be the compare control.
          <Box aria-hidden />
        )}
      </PageActions>

      <Stack gap={6}>
        <Stack gap={2}>
          <Text textStyle="bodySm" color="muted">{t("reports.supporting")}</Text>
          <Text textStyle="bodySm" color="muted">
            {t("reports.rangeSummary", {
              from: formatRangeDate(range.from, locale),
              to: formatRangeDate(range.to, locale),
              compareFrom: formatRangeDate(range.compareFrom, locale),
              compareTo: formatRangeDate(range.compareTo, locale),
            })}
          </Text>
        </Stack>

        {preset === "custom" && <CustomRangeFields from={custom.from} to={custom.to} onChange={params.setCustom} />}

        <FilterChips
          filters={filters}
          brands={allBrands}
          partners={partners}
          onRemove={(key) => params.setFilter(key, "")}
          onAnonymizeClient={userIsSuperuser ? () => setAnonymizeOpen(true) : undefined}
        />

        {summary.error ? (
          <ErrorState message={errorMessage(summary.error)} onRetry={refetchAll} />
        ) : !data ? (
          <LoadingState rows={3} columns={["1fr", "1fr", "1fr"]} />
        ) : data.totals.count === 0 ? (
          <EmptyState icon={MdOutlineRequestQuote} title={t("reports.emptyTitle")} description={t("reports.emptyDescription")} />
        ) : (
          <>
            <Scorecards totals={data.totals} compareTotals={data.compare_totals} metric={metric} onMetricChange={params.setMetric} showClients={userIsSuperuser} />

            <Box bg="surface" border="1px solid" borderColor="border" borderRadius="surface" px={4} py={4}>
              <Text as="h2" textStyle="cardTitle" color="text" mb={3}>
                {t("reports.chartTitle", {
                  metric: t(METRIC_KEYS[metric]),
                  granularity: t(data.granularity === "month" ? "reports.chartMonth" : "reports.chartDay"),
                })}
              </Text>
              <ColumnChart
                series={data.series}
                compareSeries={data.compare_series}
                granularity={data.granularity}
                metric={metric}
                metricLabel={t(METRIC_KEYS[metric])}
                formatValue={(v) => formatMetric(metric, v, locale)}
              />
            </Box>

            <Stack gap={3}>
              <Flex justify="space-between" align="center" gap={3} wrap="wrap">
                <Text as="h2" textStyle="sectionTitle" color="text">{t("reports.breakdownTitle")}</Text>
                <Box w={{ base: "full", sm: "240px" }}>
                  <AppSelect
                    value={dimension}
                    label={t("reports.dimensionLabel")}
                    placeholder={t("reports.dimensionLabel")}
                    options={dimensionOptions}
                    onValueChange={(next) => next && params.setDimension(next as Dimension)}
                  />
                </Box>
              </Flex>
              {breakdown.error ? (
                <ErrorState message={errorMessage(breakdown.error)} onRetry={() => void breakdown.refetch()} />
              ) : !breakdown.data ? (
                <LoadingState rows={4} columns={["1fr", "96px", "96px"]} />
              ) : (
                <>
                  <BreakdownTable
                    rows={breakdown.data.rows}
                    dimension={dimension}
                    metric={metric}
                    showUsd={showUsd}
                    isRowClickable={(row) => filterForRow(dimension, row.key) !== null}
                    onRowClick={(key) => {
                      const target = filterForRow(dimension, key);
                      if (target) params.setFilter(target.filter, target.value);
                    }}
                  />
                  <TablePagination
                    page={page}
                    totalPages={Math.max(1, Math.ceil(breakdown.data.total_rows / BREAKDOWN_PAGE_SIZE))}
                    totalRecords={breakdown.data.total_rows}
                    pageSize={BREAKDOWN_PAGE_SIZE}
                    onPageChange={params.setPage}
                  />
                </>
              )}
            </Stack>

            {userIsSuperuser && !list.error && list.data && (
              <NegotiationsList rows={list.data.rows} totalRows={list.data.total_rows} page={listPage} onPageChange={params.setListPage} />
            )}
            {userIsSuperuser && list.error && (
              <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
            )}
          </>
        )}
      </Stack>

      <ConfirmDialog
        open={anonymizeOpen}
        title={t("reports.anonymizeClientTitle", { client: filters.client })}
        description={t("reports.anonymizeClientDescription", { count: list.data?.total_rows ?? 0 })}
        detail={t("reports.anonymizeDetail")}
        confirmLabel={t("reports.anonymizeClientConfirm")}
        isLoading={isAnonymizing}
        onConfirm={handleAnonymizeClient}
        onClose={() => setAnonymizeOpen(false)}
      />
    </Box>
  );
}
