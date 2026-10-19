import { HStack, Icon, Text } from "@chakra-ui/react";
import { MdArrowDownward, MdArrowUpward } from "react-icons/md";
import { useLanguage } from "@/i18n";
import { computeDelta, formatPercent } from "../utils/format";

export interface DeltaTextProps {
  current: number;
  previous: number;
}

// Neutral colour on purpose: more or fewer negotiations is not good or bad by itself.
export function DeltaText({ current, previous }: DeltaTextProps) {
  const { t, locale } = useLanguage();
  const delta = computeDelta(current, previous);

  if (delta.kind === "none") {
    return (
      <Text as="span" textStyle="bodySm" color="muted" aria-label={t("reports.deltaNoneLabel")}>
        {t("reports.deltaNone")}
      </Text>
    );
  }
  if (delta.kind === "new") {
    return (
      <Text as="span" textStyle="bodySm" color="muted" aria-label={t("reports.deltaNewLabel")}>
        {t("reports.deltaNew")}
      </Text>
    );
  }
  const text = formatPercent(delta.pct, locale);
  return (
    <HStack as="span" gap={1} display="inline-flex" color="muted" aria-label={t("reports.deltaLabel", { change: text })}>
      {delta.pct !== 0 && <Icon aria-hidden boxSize="icon.sm">{delta.pct > 0 ? <MdArrowUpward /> : <MdArrowDownward />}</Icon>}
      <Text as="span" textStyle="bodySm">{text}</Text>
    </HStack>
  );
}
