import { Box, Grid, Text, chakra } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { useLanguage } from "@/i18n";
import type { Metric, Totals } from "../types/report";
import { formatCount, formatMetric } from "../utils/format";
import { METRIC_KEYS } from "../utils/labels";
import { DeltaText } from "./DeltaText";

export interface ScorecardsProps {
  totals: Totals;
  compareTotals: Totals;
  metric: Metric;
  onMetricChange: (metric: Metric) => void;
  /** Client counts come from names; the page passes false for anyone but a superuser. */
  showClients?: boolean;
}

export interface ScoreCardProps<K extends string = Metric> {
  label: string;
  value: string;
  /** A null side means there is nothing to compare, so no change is drawn. */
  current: number | null;
  previous: number | null;
  metric?: K;
  active?: boolean;
  onSelect?: (metric: K) => void;
  /** Why the value is a dash; read by hover and by screen readers. */
  hint?: string;
  /** Turns the whole card into a link to another page. */
  to?: string;
}

const CardLink = chakra(RouterLink);

// K lets the usage report select its own metrics through the same card.
export function ScoreCard<K extends string = Metric>({ label, value, current, previous, metric, active, onSelect, hint, to }: ScoreCardProps<K>) {
  const selectable = !!metric && !!onSelect && !to;
  const style = {
    textAlign: "start",
    bg: active ? "primaryContainer" : "surfaceContainer.low",
    color: active ? "onPrimaryContainer" : "text",
    border: "1px solid",
    borderColor: active ? "primary" : "border",
    borderRadius: "surface",
    px: 4,
    py: 3,
    minW: 0,
    _hover: selectable || to ? { bg: "primaryContainer" } : undefined,
  } as const;
  const body = (
    <>
      <Text textStyle="label" color={active ? "onPrimaryContainer" : "muted"}>{label}</Text>
      <Text textStyle="metric" title={hint}>{value}</Text>
      {hint && <Box srOnly>{hint}</Box>}
      {current !== null && previous !== null && <DeltaText current={current} previous={previous} />}
    </>
  );

  if (to) return <CardLink to={to} {...style}>{body}</CardLink>;
  if (selectable) {
    return (
      <chakra.button type="button" aria-pressed={!!active} {...style} onClick={() => onSelect(metric)}>
        {body}
      </chakra.button>
    );
  }
  return <chakra.div {...style}>{body}</chakra.div>;
}

export function ScorecardGrid({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  return (
    <Grid
      role="group"
      aria-label={t("reports.cardsLabel")}
      templateColumns={{ base: "repeat(2, minmax(0, 1fr))", lg: "repeat(auto-fit, minmax(160px, 1fr))" }}
      gap={3}
    >
      {children}
    </Grid>
  );
}

export function Scorecards({ totals, compareTotals, metric, onMetricChange, showClients = true }: ScorecardsProps) {
  const { t, locale } = useLanguage();
  // US$ gets its own card only when there is something in it: the two never mix.
  const showUsd = totals.value_usd > 0 || compareTotals.value_usd > 0;
  const metrics: Metric[] = showUsd ? ["count", "volume_kg", "value_brl", "value_usd"] : ["count", "volume_kg", "value_brl"];

  return (
    <ScorecardGrid>
      {metrics.map((m) => (
        <ScoreCard
          key={m}
          label={t(METRIC_KEYS[m])}
          value={formatMetric(m, totals[m], locale)}
          current={totals[m]}
          previous={compareTotals[m]}
          metric={m}
          active={metric === m}
          onSelect={onMetricChange}
        />
      ))}
      {showClients && totals.clients !== null && (
        <ScoreCard
          label={t("reports.cardClients")}
          value={formatCount(totals.clients, locale)}
          current={totals.clients}
          previous={compareTotals.clients ?? 0}
        />
      )}
      <ScoreCard
        label={t("reports.cardNoArea")}
        value={formatCount(totals.no_area, locale)}
        current={totals.no_area}
        previous={compareTotals.no_area}
      />
    </ScorecardGrid>
  );
}
