import { Box, Flex, Text, Input, HStack } from "@chakra-ui/react";
import type { NumericRange } from "@/types";

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Box>
            <Flex align="center" gap={3} mb={4}>
                <Text fontSize="12px" fontWeight="700" textTransform="uppercase" letterSpacing="0.12em" color="pasture.600" whiteSpace="nowrap">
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
            <Text fontSize="12px" color="muted" fontWeight="600" textTransform="uppercase" letterSpacing="0.08em" mb={1.5}>
                {label}
            </Text>
            {children}
        </Box>
    );
}

export function FieldValue({ children }: { children?: React.ReactNode }) {
    return (
        <Text fontSize="sm" color={children ? "text" : "muted"} fontWeight={children ? "500" : "400"}>
            {children ?? "—"}
        </Text>
    );
}

export function RangeDisplay({ range, unit }: { range?: NumericRange | null; unit?: string }) {
    if (!range || (range.lower == null && range.upper == null)) {
        return <Text fontSize="sm" color="muted">—</Text>;
    }
    const u = unit ? ` ${unit}` : "";
    return (
        <Text fontSize="sm" color="text" fontWeight="500">
            {range.lower ?? "?"}{u}
            <Text as="span" color="muted" mx={1.5}>–</Text>
            {range.upper ?? "?"}{u}
        </Text>
    );
}

export function RangeInput({ value, onChange, unit }: {
    value: NumericRange;
    onChange: (v: NumericRange) => void;
    unit?: string;
}) {
    return (
        <HStack gap={2}>
            <Input
                size="sm" borderRadius="md"
                placeholder={`Mín${unit ? ` (${unit})` : ""}`}
                value={value.lower ?? ""}
                onChange={(e) => onChange({ ...value, lower: e.target.value || null })}
            />
            <Text color="muted" fontSize="sm" flexShrink={0}>–</Text>
            <Input
                size="sm" borderRadius="md"
                placeholder={`Máx${unit ? ` (${unit})` : ""}`}
                value={value.upper ?? ""}
                onChange={(e) => onChange({ ...value, upper: e.target.value || null })}
            />
        </HStack>
    );
}

export function IndicatorDisplay({ value, label }: { value?: number | null; label: string }) {
    const val = value ?? 0;
    const pct = (val / 20) * 100;
    const barColor = pct >= 70 ? "pasture.500" : pct >= 40 ? "yellow.400" : "orange.400";

    return (
        <Box>
            <Flex justify="space-between" align="baseline" mb={1.5}>
                <Text fontSize="12px" color="muted" fontWeight="600" textTransform="uppercase" letterSpacing="0.08em">
                    {label}
                </Text>
                <Text fontSize="11px" fontWeight="700" color={value != null ? "text" : "muted"}>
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
    const barColor = pct >= 70 ? "pasture.500" : pct >= 40 ? "yellow.400" : "orange.400";

    return (
        <Box>
            <Flex justify="space-between" align="baseline" mb={1.5}>
                <Text fontSize="12px" color="muted" fontWeight="600" textTransform="uppercase" letterSpacing="0.08em">
                    {label}
                </Text>
                <Text fontSize="11px" fontWeight="700" color={value != null ? "text" : "muted"}>
                    {value != null ? `${value}/20` : "—"}
                </Text>
            </Flex>
            <Box bg="border" borderRadius="full" h="5px" w="full" overflow="hidden" mb={2}>
                <Box bg={barColor} borderRadius="full" h="5px" w={`${pct}%`} transition="width 0.3s ease" />
            </Box>
            <Input
                size="sm" borderRadius="md" type="number" min={0} max={20}
                value={value ?? ""}
                placeholder="0 – 20"
                onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
            />
        </Box>
    );
}
