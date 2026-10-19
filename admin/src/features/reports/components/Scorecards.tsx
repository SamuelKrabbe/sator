import { Grid, Text, chakra } from "@chakra-ui/react";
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

interface CardProps {
  label: string;
  value: string;
  current: number;
  previous: number;
  metric?: Metric;
  active?: boolean;
  onSelect?: (metric: Metric) => void;
}

function Card({ label, value, current, previous, metric, active, onSelect }: CardProps) {
  const selectable = !!metric && !!onSelect;
  const Tag = selectable ? chakra.button : chakra.div;
  return (
    <Tag
      type={selectable ? "button" : undefined}
      aria-pressed={selectable ? !!active : undefined}
      textAlign="start"
      bg={active ? "primaryContainer" : "surfaceContainer.low"}
      color={active ? "onPrimaryContainer" : "text"}
      border="1px solid"
      borderColor={active ? "primary" : "border"}
      borderRadius="surface"
      px={4}
      py={3}
      minW={0}
      _hover={selectable ? { bg: "primaryContainer" } : undefined}
      onClick={selectable ? () => onSelect(metric) : undefined}
    >
      <Text textStyle="label" color={active ? "onPrimaryContainer" : "muted"}>{label}</Text>
      <Text textStyle="metric">{value}</Text>
      <DeltaText current={current} previous={previous} />
    </Tag>
  );
}

export function Scorecards({ totals, compareTotals, metric, onMetricChange, showClients = true }: ScorecardsProps) {
  const { t, locale } = useLanguage();
  // US$ gets its own card only when there is something in it: the two never mix.
  const showUsd = totals.value_usd > 0 || compareTotals.value_usd > 0;
  const metrics: Metric[] = showUsd ? ["count", "volume_kg", "value_brl", "value_usd"] : ["count", "volume_kg", "value_brl"];

  return (
    <Grid
      role="group"
      aria-label={t("reports.cardsLabel")}
      templateColumns={{ base: "repeat(2, minmax(0, 1fr))", lg: "repeat(auto-fit, minmax(160px, 1fr))" }}
      gap={3}
    >
      {metrics.map((m) => (
        <Card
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
        <Card
          label={t("reports.cardClients")}
          value={formatCount(totals.clients, locale)}
          current={totals.clients}
          previous={compareTotals.clients ?? 0}
        />
      )}
      <Card
        label={t("reports.cardNoArea")}
        value={formatCount(totals.no_area, locale)}
        current={totals.no_area}
        previous={compareTotals.no_area}
      />
    </Grid>
  );
}
