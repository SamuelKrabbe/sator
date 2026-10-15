import { Box, Flex, Text, Input, HStack } from "@chakra-ui/react";
import { useState } from "react";
import { toDisplayFormat, toInternationalFormat } from "@/utils";
import { APP_LOCALE } from "@/i18n/locale";
import { useLanguage } from "@/i18n";
import { type NumericRange } from "@/features/cultivars";

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Box>
            <Flex align="center" gap={3} mb={4}>
                <Text textStyle="label" textTransform="uppercase" color="primary" whiteSpace="nowrap">
                    {title}
                </Text>
                <Box flex={1} h="1px" bg="border" opacity={0.5} />
            </Flex>
            <Flex direction="column" gap={4}>{children}</Flex>
        </Box>
    );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <Box>
            <Text textStyle="label" color="muted" textTransform="uppercase" mb={2}>
                {label}
            </Text>
            {children}
        </Box>
    );
}

export function FieldValue({ children }: { children?: React.ReactNode }) {
    return (
        <Text textStyle="body" color={children ? "text" : "muted"}>
            {children ?? "—"}
        </Text>
    );
}

export function RangeDisplay({ range, unit }: { range?: NumericRange | null; unit?: string }) {
    if (!range || (range.lower == null && range.upper == null)) {
        return <Text textStyle="body" color="muted">—</Text>;
    }
    const u = unit ? ` ${unit}` : "";
    const fmt = (v: string | null) => v != null ? toDisplayFormat(v, APP_LOCALE, 0, 3) : "?";

    return (
        <Text textStyle="body" color="text">
            {fmt(range.lower)}{u}
            <Text as="span" color="muted" mx={1}>–</Text>
            {fmt(range.upper)}{u}
        </Text>
    );
}

export function RangeInput({ value, onChange, unit }: {
    value: NumericRange;
    onChange: (v: NumericRange) => void;
    unit?: string;
}) {
    const { t } = useLanguage();
    const [lowerDisplay, setLowerDisplay] = useState(value.lower ?? "");
    const [upperDisplay, setUpperDisplay] = useState(value.upper ?? "");

    const handleChange = (
        field: "lower" | "upper",
        raw: string,
        setDisplay: (v: string) => void
    ) => {
        setDisplay(raw);
        const international = toInternationalFormat(raw);
        onChange({ ...value, [field]: international || null });
    };

    return (
        <HStack gap={2}>
            <Input
                size="sm" borderRadius="control"
                placeholder={`${t('cultivarsDetails.minPlaceholder')}${unit ? ` (${unit})` : ""}`}
                value={lowerDisplay}
                onChange={(e) => handleChange("lower", e.target.value, setLowerDisplay)}
            />
            <Text color="muted" textStyle="body" flexShrink={0}>–</Text>
            <Input
                size="sm" borderRadius="control"
                placeholder={`${t('cultivarsDetails.maxPlaceholder')}${unit ? ` (${unit})` : ""}`}
                value={upperDisplay}
                onChange={(e) => handleChange("upper", e.target.value, setUpperDisplay)}
            />
        </HStack>
    );
}

export function IndicatorDisplay({ value, label }: { value?: number | null; label: string }) {
    const val = value ?? 0;
    const pct = (val / 20) * 100;
    const barColor = pct >= 70 ? "success" : pct >= 40 ? "warning" : "danger";

    return (
        <Box>
            <Flex justify="space-between" align="baseline" mb={2}>
                <Text textStyle="label" color="muted" textTransform="uppercase">
                    {label}
                </Text>
                <Text textStyle="label" color={value != null ? "text" : "muted"}>
                    {value != null ? `${val}/20` : "—"}
                </Text>
            </Flex>
            <Box bg="border" borderRadius="full" h="5px" w="full" overflow="hidden">
                <Box bg={barColor} borderRadius="full" h="5px" w={`${pct}%`} transition="width 0.4s ease" />
            </Box>
        </Box>
    );
}

export function IndicatorInput({ label, value, onChange }: {
    label: string;
    value: number | null;
    onChange: (v: number | null) => void;
}) {
    const pct = ((value ?? 0) / 20) * 100;
    const barColor = pct >= 70 ? "success" : pct >= 40 ? "warning" : "danger";

    return (
        <Box>
            <Flex justify="space-between" align="baseline" mb={2}>
                <Text textStyle="label" color="muted" textTransform="uppercase">
                    {label}
                </Text>
                <Text textStyle="label" color={value != null ? "text" : "muted"}>
                    {value != null ? `${value}/20` : "—"}
                </Text>
            </Flex>
            <Box bg="border" borderRadius="full" h="5px" w="full" overflow="hidden" mb={2}>
                <Box bg={barColor} borderRadius="full" h="5px" w={`${pct}%`} transition="width 0.3s ease" />
            </Box>
            <Input
                size="sm" borderRadius="control" type="number" step={1} min={0} max={20}
                value={value ?? ""}
                placeholder="0 – 20"
                onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
            />
        </Box>
    );
}
