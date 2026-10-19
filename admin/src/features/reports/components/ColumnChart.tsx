import { useEffect, useRef, useState } from "react";
import { Box, Flex, Text, chakra } from "@chakra-ui/react";
import { useLanguage } from "@/i18n";
import type { Granularity } from "../types/report";
import { formatBucket } from "../utils/format";

const HEIGHT = 220;
const PAD = { top: 16, right: 8, bottom: 28, left: 32 } as const;
const FALLBACK_WIDTH = 640;
const TICK_COUNT = 4;
const LABEL_SPACE = 44;

const Svg = chakra("svg");
const Rect = chakra("rect");
const Line = chakra("line");
const SvgText = chakra("text");
const Path = chakra("path");
const Group = chakra("g");

// Any series with a date and a numeric field per metric: negotiations and usage both draw here.
export type ChartBucket<K extends string> = { date: string } & Record<K, number>;

export interface ColumnChartProps<K extends string> {
  series: ChartBucket<K>[];
  compareSeries: ChartBucket<K>[];
  granularity: Granularity;
  metric: K;
  formatValue: (value: number) => string;
  /** The metric's name, for the accessible label and the legend. */
  metricLabel: string;
}

function niceCeil(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 1, step: 1 / TICK_COUNT };
  const raw = max / TICK_COUNT;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const unit = [1, 2, 2.5, 5, 10].find((m) => m * pow >= raw) ?? 10;
  const step = unit * pow;
  return { top: step * TICK_COUNT, step };
}

function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- measuring the DOM after mount
    setWidth(el.clientWidth || FALLBACK_WIDTH);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth || FALLBACK_WIDTH));
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

export function ColumnChart<K extends string>({ series, compareSeries, granularity, metric, formatValue, metricLabel }: ColumnChartProps<K>) {
  const { t, locale } = useLanguage();
  const wrapRef = useRef<HTMLDivElement>(null);
  const width = useWidth(wrapRef);
  const [active, setActive] = useState<number | null>(null);

  const n = series.length;
  const plotW = Math.max(width - PAD.left - PAD.right, 1);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = n > 0 ? plotW / n : plotW;
  const barW = Math.min(Math.max(slot * 0.68, 2), 40);

  const values = series.map((b) => b[metric]);
  const compareValues = compareSeries.slice(0, n).map((b) => b[metric]);
  const { top, step } = niceCeil(Math.max(0, ...values, ...compareValues));
  const yOf = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const centerOf = (i: number) => PAD.left + i * slot + slot / 2;

  const axis = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  const labelEvery = Math.max(1, Math.ceil(LABEL_SPACE / slot));
  const granularityLabel = t(granularity === "month" ? "reports.chartMonth" : "reports.chartDay");

  const comparePath = compareValues
    .map((v, i) => `${i === 0 ? "M" : "L"}${centerOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`)
    .join(" ");

  const activeBucket = active !== null ? series[active] : null;
  const activeCompare = active !== null ? compareSeries[active] : undefined;
  const tipLeft = active !== null ? Math.min(Math.max(centerOf(active), 90), Math.max(width - 90, 90)) : 0;

  return (
    <Box>
      <Box ref={wrapRef} position="relative" w="full">
        <Svg
          viewBox={`0 0 ${width} ${HEIGHT}`}
          width={width}
          height={HEIGHT}
          display="block"
          maxW="full"
          role="group"
          aria-label={t("reports.chartAria", { metric: metricLabel, granularity: granularityLabel })}
        >
          {Array.from({ length: TICK_COUNT + 1 }, (_, k) => {
            const v = step * k;
            const y = yOf(v);
            return (
              <Group key={k} aria-hidden="true">
                <Line x1={PAD.left} x2={width - PAD.right} y1={y} y2={y} stroke="border" strokeWidth="1" />
                {k > 0 && (
                  <SvgText x={0} y={y - 4} fill="muted" textStyle="label">
                    {axis.format(v)}
                  </SvgText>
                )}
              </Group>
            );
          })}

          {series.map((bucket, i) => {
            const v = bucket[metric];
            const h = v > 0 ? Math.max((v / top) * plotH, 1) : 0;
            const slotX = PAD.left + i * slot;
            const label = t("reports.chartColumn", {
              date: formatBucket(bucket.date, granularity, locale, true),
              value: formatValue(v),
            });
            return (
              <Group
                key={bucket.date}
                tabIndex={0}
                role="img"
                aria-label={label}
                data-testid="chart-column"
                outline="none"
                _focusVisible={{ outline: "2px solid", outlineColor: "primary" }}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive((cur) => (cur === i ? null : cur))}
                onFocus={() => setActive(i)}
                onBlur={() => setActive((cur) => (cur === i ? null : cur))}
              >
                <Rect x={slotX} y={PAD.top} width={slot} height={plotH} fill="transparent" />
                {h > 0 && (
                  <Rect
                    x={slotX + (slot - barW) / 2}
                    y={PAD.top + plotH - h}
                    width={barW}
                    height={h}
                    fill={active === i ? "primaryHover" : "primary"}
                  />
                )}
              </Group>
            );
          })}

          {compareValues.length > 0 && (
            <Path d={comparePath} fill="none" stroke="outline" strokeWidth="2" strokeDasharray="4 3" pointerEvents="none" aria-hidden="true" />
          )}

          {series.map((bucket, i) =>
            i % labelEvery === 0 ? (
              <SvgText
                key={bucket.date}
                x={centerOf(i)}
                y={HEIGHT - PAD.bottom + 16}
                textAnchor="middle"
                fill="muted"
                textStyle="label"
                aria-hidden="true"
              >
                {formatBucket(bucket.date, granularity, locale)}
              </SvgText>
            ) : null,
          )}
        </Svg>

        {activeBucket && (
          <Box
            data-testid="chart-tooltip"
            aria-hidden="true"
            position="absolute"
            top={0}
            style={{ left: tipLeft }}
            transform="translateX(-50%)"
            pointerEvents="none"
            bg="surface"
            border="1px solid"
            borderColor="border"
            borderRadius="control"
            boxShadow="popover"
            px={3}
            py={2}
            zIndex="tooltip"
            whiteSpace="nowrap"
          >
            <Text textStyle="label" color="muted">
              {formatBucket(activeBucket.date, granularity, locale, true)}
            </Text>
            <Text textStyle="body" color="text">
              {formatValue(activeBucket[metric])}
            </Text>
            {activeCompare && (
              <Text textStyle="bodySm" color="muted">
                {t("reports.chartCompareTip", {
                  date: formatBucket(activeCompare.date, granularity, locale, true),
                  value: formatValue(activeCompare[metric]),
                })}
              </Text>
            )}
          </Box>
        )}
      </Box>

      <Flex gap={4} mt={2} flexWrap="wrap" aria-hidden="true">
        <Flex align="center" gap={2} textStyle="bodySm" color="muted">
          <Box w="12px" h="12px" borderRadius="control" bg="primary" />
          {metricLabel}
        </Flex>
        {compareValues.length > 0 && (
          <Flex align="center" gap={2} textStyle="bodySm" color="muted">
            <Box w="12px" h="0" borderTop="2px dashed" borderColor="outline" />
            {t("reports.chartCompareLine")}
          </Flex>
        )}
      </Flex>

      <Box srOnly>
        <table>
          <caption>{t("reports.chartTableCaption")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("reports.chartTableDate")}</th>
              <th scope="col">{metricLabel}</th>
              {compareValues.length > 0 && <th scope="col">{t("reports.chartTableCompare")}</th>}
            </tr>
          </thead>
          <tbody>
            {series.map((bucket, i) => (
              <tr key={bucket.date}>
                <th scope="row">{formatBucket(bucket.date, granularity, locale, true)}</th>
                <td>{formatValue(bucket[metric])}</td>
                {compareValues.length > 0 && (
                  <td>{i < compareSeries.length ? formatValue(compareSeries[i][metric]) : "—"}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Box>
    </Box>
  );
}
