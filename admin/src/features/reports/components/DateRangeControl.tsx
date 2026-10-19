import { Box, Field, Input, Stack } from "@chakra-ui/react";
import { MdDateRange } from "react-icons/md";
import { AppSelect, HeaderActionOverlay } from "@/components/ui";
import { type DictKey, useLanguage } from "@/i18n";
import type { RangePreset } from "../types/report";

const PRESET_KEYS: Record<RangePreset, DictKey> = {
  thisMonth: "reports.presetThisMonth",
  lastMonth: "reports.presetLastMonth",
  thisYear: "reports.presetThisYear",
  last12Months: "reports.presetLast12Months",
  custom: "reports.presetCustom",
};

const PRESETS = Object.keys(PRESET_KEYS) as RangePreset[];

export interface DateRangeControlProps {
  preset: RangePreset;
  onPresetChange: (preset: RangePreset) => void;
}

export function DateRangeControl({ preset, onPresetChange }: DateRangeControlProps) {
  const { t } = useLanguage();
  return (
    <HeaderActionOverlay icon={<MdDateRange />} label={t("reports.rangeLabel")} closeLabel={t("common.close")}>
      <Box minW={{ md: "200px" }} w={{ base: "full", md: "auto" }}>
        <AppSelect
          value={preset}
          label={t("reports.rangeLabel")}
          placeholder={t("reports.rangeLabel")}
          options={PRESETS.map((p) => ({ value: p, label: t(PRESET_KEYS[p]) }))}
          onValueChange={(value) => value && onPresetChange(value as RangePreset)}
        />
      </Box>
    </HeaderActionOverlay>
  );
}

export interface CustomRangeFieldsProps {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
}

// In the page body, not the header: two date inputs do not fit the 52px phone bar.
export function CustomRangeFields({ from, to, onChange }: CustomRangeFieldsProps) {
  const { t } = useLanguage();
  const field = (label: string, value: string, set: (next: string) => void, bound: { min?: string; max?: string }) => (
    <Field.Root w={{ base: "full", sm: "200px" }}>
      <Field.Label textStyle="label" color="muted">{label}</Field.Label>
      <Input
        type="date"
        value={value}
        {...bound}
        h="40px"
        borderColor="border"
        borderRadius="control"
        bg="surface"
        textStyle="body"
        onChange={(e) => e.target.value && set(e.target.value)}
      />
    </Field.Root>
  );
  return (
    <Stack direction={{ base: "column", sm: "row" }} gap={3}>
      {field(t("reports.customFrom"), from, (next) => onChange({ from: next, to: next > to ? next : to }), { max: to })}
      {field(t("reports.customTo"), to, (next) => onChange({ from: next < from ? next : from, to: next }), { min: from })}
    </Stack>
  );
}
