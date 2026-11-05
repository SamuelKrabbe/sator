import { Box, Flex, Grid, HStack, Input, Stack, Text, chakra } from "@chakra-ui/react";
import { useId, useState } from "react";
import { MdCheck } from "react-icons/md";
import { type NumericRange } from "@/features/cultivars";
import { useLanguage } from "@/i18n";
import { APP_LOCALE } from "@/i18n/locale";
import { toDisplayFormat, toInternationalFormat } from "@/utils";

export function DetailCard({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
    return (
        <Box as="section" aria-label={title} bg="surface" border="1px solid" borderColor="border" borderRadius="surface">
            <Flex align="center" justify="space-between" gap={2} ps={4} pe={2} pt={2} minH="48px">
                <Text as="h3" textStyle="cardTitle" color="text">{title}</Text>
                {aside}
            </Flex>
            <Box px={4} pb={2}>{children}</Box>
        </Box>
    );
}

const ROW_COLUMNS = { base: "minmax(0, 1fr)", md: "minmax(0, 44%) minmax(0, 1fr)" };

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

/** Uma cor só de propósito: exigência alta não é "boa" como tolerância alta, então vermelho a
    verde enganaria em metade das linhas. */
export function ScaleRow({ label, value, stepLabel }: { label: string; value: number | null | undefined; stepLabel: string | null }) {
    return (
        <Grid
            templateColumns={{ base: "minmax(0, 1fr) auto", md: "minmax(0, 44%) minmax(0, 1fr) auto" }}
            columnGap={3}
            rowGap={2}
            py={3}
            alignItems="center"
            _notFirst={{ borderTop: "1px solid", borderColor: "border" }}
        >
            <Text textStyle="body" color="muted">{label}</Text>
            <HStack gap={1} gridColumn={{ base: "1 / -1", md: "auto" }} gridRow={{ base: 2, md: "auto" }} aria-hidden="true">
                {[1, 2, 3, 4, 5].map((step) => (
                    <Box key={step} flex="1" h="6px" borderRadius="full" bg={value != null && step <= value ? "primary" : "border"} />
                ))}
            </HStack>
            {/* Uma coluna fixa alinha as barras no card seja qual for a palavra final de cada linha; abaixo
                 de md as barras vão para linha própria, e em texto grande a coluna espremia o rótulo. */}
            <Text textStyle="body" color={stepLabel ? "text" : "outline"} textAlign="end" minW={{ md: 24 }}>{stepLabel ?? "—"}</Text>
        </Grid>
    );
}

// De onde veio um valor, ou por que um campo tem erro: uma linha sob o controle.
function FieldNote({ id, error, note }: { id: string; error?: string | null; note?: string | null }) {
    if (error) return <Text id={id} textStyle="bodySm" color="danger">{error}</Text>;
    if (note) return <Text id={id} textStyle="bodySm" color="primary">{note}</Text>;
    return null;
}

export function SegmentedChoice<T extends string | number>({ label, options, value, onChange, note }: {
    label: string;
    options: { value: T; label: string }[];
    value: T | null;
    onChange: (v: T | null) => void;
    note?: string | null;
}) {
    const labelId = useId();
    const noteId = useId();
    return (
        <Stack gap={1}>
            <Text id={labelId} textStyle="label" color="muted">{label}</Text>
            <Flex
                role="group"
                aria-labelledby={labelId}
                aria-describedby={note ? noteId : undefined}
                border="1px solid"
                borderColor="outline"
                borderRadius="full"
                overflow="hidden"
            >
                {options.map((o) => {
                    const selected = o.value === value;
                    return (
                        <chakra.button
                            key={o.value}
                            type="button"
                            aria-pressed={selected}
                            // Tocar de novo o degrau selecionado o limpa: todo campo é opcional.
                            onClick={() => onChange(selected ? null : o.value)}
                            flex="1"
                            minW={0}
                            minH={{ base: 12, md: 10 }}
                            px={2}
                            py={1}
                            display="flex"
                            alignItems="center"
                            justifyContent="center"
                            gap={1}
                            textStyle="label"
                            textAlign="center"
                            color={selected ? "onSecondaryContainer" : "text"}
                            bg={selected ? "secondaryContainer" : "transparent"}
                            cursor="pointer"
                            _notFirst={{ borderInlineStart: "1px solid", borderColor: "outline" }}
                            _hover={{ bg: selected ? "secondaryContainer" : "border" }}
                            _focusVisible={{ outline: "2px solid", outlineColor: "primary", outlineOffset: "-2px" }}
                        >
                            {/* Uma quebra após a barra deixa "Média/baixa" quebrar no celular em vez de transbordar. */}
                            {String(o.label).replace("/", "/\u200b")}
                        </chakra.button>
                    );
                })}
            </Flex>
            <FieldNote id={noteId} note={note} />
        </Stack>
    );
}

export function ChipGroup<T extends string>({ label, options, value, onChange, note }: {
    label: string;
    options: { value: T; label: string }[];
    value: T[];
    onChange: (v: T[]) => void;
    note?: string | null;
}) {
    const labelId = useId();
    const noteId = useId();
    return (
        <Stack gap={1}>
            <Text id={labelId} textStyle="label" color="muted">{label}</Text>
            <Flex role="group" aria-labelledby={labelId} aria-describedby={note ? noteId : undefined} wrap="wrap" gap={2}>
                {options.map((o) => {
                    const selected = value.includes(o.value);
                    return (
                        <chakra.button
                            key={o.value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => onChange(selected ? value.filter((v) => v !== o.value) : [...value, o.value])}
                            display="inline-flex"
                            alignItems="center"
                            gap={2}
                            minH={{ base: 12, md: 8 }}
                            ps={selected ? 2 : 3}
                            pe={3}
                            textStyle="label"
                            borderRadius="control"
                            border="1px solid"
                            borderColor={selected ? "secondaryContainer" : "outline"}
                            bg={selected ? "secondaryContainer" : "transparent"}
                            color={selected ? "onSecondaryContainer" : "text"}
                            cursor="pointer"
                            _hover={{ bg: selected ? "secondaryContainer" : "border" }}
                            _focusVisible={{ outline: "2px solid", outlineColor: "primary", outlineOffset: "2px" }}
                        >
                            {selected && <MdCheck aria-hidden="true" />}
                            {o.label}
                        </chakra.button>
                    );
                })}
            </Flex>
            <FieldNote id={noteId} note={note} />
        </Stack>
    );
}

export function RangeInput({ label, value, unit, hint, error, note, onChange, onBlur }: {
    label: string;
    value: NumericRange;
    unit: string;
    hint?: string;
    error?: string | null;
    note?: string | null;
    onChange: (v: NumericRange) => void;
    onBlur?: () => void;
}) {
    const { t } = useLanguage();
    const labelId = useId();
    const noteId = useId();
    const hintId = useId();
    // O texto exibido fica local: o formulário guarda o formato internacional que a API aceita, e
    // reformatar a cada tecla comeria uma vírgula digitada.
    const shown = (v: string | null) => (v != null ? toDisplayFormat(v, APP_LOCALE, 0, 3) : "");
    const [lower, setLower] = useState(() => shown(value.lower));
    const [upper, setUpper] = useState(() => shown(value.upper));
    // Um preenchimento do Pasto Certo troca o valor de fora; acompanhe.
    const [synced, setSynced] = useState(value);
    if (synced !== value) {
        setSynced(value);
        if (toInternationalFormat(lower) !== (value.lower ?? "")) setLower(shown(value.lower));
        if (toInternationalFormat(upper) !== (value.upper ?? "")) setUpper(shown(value.upper));
    }

    const change = (side: "lower" | "upper", raw: string) => {
        (side === "lower" ? setLower : setUpper)(raw);
        onChange({ ...value, [side]: toInternationalFormat(raw) || null });
    };
    const describedBy = [hint && hintId, (error || note) && noteId].filter(Boolean).join(" ") || undefined;
    const input = (side: "lower" | "upper", text: string, placeholder: string) => (
        <Input
            size="sm"
            borderRadius="control"
            inputMode="decimal"
            value={text}
            aria-label={`${label}, ${placeholder}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            placeholder={placeholder}
            onChange={(e) => change(side, e.target.value)}
        />
    );

    return (
        // Julgado quando o foco sai do par: ir do mínimo ao máximo ainda é digitação, e um máximo
        // incompleto pareceria faixa invertida.
        <Stack
            gap={1}
            role="group"
            aria-labelledby={labelId}
            onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onBlur?.();
            }}
        >
            <Text id={labelId} textStyle="label" color="muted">{label}</Text>
            <HStack gap={2}>
                {input("lower", lower, t('cultivarsDetails.minPlaceholder'))}
                <Text textStyle="body" color="muted" flexShrink={0}>{t('cultivarPage.rangeTo')}</Text>
                {input("upper", upper, t('cultivarsDetails.maxPlaceholder'))}
                <Text textStyle="body" color="muted" flexShrink={0} minW={{ md: 24 }}>{unit}</Text>
            </HStack>
            {hint && <Text id={hintId} textStyle="bodySm" color="muted">{hint}</Text>}
            <FieldNote id={noteId} error={error} note={note} />
        </Stack>
    );
}
