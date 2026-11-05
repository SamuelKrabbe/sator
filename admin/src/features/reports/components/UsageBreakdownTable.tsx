import { Box, Table, Text, chakra } from "@chakra-ui/react";
import { useLanguage } from "@/i18n";
import { deviceTypeLabel } from "@/utils/deviceType";
import type { UsageBreakdownRow, UsageDimension } from "../types/usage";
import { formatCount, formatDate } from "../utils/format";
import { USAGE_DIMENSION_KEYS } from "../utils/labels";
import { DeltaText } from "./DeltaText";

export interface UsageBreakdownTableProps {
  rows: UsageBreakdownRow[];
  dimension: UsageDimension;
  /** Chamado com a chave da linha quando o nome dela é ativado. */
  onRowClick?: (key: string) => void;
  isRowClickable?: (row: UsageBreakdownRow) => boolean;
}

/** Mesmo formato de BreakdownTable, cujas colunas são as métricas de negociação. */
export function UsageBreakdownTable({ rows, dimension, onRowClick, isRowClickable }: UsageBreakdownTableProps) {
  const { t, locale } = useLanguage();
  // Agrupado por código, cada linha é um código ativo.
  const showActiveCodes = dimension !== "code";

  const nameOf = (row: UsageBreakdownRow): string => {
    const base = (dimension === "device_type" ? deviceTypeLabel(row.label, t) : row.label) || t("reports.unknown");
    return dimension === "city" && row.state ? `${base}/${row.state}` : base;
  };

  const devicesCell = (devices: number | null) =>
    devices === null ? (
      <Text as="span" title={t("reports.usageDevicesHint")}>—</Text>
    ) : (
      formatCount(devices, locale)
    );

  return (
    // Scroller próprio: a tabela é mais larga que um celular e não pode empurrar a página.
    <Box overflowX="auto" border="1px solid" borderColor="border" borderRadius="surface" bg="surface" tabIndex={0} role="region" aria-label={t("reports.breakdownTitle")}>
      <Table.Root size="sm" minW="560px">
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeader textStyle="label" color="muted">{t(USAGE_DIMENSION_KEYS[dimension])}</Table.ColumnHeader>
            {showActiveCodes && <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colActiveCodes")}</Table.ColumnHeader>}
            <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colDevices")}</Table.ColumnHeader>
            <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colDaysOfUse")}</Table.ColumnHeader>
            <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colChange")}</Table.ColumnHeader>
            <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colLastSeen")}</Table.ColumnHeader>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {rows.length === 0 && (
            <Table.Row bg="surface">
              <Table.Cell colSpan={showActiveCodes ? 6 : 5} textStyle="body" color="muted">{t("reports.usageEmpty")}</Table.Cell>
            </Table.Row>
          )}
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
                {showActiveCodes && <Table.Cell textStyle="body" textAlign="end">{formatCount(row.active_codes, locale)}</Table.Cell>}
                <Table.Cell textStyle="body" textAlign="end">{devicesCell(row.devices)}</Table.Cell>
                <Table.Cell textStyle="body" textAlign="end">{formatCount(row.days_of_use, locale)}</Table.Cell>
                <Table.Cell textAlign="end">
                  {row.compare ? (
                    <DeltaText current={row.days_of_use} previous={row.compare.days_of_use} />
                  ) : (
                    <Text as="span" textStyle="bodySm" color="muted" aria-label={t("reports.usageNoCompareLabel")}>—</Text>
                  )}
                </Table.Cell>
                <Table.Cell textAlign="end">
                  <Text as="span" textStyle="body" color="muted">{row.last_seen ? formatDate(row.last_seen, locale) : "—"}</Text>
                </Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      </Table.Root>
    </Box>
  );
}
