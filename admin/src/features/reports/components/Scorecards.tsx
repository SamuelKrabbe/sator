import { useLayoutEffect, useRef, useState } from "react";
import { Box, Grid, Text, chakra } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { useLanguage } from "@/i18n";
import type { Metric, Totals } from "../types/report";
import { formatCount, formatMetric, formatMetricCompact } from "../utils/format";
import { METRIC_KEYS } from "../utils/labels";
import { DeltaText } from "./DeltaText";

export interface ScorecardsProps {
  totals: Totals;
  compareTotals: Totals;
  metric: Metric;
  onMetricChange: (metric: Metric) => void;
  /** Contagens de clientes vêm de nomes; a página passa false para quem não é superuser. */
  showClients?: boolean;
}

export interface ScoreCardProps<K extends string = Metric> {
  label: string;
  value: string;
  /** Mostrado no lugar de `value` quando `value` é mais largo que o card; `value` segue como nome acessível. */
  compactValue?: string;
  /** Um lado null quer dizer que não há o que comparar, então nenhuma variação é desenhada. */
  current: number | null;
  previous: number | null;
  metric?: K;
  active?: boolean;
  onSelect?: (metric: K) => void;
  /** Por que o valor é um travessão; lido no hover e por leitores de tela. */
  hint?: string;
  /** Torna o card inteiro um link para outra página. */
  to?: string;
}

const CardLink = chakra(RouterLink);

// O encaixe é medido, não preso a breakpoint: os cards auto-fit do lg são mais estreitos que os de um celular.
function MetricValue({ value, compactValue, hint }: { value: string; compactValue?: string; hint?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [compact, setCompact] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !compactValue) return;
    // Medido com o texto completo na tela; a key do pai remonta isto a cada valor novo.
    const natural = el.scrollWidth;
    const measure = () => setCompact(natural > el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [compactValue]);

  const shown = compact && compactValue ? compactValue : value;
  return (
    <>
      <Text ref={ref} textStyle="metric" title={compact ? value : hint} whiteSpace="nowrap" overflow="hidden" textOverflow="ellipsis" aria-hidden={compact || undefined}>
        {shown}
      </Text>
      {compact && <Box srOnly>{value}</Box>}
    </>
  );
}

/** K deixa o relatório de uso escolher as próprias métricas pelo mesmo card. */
export function ScoreCard<K extends string = Metric>({ label, value, compactValue, current, previous, metric, active, onSelect, hint, to }: ScoreCardProps<K>) {
  const selectable = !!metric && !!onSelect && !to;
  const style = {
    textAlign: "start",
    bg: active ? "primaryContainer" : "surfaceContainer.low",
    color: active ? "onPrimaryContainer" : "text",
    border: "1px solid",
    borderColor: active ? "primary" : "border",
    borderRadius: "surface",
    // 3 abaixo de md: "US$ 250 mil" tem 128px e um card de 2 por linha em 360 tem 124 dentro de 4.
    px: { base: 3, md: 4 },
    py: 3,
    minW: 0,
    _hover: selectable || to ? { bg: "primaryContainer" } : undefined,
  } as const;
  const body = (
    <>
      <Text textStyle="label" color={active ? "onPrimaryContainer" : "muted"}>{label}</Text>
      <MetricValue key={value} value={value} compactValue={compactValue} hint={hint} />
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
      gridAutoRows="1fr"
      gap={3}
    >
      {children}
    </Grid>
  );
}

export function Scorecards({ totals, compareTotals, metric, onMetricChange, showClients = true }: ScorecardsProps) {
  const { t, locale } = useLanguage();
  // US$ ganha card próprio só quando há algo nele: as duas moedas nunca se misturam.
  const showUsd = totals.value_usd > 0 || compareTotals.value_usd > 0;
  const metrics: Metric[] = showUsd ? ["count", "volume_kg", "value_brl", "value_usd"] : ["count", "volume_kg", "value_brl"];

  return (
    <ScorecardGrid>
      {metrics.map((m) => (
        <ScoreCard
          key={m}
          label={t(METRIC_KEYS[m])}
          value={formatMetric(m, totals[m], locale)}
          compactValue={formatMetricCompact(m, totals[m], locale)}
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
