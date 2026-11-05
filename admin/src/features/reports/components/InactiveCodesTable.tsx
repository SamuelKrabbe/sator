import { Box, Stack, Table, Text } from "@chakra-ui/react";
import { useState } from "react";
import { TablePagination } from "@/components/common";
import { useLanguage } from "@/i18n";
import type { InactiveCode } from "../types/usage";
import { formatDate } from "../utils/format";

const PAGE_SIZE = 25;

export interface InactiveCodesTableProps {
  rows: InactiveCode[];
}

/** A API responde a lista inteira de uma vez, então a paginação é aqui. O admin não tem página
    de registro para um código (/codes é lista), então a linha é texto, não link. */
export function InactiveCodesTable({ rows }: InactiveCodesTableProps) {
  const { t, locale } = useLanguage();
  const [requested, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  // A lista pode encolher sob um filtro, deixando a página guardada depois do fim.
  const page = Math.min(requested, totalPages);
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <Stack gap={3}>
      <Stack gap={1}>
        <Text as="h2" textStyle="sectionTitle" color="text">{t("reports.usageInactiveTitle")}</Text>
        <Text textStyle="bodySm" color="muted">{t("reports.usageInactiveDescription")}</Text>
      </Stack>
      {rows.length === 0 ? (
        <Text textStyle="body" color="muted">{t("reports.usageInactiveEmpty")}</Text>
      ) : (
        <>
          <Box overflowX="auto" border="1px solid" borderColor="border" borderRadius="surface" bg="surface" tabIndex={0} role="region" aria-label={t("reports.usageInactiveTitle")}>
            <Table.Root size="sm">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeader textStyle="label" color="muted">{t("reports.dimCode")}</Table.ColumnHeader>
                  <Table.ColumnHeader textStyle="label" color="muted">{t("reports.dimPartner")}</Table.ColumnHeader>
                  <Table.ColumnHeader textStyle="label" color="muted">{t("reports.dimBrand")}</Table.ColumnHeader>
                  <Table.ColumnHeader textStyle="label" color="muted" textAlign="end">{t("reports.colLastSeen")}</Table.ColumnHeader>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {visible.map((row) => (
                  <Table.Row key={row.id} bg="surface">
                    <Table.Cell textStyle="body" color="text">{row.code}</Table.Cell>
                    <Table.Cell textStyle="body">{row.partner_name}</Table.Cell>
                    <Table.Cell textStyle="body">{row.brand_name}</Table.Cell>
                    <Table.Cell textStyle="body" color="muted" textAlign="end">
                      {row.last_seen ? formatDate(row.last_seen, locale) : t("reports.usageNeverSeen")}
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </Box>
          <TablePagination page={page} totalPages={totalPages} totalRecords={rows.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </>
      )}
    </Stack>
  );
}
