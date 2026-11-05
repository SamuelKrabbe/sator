import { Box, Flex, Stack, Text } from "@chakra-ui/react";
import { useSearchParams } from "react-router-dom";
import { ErrorState, LoadingState, TablePagination } from "@/components/common";
import { AppSelect } from "@/components/ui";
// Caminho direto: o barrel de layout reexporta AccountSurface, que chega às páginas de novo.
import { usePageHeader, PageActions } from "@/components/layout/PageHeaderContext";
import { usePartners } from "@/features/partners";
import { useLanguage } from "@/i18n";
import { ApiError } from "@/lib/api";
import { useUsageReport } from "../hooks/useUsageReport";
import type { UsageDimension, UsageMetric } from "../types/usage";
import { formatCount, formatRangeDate } from "../utils/format";
import { USAGE_DIMENSION_KEYS } from "../utils/labels";
import { useReportParams } from "../utils/reportParams";
import { filterForRow } from "../utils/rowFilter";
import { USAGE_DIMENSIONS, isRawOnlyDimension, negotiationsLink, parseUsageDimension, parseUsageMetric } from "../utils/usageParams";
import { ColumnChart } from "./ColumnChart";
import { CompareControl } from "./CompareControl";
import { CustomRangeFields, DateRangeControl } from "./DateRangeControl";
import { FilterChips } from "./FilterChips";
import { InactiveCodesTable } from "./InactiveCodesTable";
import { ScoreCard, ScorecardGrid } from "./Scorecards";
import { UsageBreakdownTable } from "./UsageBreakdownTable";

const BREAKDOWN_PAGE_SIZE = 25;

export function UsageReportPage() {
  usePageHeader("pageTitles.usage");
  const { t, locale } = useLanguage();
  const { partners, allBrands } = usePartners();
  const params = useReportParams();
  const [search, setSearch] = useSearchParams();
  const { filters, range, query, page, preset, custom, compareWith } = params;
  const { summary, breakdown, inactive, dimension, rollup, refetchAll } = useUsageReport(
    query,
    parseUsageDimension(search.get("dim")),
    page,
  );

  const setDimension = (next: UsageDimension) =>
    setSearch(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === parseUsageDimension(null)) out.delete("dim");
        else out.set("dim", next);
        out.delete("page");
        return out;
      },
      { replace: true },
    );

  // Mesmo parâmetro do relatório de negociações, para as duas páginas seguirem uma convenção.
  const setMetric = (next: UsageMetric) =>
    setSearch(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === parseUsageMetric(null)) out.delete("sort");
        else out.set("sort", next);
        return out;
      },
      { replace: true },
    );

  const errorMessage = (err: unknown): string => {
    if (err instanceof ApiError && err.status === 403) return t("reports.forbiddenError");
    if (err instanceof ApiError && err.status === 400) return t("reports.invalidQueryError");
    return t("reports.loadError");
  };

  const dimensionOptions = USAGE_DIMENSIONS.map((d) => ({
    value: d,
    label: t(USAGE_DIMENSION_KEYS[d]),
    disabled: rollup && isRawOnlyDimension(d),
  }));

  const data = summary.data;
  const devicesHint = t("reports.usageDevicesHint");
  // Dispositivos só são contados dentro da janela bruta; depois dela a série é null e não dá para desenhar.
  const devicesAvailable = !!data && data.totals.active_devices !== null && data.series.every((b) => b.active_devices !== null);
  const requested = parseUsageMetric(search.get("sort"));
  const metric: UsageMetric = requested === "active_devices" && !devicesAvailable ? parseUsageMetric(null) : requested;
  const metricLabels: Record<UsageMetric, string> = {
    active_codes: t("reports.usageCardActiveCodes"),
    active_devices: t("reports.usageCardDevices"),
    days_of_use: t("reports.usageCardDays"),
  };
  const toChart = (series: NonNullable<typeof data>["series"]) =>
    series.map((b) => ({ date: b.date, active_codes: b.active_codes, active_devices: b.active_devices ?? 0, days_of_use: b.days_of_use }));
  const compareHasDevices = !!data && data.compare_series.every((b) => b.active_devices !== null);

  return (
    <Box>
      <PageActions>
        <DateRangeControl preset={preset} onPresetChange={params.setPreset} />
        <CompareControl value={compareWith} onChange={params.setCompareWith} />
        {/* PageActions empurra o último filho para o fim; aqui não há exportar para ocupar esse lugar. */}
        <Box aria-hidden />
      </PageActions>

      <Stack gap={6}>
        <Stack gap={2}>
          <Text textStyle="bodySm" color="muted">{t("reports.usageSupporting")}</Text>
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

        {/* Os endpoints de uso não têm filtro de cliente, então um ?client= solto não aparece nem é enviado. */}
        <FilterChips
          filters={{ ...filters, client: "" }}
          brands={allBrands}
          partners={partners}
          onRemove={(key) => params.setFilter(key, "")}
        />

        {summary.error ? (
          <ErrorState message={errorMessage(summary.error)} onRetry={refetchAll} />
        ) : !data ? (
          <LoadingState rows={3} columns={["1fr", "1fr", "1fr"]} />
        ) : (
          <>
            <Stack gap={2}>
              <ScorecardGrid>
                <ScoreCard
                  label={t("reports.usageCardActiveCodes")}
                  value={formatCount(data.totals.active_codes, locale)}
                  current={data.totals.active_codes}
                  previous={data.compare_totals.active_codes}
                  metric="active_codes"
                  active={metric === "active_codes"}
                  onSelect={setMetric}
                />
                <ScoreCard
                  label={t("reports.usageCardDevices")}
                  value={data.totals.active_devices === null ? "—" : formatCount(data.totals.active_devices, locale)}
                  hint={data.totals.active_devices === null ? devicesHint : undefined}
                  current={data.totals.active_devices}
                  previous={data.compare_totals.active_devices}
                  metric={devicesAvailable ? "active_devices" : undefined}
                  active={metric === "active_devices"}
                  onSelect={setMetric}
                />
                <ScoreCard
                  label={t("reports.usageCardDays")}
                  value={formatCount(data.totals.days_of_use, locale)}
                  current={data.totals.days_of_use}
                  previous={data.compare_totals.days_of_use}
                  metric="days_of_use"
                  active={metric === "days_of_use"}
                  onSelect={setMetric}
                />
                <ScoreCard
                  label={t("reports.usageCardPdfs")}
                  value={formatCount(data.totals.pdfs_sent, locale)}
                  current={data.totals.pdfs_sent}
                  previous={data.compare_totals.pdfs_sent}
                  to={negotiationsLink(search)}
                />
                <ScoreCard
                  label={t("reports.usageCardSummaries")}
                  value={formatCount(data.totals.summaries_sent, locale)}
                  current={data.totals.summaries_sent}
                  previous={data.compare_totals.summaries_sent}
                  to={negotiationsLink(search)}
                />
              </ScorecardGrid>
              {data.rollup && <Text role="note" textStyle="bodySm" color="muted">{t("reports.usageRollupNote")}</Text>}
            </Stack>

            <Box bg="surface" border="1px solid" borderColor="border" borderRadius="surface" px={4} py={4}>
              <Text as="h2" textStyle="cardTitle" color="text" mb={3}>
                {t("reports.chartTitle", {
                  metric: metricLabels[metric],
                  granularity: t(data.granularity === "month" ? "reports.chartMonth" : "reports.chartDay"),
                })}
              </Text>
              <ColumnChart
                series={toChart(data.series)}
                compareSeries={metric === "active_devices" && !compareHasDevices ? [] : toChart(data.compare_series ?? [])}
                granularity={data.granularity}
                metric={metric}
                metricLabel={metricLabels[metric]}
                formatValue={(v) => formatCount(v, locale)}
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
                    onValueChange={(next) => next && setDimension(next as UsageDimension)}
                  />
                </Box>
              </Flex>
              {breakdown.error ? (
                <ErrorState message={errorMessage(breakdown.error)} onRetry={() => void breakdown.refetch()} />
              ) : !breakdown.data ? (
                <LoadingState rows={4} columns={["1fr", "96px", "96px"]} />
              ) : (
                <>
                  <UsageBreakdownTable
                    rows={breakdown.data.rows}
                    dimension={dimension}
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

            {inactive.error ? (
              <ErrorState message={errorMessage(inactive.error)} onRetry={() => void inactive.refetch()} />
            ) : inactive.data ? (
              <InactiveCodesTable rows={inactive.data.rows} />
            ) : (
              <LoadingState rows={3} columns={["1fr", "1fr", "96px"]} />
            )}
          </>
        )}
      </Stack>
    </Box>
  );
}
