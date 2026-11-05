import { Flex, Text } from "@chakra-ui/react";

export interface MetricRowProps {
    label: string;
    value: string;
    unit?: string;
    /** Marca a linha como a resposta. Indicado pelo passo tipográfico, nunca pela cor. */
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
            >
                {value}
                {unit ? ` ${unit}` : ""}
            </Text>
        </Flex>
    );
}
