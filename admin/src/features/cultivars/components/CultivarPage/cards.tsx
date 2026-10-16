import { Box, Button, Flex, Grid, HStack, Input, Stack, Text } from "@chakra-ui/react";
import { useState } from "react";
import { type NumericRange } from "@/features/cultivars";
import { isFraction, isRangeInverted } from "./format";
import { useLanguage } from "@/i18n";
import { APP_LOCALE } from "@/i18n/locale";
import { toDisplayFormat, toInternationalFormat } from "@/utils";

interface DetailCardProps {
    title: string;
    isEditing: boolean;
    // Another card is open: one form at a time keeps a save from carrying a
    // second card's half-typed values.
    isLocked: boolean;
    isSaving: boolean;
    canSave: boolean;
    onEdit: () => void;
    onCancel: () => void;
    onSave: () => void;
    form: React.ReactNode;
    children: React.ReactNode;
}

export function DetailCard({
    title, isEditing, isLocked, isSaving, canSave, onEdit, onCancel, onSave, form, children,
}: DetailCardProps) {
    const { t } = useLanguage();
    return (
        <Box
            as="section"
            aria-label={title}
            bg="surface"
            border="1px solid"
            borderColor={isEditing ? "primary" : "border"}
            borderRadius="surface"
        >
            <Flex align="center" justify="space-between" ps={4} pe={2} pt={2} minH="48px">
                <Text as="h3" textStyle="cardTitle" color="text">{title}</Text>
                {!isEditing && (
                    <Button size="sm" variant="ghost" color="primary" textStyle="label" disabled={isLocked} onClick={onEdit}>
                        {t('cultivarsDetails.editButton')}
                    </Button>
                )}
            </Flex>
            {isEditing ? (
                <Stack gap={4} px={4} pt={2} pb={4}>
                    {form}
                    <HStack justify="flex-end" gap={2}>
                        <Button size="sm" variant="ghost" color="muted" onClick={onCancel}>
                            {t('cultivarsDetails.cancelButton')}
                        </Button>
                        <Button
                            size="sm" bg="primary" color="onPrimary" textStyle="label" px={6}
                            _hover={{ bg: "primaryHover" }}
                            loading={isSaving} disabled={!canSave} onClick={onSave}
                        >
                            {t('cultivarsDetails.saveButton')}
                        </Button>
                    </HStack>
                </Stack>
            ) : (
                <Box px={4} pb={2}>{children}</Box>
            )}
        </Box>
    );
}

const ROW_COLUMNS = { base: "1fr", md: "minmax(0, 44%) minmax(0, 1fr)" };

export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <Grid
            templateColumns={ROW_COLUMNS}
            columnGap={3}
            py={3}
            alignItems="baseline"
            _notFirst={{ borderTop: "1px solid", borderColor: "border" }}
        >
            <Text textStyle="body" color="muted">{label}</Text>
            <Box textStyle="body" color="text" fontVariantNumeric="tabular-nums">{children}</Box>
        </Grid>
    );
}

export function Value({ value, unit }: { value: string | null; unit?: string }) {
    if (value == null) return <Text as="span" color="outline">—</Text>;
    return (
        <>
            {value}
            {unit && <Text as="span" color="muted"> {unit}</Text>}
        </>
    );
}

// One hue on purpose: the old red-to-green bars graded every score, and a high
// soil-fertility score means the grass needs richer soil, which is not "good".
export function IndicatorRow({ label, value }: { label: string; value: number | null | undefined }) {
    const pct = value != null ? Math.min(100, Math.max(0, (value / 20) * 100)) : 0;
    return (
        <Grid
            templateColumns={{ base: "1fr auto", md: "minmax(0, 44%) minmax(0, 1fr) 48px" }}
            columnGap={3}
            rowGap={2}
            py={3}
            alignItems="center"
            _notFirst={{ borderTop: "1px solid", borderColor: "border" }}
        >
            <Text textStyle="body" color="muted">{label}</Text>
            <Box
                gridColumn={{ base: "1 / -1", md: "auto" }}
                gridRow={{ base: 2, md: "auto" }}
                h="6px"
                borderRadius="full"
                bg="border"
                overflow="hidden"
                aria-hidden="true"
            >
                <Box h="full" w={`${pct}%`} bg="primary" borderRadius="full" />
            </Box>
            <Text textStyle="body" color={value != null ? "text" : "outline"} textAlign="end" fontVariantNumeric="tabular-nums">
                {value != null ? <>{value}<Text as="span" color="muted">/20</Text></> : "—"}
            </Text>
        </Grid>
    );
}

export function FormField({ label, error, hint, children }: {
    label: string;
    error?: string | null;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <Stack gap={1}>
            <Text textStyle="label" color="text">{label}</Text>
            {children}
            {hint && !error && <Text textStyle="bodySm" color="muted">{hint}</Text>}
            {error && <Text role="alert" textStyle="bodySm" color="danger">{error}</Text>}
        </Stack>
    );
}

export function RangeField({ label, value, unit, onChange }: {
    label: string;
    value: NumericRange;
    unit?: string;
    onChange: (v: NumericRange) => void;
}) {
    const { t } = useLanguage();
    // Display strings stay local: the form holds the international form the API
    // takes, and reformatting on every keystroke would eat a typed comma.
    const [lower, setLower] = useState(value.lower != null ? toDisplayFormat(value.lower, APP_LOCALE, 0, 3) : "");
    const [upper, setUpper] = useState(value.upper != null ? toDisplayFormat(value.upper, APP_LOCALE, 0, 3) : "");

    const change = (side: "lower" | "upper", raw: string) => {
        (side === "lower" ? setLower : setUpper)(raw);
        onChange({ ...value, [side]: toInternationalFormat(raw) || null });
    };

    return (
        <FormField label={label} error={isRangeInverted(value) ? t('cultivarsDetails.rangeInvertedError') : null}>
            <HStack gap={2}>
                <Input size="sm" borderRadius="control" inputMode="decimal" value={lower}
                    aria-label={`${label}, ${t('cultivarsDetails.minPlaceholder')}`}
                    onChange={(e) => change("lower", e.target.value)} />
                <Text textStyle="body" color="muted" flexShrink={0}>{t('cultivarPage.rangeTo')}</Text>
                <Input size="sm" borderRadius="control" inputMode="decimal" value={upper}
                    aria-label={`${label}, ${t('cultivarsDetails.maxPlaceholder')}`}
                    onChange={(e) => change("upper", e.target.value)} />
                {unit && <Text textStyle="body" color="muted" flexShrink={0}>{unit}</Text>}
            </HStack>
        </FormField>
    );
}

export function WholeNumberField({ label, value, unit, max, onChange }: {
    label: string;
    value: number | null;
    unit?: string;
    max?: number;
    onChange: (v: number | null) => void;
}) {
    const { t } = useLanguage();
    return (
        <FormField label={label} error={isFraction(value) ? t('cultivarsDetails.integerRequiredError') : null}>
            <HStack gap={2}>
                <Input size="sm" borderRadius="control" type="number" step={1} min={0} max={max}
                    aria-label={label}
                    value={value ?? ""}
                    onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />
                {unit && <Text textStyle="body" color="muted" flexShrink={0}>{unit}</Text>}
            </HStack>
        </FormField>
    );
}
