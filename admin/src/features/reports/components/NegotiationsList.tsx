import { Box, Table, Text, chakra } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { TablePagination } from "@/components/common";
import { useLanguage } from "@/i18n";
import type { ListRow } from "../types/report";
import { formatCount, formatDate, formatMoney } from "../utils/format";
import { FORMAT_KEYS } from "../utils/labels";

export const LIST_PAGE_SIZE = 25;

export interface NegotiationsListProps {
  rows: ListRow[];
  totalRows: number;
  page: number;
  onPageChange: (page: number) => void;
}

const RowLink = chakra(Link);

export function NegotiationsList({ rows, totalRows, page, onPageChange }: NegotiationsListProps) {
  const { t, locale } = useLanguage();
  return (
    <Box>
      <Text as="h2" textStyle="sectionTitle" color="text" mb={3}>{t("reports.listTitle")}</Text>
      <Box overflowX="auto" border="1px solid" borderColor="border" borderRadius="surface" bg="surface" tabIndex={0} role="region" aria-label={t("reports.listTitle")}>
        <Table.Root size="sm" minW="880px">
          <Table.Header>
            <Table.Row>
              {(["colDate", "colClient", "colFarm", "colCultivars", "colSeller", "colCity"] as const).map((key) => (
                <Table.ColumnHeader key={key} textStyle="label" color="muted">{t(`reports.${key}`)}</Table.ColumnHeader>
              ))}
              <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colListVolume")}</Table.ColumnHeader>
              <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colListValue")}</Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {rows.map((row) => {
              const client = row.client_name || t("reports.unnamed");
              return (
                <Table.Row key={row.id} bg="surface">
                  <Table.Cell textStyle="body" whiteSpace="nowrap">{formatDate(row.delivered_at, locale)}</Table.Cell>
                  <Table.Cell textStyle="body">
                    <RowLink
                      to={`/reports/negotiations/${row.id}`}
                      color="primary"
                      _hover={{ textDecoration: "underline" }}
                      aria-label={t("reports.openNegotiation", { name: client })}
                    >
                      {client}
                    </RowLink>
                  </Table.Cell>
                  <Table.Cell textStyle="body">{row.farm_name || "—"}</Table.Cell>
                  <Table.Cell textStyle="body">
                    {row.cultivar_names.join(", ")}
                    <Text as="span" display="block" textStyle="bodySm" color="muted">
                      {t(FORMAT_KEYS[row.format])} · {t(row.kind === "comparison" ? "reports.kindComparison" : "reports.kindCalculation")}
                      {row.sends > 1 && ` · ${t("reports.sendsCount", { count: row.sends })}`}
                    </Text>
                  </Table.Cell>
                  <Table.Cell textStyle="body">
                    {row.partner_name}
                    <Text as="span" display="block" textStyle="bodySm" color="muted">
                      {[row.brand_name, row.code].filter(Boolean).join(" · ")}
                    </Text>
                  </Table.Cell>
                  <Table.Cell textStyle="body">{row.city ? `${row.city}/${row.state}` : row.state || "—"}</Table.Cell>
                  <Table.Cell textStyle="body" textAlign="end">{formatCount(row.volume_kg, locale)}</Table.Cell>
                  <Table.Cell textStyle="body" textAlign="end" whiteSpace="nowrap">{formatMoney(row.value, row.currency, locale)}</Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </Table.Root>
      </Box>
      <TablePagination
        page={page}
        totalPages={Math.max(1, Math.ceil(totalRows / LIST_PAGE_SIZE))}
        totalRecords={totalRows}
        pageSize={LIST_PAGE_SIZE}
        onPageChange={onPageChange}
      />
    </Box>
  );
}
