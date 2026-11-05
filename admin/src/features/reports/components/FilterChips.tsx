import { Button, Flex, HStack, IconButton, Text } from "@chakra-ui/react";
import { MdClose } from "react-icons/md";
import { type DictKey, useLanguage } from "@/i18n";
import type { ReportFilters } from "../types/report";

export interface NamedEntity {
  id: string;
  name: string;
}

export interface FilterChipsProps {
  filters: ReportFilters;
  brands: NamedEntity[];
  partners: NamedEntity[];
  onRemove: (key: keyof ReportFilters) => void;
  /** Presente só para superuser: lista as negociações de um cliente pelo nome. */
  onAnonymizeClient?: () => void;
}

const LABEL: Record<keyof ReportFilters, DictKey> = {
  brandId: "reports.filterBrand",
  partnerId: "reports.filterPartner",
  state: "reports.filterState",
  client: "reports.filterClient",
};

export function FilterChips({ filters, brands, partners, onRemove, onAnonymizeClient }: FilterChipsProps) {
  const { t } = useLanguage();

  const valueOf = (key: keyof ReportFilters): string => {
    const raw = filters[key];
    if (key === "brandId") return brands.find((b) => b.id === raw)?.name ?? t("reports.filterUnknownBrand");
    if (key === "partnerId") return partners.find((p) => p.id === raw)?.name ?? t("reports.filterUnknownPartner");
    return raw;
  };

  const active = (Object.keys(LABEL) as (keyof ReportFilters)[]).filter((key) => filters[key]);
  if (active.length === 0) return null;

  return (
    <Flex role="group" aria-label={t("reports.filtersLabel")} gap={2} flexWrap="wrap" align="center">
      {active.map((key) => {
        const text = `${t(LABEL[key])}: ${valueOf(key)}`;
        return (
          <HStack
            key={key}
            gap={1}
            ps={3}
            bg="secondaryContainer"
            color="onSecondaryContainer"
            borderRadius="control"
            minW={0}
            maxW="full"
          >
            <Text textStyle="label" truncate>{text}</Text>
            <IconButton
              size="xs"
              variant="ghost"
              color="onSecondaryContainer"
              borderRadius="control"
              aria-label={t("reports.removeFilter", { name: text })}
              onClick={() => onRemove(key)}
            >
              <MdClose />
            </IconButton>
          </HStack>
        );
      })}
      {filters.client && onAnonymizeClient && (
        <Button size="xs" variant="ghost" color="danger" borderRadius="control" textStyle="label" onClick={onAnonymizeClient}>
          {t("reports.anonymizeClient")}
        </Button>
      )}
    </Flex>
  );
}
