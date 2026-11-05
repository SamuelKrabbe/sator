import { Box, Table, Text, chakra } from "@chakra-ui/react";
import { useLanguage } from "@/i18n";
import type { BreakdownRow, Dimension, Metric } from "../types/report";
import { formatCount, formatDate, formatMoney } from "../utils/format";
import { DIMENSION_KEYS } from "../utils/labels";
import { DeltaText } from "./DeltaText";

export interface BreakdownTableProps {
  rows: BreakdownRow[];
  dimension: Dimension;
  /** A métrica que a coluna de variação compara. */
  metric: Metric;
  showUsd: boolean;
  /** Chamado com a chave da linha quando o nome dela é ativado. */
  onRowClick?: (key: string) => void;
  isRowClickable?: (row: BreakdownRow) => boolean;
}

export function BreakdownTable({ rows, dimension, metric, showUsd, onRowClick, isRowClickable }: BreakdownTableProps) {
  const { t, locale } = useLanguage();

  const nameOf = (row: BreakdownRow): string => {
    const base = row.label || (dimension === "client" ? t("reports.unnamed") : t("reports.unknown"));
    return dimension === "city" && row.state ? `${base}/${row.state}` : base;
  };

  return (
    // Scroller próprio: a tabela é mais larga que um celular e não pode empurrar a página.
    <Box overflowX="auto" border="1px solid" borderColor="border" borderRadius="surface" bg="surface" tabIndex={0} role="region" aria-label={t("reports.breakdownTitle")}>
      <Table.Root size="sm" minW="640px">
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeader textStyle="label" color="muted">{t(DIMENSION_KEYS[dimension])}</Table.ColumnHeader>
            <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colNegotiations")}</Table.ColumnHeader>
            <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colVolume")}</Table.ColumnHeader>
            <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colValueBrl")}</Table.ColumnHeader>
            {showUsd && <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colValueUsd")}</Table.ColumnHeader>}
            <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colNoArea")}</Table.ColumnHeader>
            <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colChange")}</Table.ColumnHeader>
            <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colLast")}</Table.ColumnHeader>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {rows.map((row) => {
            const name = nameOf(row);
            const clickable = !!onRowClick && (isRowClickable ? isRowClickable(row) : true);
            return (
              <Table.Row key={`${row.key}|${row.state}`} bg="surface">
                <Table.Cell textStyle="body" color="text">
                  {clickable ? (
                    <chakra.button
                      type="button"
                      textAlign="start"
                      color="primary"
                      textStyle="body"
                      title={t("reports.rowFilter", { name })}
                      _hover={{ textDecoration: "underline" }}
                      onClick={() => onRowClick?.(row.key)}
                    >
                      {name}
                    </chakra.button>
                  ) : (
                    name
                  )}
                </Table.Cell>
                <Table.Cell textStyle="body" textAlign="end">{formatCount(row.count, locale)}</Table.Cell>
                <Table.Cell textStyle="body" textAlign="end">{formatCount(row.volume_kg, locale)}</Table.Cell>
                <Table.Cell textStyle="body" textAlign="end">{formatMoney(row.value_brl, "BRL", locale)}</Table.Cell>
                {showUsd && <Table.Cell textStyle="body" textAlign="end">{formatMoney(row.value_usd, "USD", locale)}</Table.Cell>}
                <Table.Cell textStyle="body" textAlign="end">{formatCount(row.no_area, locale)}</Table.Cell>
                <Table.Cell textAlign="end"><DeltaText current={row[metric]} previous={row.compare[metric]} /></Table.Cell>
                <Table.Cell textAlign="end">
                  <Text as="span" textStyle="body" color="muted">{row.last_at ? formatDate(row.last_at, locale) : "—"}</Text>
                </Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      </Table.Root>
    </Box>
  );
}
