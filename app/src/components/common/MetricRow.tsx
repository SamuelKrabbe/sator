import { Flex, Text } from "@chakra-ui/react";

export interface MetricRowProps {
    label: string;
    value: string;
    unit?: string;
    /** Marks the row as the answer. Weight and a rule, never colour alone. */
    emphasis?: boolean;
}

export function MetricRow({ label, value, unit, emphasis }: MetricRowProps) {
    return (
        <Flex align="baseline" justify="space-between" gap={3} py={2}>
            <Text textStyle="label" color="muted">
                {label}
            </Text>
            <Text
                data-emphasis={emphasis ? "true" : undefined}
                textStyle={emphasis ? "metric" : "body"}
                color="text"
                fontVariantNumeric="tabular-nums"
                borderBottom={emphasis ? "2px solid" : undefined}
                borderColor={emphasis ? "primary" : undefined}
            >
                {value}
                {unit ? ` ${unit}` : ""}
            </Text>
        </Flex>
    );
}
