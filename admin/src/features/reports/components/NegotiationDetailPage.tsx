import { Box, Button, Flex, Grid, Stack, Text } from "@chakra-ui/react";
import { useCallback, useState } from "react";
import { useParams } from "react-router-dom";
import { ConfirmDialog, ErrorState, LoadingState } from "@/components/common";
import { BackLink } from "@/components/common/recordPage";
import { toaster } from "@/components/ui";
// Caminho direto: o barrel de layout reexporta AccountSurface, que chega às páginas de novo.
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import { useAuth } from "@/features/auth";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import { type DictKey, useLanguage } from "@/i18n";
import { ApiError } from "@/lib/api";
import { anonymizeNegotiation, getNegotiation } from "../api/negotiationReports";
import { useReportResource } from "../hooks/useReportResource";
import type { DetailItem, NegotiationDetail } from "../types/report";
import { formatCalculated, formatCount, formatDateTime, formatMoney } from "../utils/format";
import { DELIVERED_AT_KEYS, DELIVERY_KEYS, FORMAT_KEYS } from "../utils/labels";

// Entrega e chegada diferem quando o vendedor estava offline; passado isto, o local é o da chegada.
const LATE_ARRIVAL_MS = 10 * 60 * 1000;

const CALC_LABELS: Record<string, DictKey> = {
  customPMS: "reports.calcCustomPMS",
  plantationLineSpacing: "reports.calcPlantationLineSpacing",
  purityPoint: "reports.calcPurityPoint",
  viability: "reports.calcViability",
  germination: "reports.calcGermination",
  weightPerHectare: "reports.calcWeightPerHectare",
  pricePerKg: "reports.calcPricePerKg",
  plantTarget: "reports.calcPlantTarget",
  pureAndViableSeedsPerM2: "reports.calcPureAndViableSeedsPerM2",
  pureAndViableSeedsPerLinearM: "reports.calcPureAndViableSeedsPerLinearM",
  establishedPlantsPerM2: "reports.calcEstablishedPlantsPerM2",
  establishedPlantsPerLinearM: "reports.calcEstablishedPlantsPerLinearM",
  investmentPerHectare: "reports.calcInvestmentPerHectare",
  pms: "reports.calcPms",
};

// Já mostrados acima dos inputs: o título do card e o grid de fatos.
const HIDDEN_INPUTS = new Set(["cultivarName", "cultivarStandard", "plantationMethod", "quantityMode"]);

type Fields = [string, unknown][];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// O app envia { form, result }; o resto aparece como inputs em vez de ser descartado.
function splitCalculation(calculation: unknown): { inputs: Fields; results: Fields } {
  if (!isRecord(calculation)) return { inputs: [], results: [] };
  if (isRecord(calculation.form) || isRecord(calculation.result)) {
    return {
      inputs: Object.entries(isRecord(calculation.form) ? calculation.form : {}).filter(([k]) => !HIDDEN_INPUTS.has(k)),
      results: Object.entries(isRecord(calculation.result) ? calculation.result : {}),
    };
  }
  return { inputs: Object.entries(calculation).filter(([k]) => !HIDDEN_INPUTS.has(k)), results: [] };
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Box minW={0}>
      <Text textStyle="label" color="muted">{label}</Text>
      <Text textStyle="body" color="text" overflowWrap="anywhere">{value}</Text>
    </Box>
  );
}

function FactGrid({ children }: { children: React.ReactNode }) {
  return <Grid templateColumns="repeat(auto-fill, minmax(200px, 1fr))" gap={3}>{children}</Grid>;
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <Box bg="surface" border="1px solid" borderColor="border" borderRadius="surface" px={4} py={4}>
      {children}
    </Box>
  );
}

function ItemCard({ item, detail, title }: { item: DetailItem; detail: NegotiationDetail; title: string }) {
  const { t, locale } = useLanguage();
  const { inputs, results } = splitCalculation(item.calculation);

  const text = (value: unknown): string => {
    if (value === null || value === undefined || value === "") return "—";
    if (value === "throw") return t("reports.methodThrow");
    if (value === "inline") return t("reports.methodInline");
    if (value === "weight") return t("reports.modeWeight");
    if (value === "target") return t("reports.modeTarget");
    return String(value);
  };
  const labelOf = (key: string) => (CALC_LABELS[key] ? t(CALC_LABELS[key]) : key);
  const result = (key: string, value: number) => {
    if (key === "investmentPerHectare") return formatMoney(value, detail.currency, locale);
    return formatCalculated(value, locale);
  };
  // NaN é resultado que o método não produz (por metro numa semeadura a lanço), e o PMS repete o
  // informado ou o do padrão: nenhum dos dois aparece.
  const shownResults = results.flatMap(([k, v]): [string, string][] => {
    if (k === "pms") return [];
    const raw = typeof v === "number" || typeof v === "string" ? String(v).trim() : "";
    if (raw === "" || /^-?(NaN|Infinity)$/.test(raw)) return [];
    const n = Number(raw);
    return [[k, Number.isFinite(n) ? result(k, n) : text(v)]];
  });

  return (
    <Panel>
      <Stack gap={4}>
        <Text as="h2" textStyle="cardTitle" color="text">{title}</Text>
        <FactGrid>
          <Fact label={t("reports.itemStandard")} value={item.standard_ref === "other" ? t("reports.standardOther") : item.standard_name || "—"} />
          <Fact label={t("reports.itemMethod")} value={text(item.plantation_method)} />
          <Fact label={t("reports.itemQuantityMode")} value={text(item.quantity_mode)} />
          <Fact label={t("reports.itemArea")} value={item.area_ha === null ? t("reports.noArea") : formatCount(item.area_ha, locale)} />
          <Fact label={t("reports.itemVolume")} value={formatCount(item.volume_kg, locale)} />
          <Fact label={t("reports.itemValue")} value={formatMoney(item.value, detail.currency, locale)} />
        </FactGrid>
        {inputs.length > 0 && (
          <Stack gap={2}>
            <Text textStyle="label" color="muted">{t("reports.calcInputs")}</Text>
            <FactGrid>{inputs.map(([k, v]) => <Fact key={k} label={labelOf(k)} value={text(v)} />)}</FactGrid>
          </Stack>
        )}
        {shownResults.length > 0 && (
          <Stack gap={2}>
            <Text textStyle="label" color="muted">{t("reports.calcResults")}</Text>
            <FactGrid>{shownResults.map(([k, v]) => <Fact key={k} label={labelOf(k)} value={v} />)}</FactGrid>
          </Stack>
        )}
      </Stack>
    </Panel>
  );
}

export function NegotiationDetailPage() {
  usePageHeader("pageTitles.negotiation", "/reports/negotiations");
  const { t, locale } = useLanguage();
  const { userIsSuperuser } = useAuth();
  const { id = "" } = useParams();
  const { data, isLoading, error, refetch } = useReportResource(useCallback(() => getNegotiation(id), [id]));
  const [anonymizeOpen, setAnonymizeOpen] = useState(false);
  const [isAnonymizing, setIsAnonymizing] = useState(false);

  useEntitySync(SSE_ENTITIES.negotiations, () => void refetch());

  const handleAnonymize = async () => {
    setIsAnonymizing(true);
    try {
      await anonymizeNegotiation(id);
      toaster.create({ title: t("reports.anonymizedToast"), type: "success", duration: 3000, closable: true });
      await refetch();
    } catch {
      toaster.create({ title: t("reports.anonymizeError"), type: "error", duration: 4000, closable: true });
    } finally {
      setIsAnonymizing(false);
      setAnonymizeOpen(false);
    }
  };

  if (error) {
    const missing = error instanceof ApiError && (error.status === 404 || error.code === "negotiation_not_found");
    return <ErrorState message={missing ? t("reports.notFound") : t("reports.loadError")} onRetry={missing ? undefined : () => void refetch()} />;
  }
  if (isLoading && !data) return <LoadingState rows={3} columns={["1fr", "1fr"]} />;
  if (!data) return null;

  const comparison = data.kind === "comparison";
  const late = new Date(data.received_at).getTime() - new Date(data.delivered_at).getTime() > LATE_ARRIVAL_MS;
  // Um envio só dispensa lista: a linha do cabeçalho diz o que aconteceu e quando.
  const resent = data.deliveries.length > 1;
  const first = data.deliveries[0] ?? data;
  const sentLine = resent
    ? t("reports.detailFirstSentAt", { date: formatDateTime(data.delivered_at, locale) })
    : t(DELIVERED_AT_KEYS[first.format][first.delivery], { date: formatDateTime(data.delivered_at, locale) });
  const place = [data.city && `${data.city}/${data.state}`, data.country].filter(Boolean).join(" · ");

  return (
    <Stack gap={6}>
      <BackLink to="/reports/negotiations" label={t("pageTitles.negotiations")} />

      <Panel>
        <Stack gap={4}>
          <Flex justify="space-between" align="flex-start" gap={3} wrap="wrap">
            <Box minW={0}>
              <Text as="h2" textStyle="sectionTitle" color="text" overflowWrap="anywhere">{data.client_name || t("reports.unnamed")}</Text>
              <Text textStyle="body" color="muted">{sentLine}</Text>
              {late && <Text textStyle="bodySm" color="muted">{t("reports.detailReceivedLate", { date: formatDateTime(data.received_at, locale) })}</Text>}
              {data.anonymized_at && <Text textStyle="bodySm" color="muted">{t("reports.anonymizedAt", { date: formatDateTime(data.anonymized_at, locale) })}</Text>}
            </Box>
            {userIsSuperuser && !data.anonymized_at && (
              <Button variant="outline" borderRadius="control" size="sm" color="danger" onClick={() => setAnonymizeOpen(true)}>
                {t("reports.anonymize")}
              </Button>
            )}
          </Flex>
          {/* Larguras naturais, não o grid de itens: uma linha de vendedor é mais larga que uma coluna. */}
          <Flex wrap="wrap" columnGap={8} rowGap={3}>
            <Fact label={t("reports.detailSeller")} value={[data.partner_name, data.brand_name, data.code].filter(Boolean).join(" · ") || "—"} />
            <Fact label={t("reports.detailLocation")} value={place || "—"} />
            <Fact label={t("reports.detailClient")} value={data.client_name || t("reports.unnamed")} />
            <Fact label={t("reports.detailFarm")} value={data.farm_name || "—"} />
            <Fact label={t("reports.detailFormat")} value={t(FORMAT_KEYS[data.format])} />
            <Fact label={t("reports.detailKind")} value={t(comparison ? "reports.kindComparison" : "reports.kindCalculation")} />
          </Flex>
        </Stack>
      </Panel>

      {resent && (
        <Panel>
          <Stack gap={2}>
            <Text as="h2" textStyle="cardTitle" color="text">{t("reports.detailSends")}</Text>
            <Stack as="ul" gap={0} listStyle="none" aria-label={t("reports.detailSends")}>
              {data.deliveries.map((send) => (
                // As colunas do grid de fatos a partir de md, para a data ficar sob o primeiro fato.
                <Grid
                  as="li"
                  key={send.id}
                  templateColumns={{ base: "auto 1fr", md: "repeat(auto-fill, minmax(200px, 1fr))" }}
                  alignItems="baseline"
                  gap={3}
                  py={2}
                  borderTop="1px solid"
                  borderColor="border"
                  _first={{ borderTop: "none" }}
                >
                  <Text textStyle="body" color="muted">{formatDateTime(send.delivered_at, locale)}</Text>
                  <Text textStyle="body" color="text">{t(FORMAT_KEYS[send.format])} · {t(DELIVERY_KEYS[send.delivery])}</Text>
                </Grid>
              ))}
            </Stack>
          </Stack>
        </Panel>
      )}

      {data.items.map((item, index) => (
        <ItemCard
          key={item.position}
          item={item}
          detail={data}
          title={comparison ? `${t(index === 0 ? "reports.itemTitleA" : "reports.itemTitleB")}: ${item.cultivar_name}` : item.cultivar_name}
        />
      ))}

      <ConfirmDialog
        open={anonymizeOpen}
        title={t("reports.anonymizeTitle")}
        description={t("reports.anonymizeDescription")}
        detail={t("reports.anonymizeDetail")}
        confirmLabel={t("reports.anonymize")}
        isLoading={isAnonymizing}
        onConfirm={handleAnonymize}
        onClose={() => setAnonymizeOpen(false)}
      />
    </Stack>
  );
}
