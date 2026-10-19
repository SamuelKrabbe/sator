import { Box } from "@chakra-ui/react";
import { MdCompareArrows } from "react-icons/md";
import { AppSelect, HeaderActionOverlay } from "@/components/ui";
import { useLanguage } from "@/i18n";
import type { CompareMode } from "../types/report";

export interface CompareControlProps {
  value: CompareMode;
  onChange: (mode: CompareMode) => void;
}

export function CompareControl({ value, onChange }: CompareControlProps) {
  const { t } = useLanguage();
  return (
    <HeaderActionOverlay icon={<MdCompareArrows />} label={t("reports.compareLabel")} closeLabel={t("common.close")}>
      <Box minW={{ md: "260px" }} w={{ base: "full", md: "auto" }}>
        <AppSelect
          value={value}
          label={t("reports.compareLabel")}
          placeholder={t("reports.compareLabel")}
          options={[
            { value: "previous", label: t("reports.comparePrevious") },
            { value: "yearAgo", label: t("reports.compareYearAgo") },
          ]}
          onValueChange={(next) => next && onChange(next as CompareMode)}
        />
      </Box>
    </HeaderActionOverlay>
  );
}
