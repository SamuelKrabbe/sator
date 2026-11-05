import { Box, Combobox, Portal, createListCollection, useCombobox, type ComboboxRootProviderProps } from "@chakra-ui/react";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { density } from "@/theme/density";
import { filterGroups, splitMatch } from "@/utils/search";
import type { AppSelectGroup, AppSelectOption } from "./AppSelect";

export interface AppComboboxProps extends Pick<ComboboxRootProviderProps, "w" | "minW"> {
    value: string;
    onValueChange: (value: string) => void;
    /** Exclusivo com `options`, que é uma lista plana sem cabeçalhos de grupo. */
    groups?: AppSelectGroup[];
    options?: AppSelectOption[];
    placeholder: string;
    label: string;
    /** Um primeiro item que seleciona o valor vazio, mostrado enquanto nada foi digitado. */
    emptyOptionLabel?: string;
    /** O que a lista diz quando o texto digitado não casa com nada. */
    noMatchText: string;
    disabled?: boolean;
}

// O zag indexa os itens pelo valor, e "" não serve de chave ali.
const EMPTY_VALUE = "__empty__";

/** O gêmeo com digitação do AppSelect: mesmo controle, superfície e estados de item, para os dois
    ficarem lado a lado num formulário. */
export function AppCombobox({ value, onValueChange, groups: groupsProp, options, placeholder, label, emptyOptionLabel, noMatchText, disabled = false, ...rootProps }: AppComboboxProps) {
    // O que o usuário digitou; null mostra o rótulo selecionado e a lista inteira.
    const [typed, setTyped] = useState<string | null>(null);
    const groups = useMemo<AppSelectGroup[]>(() => groupsProp ?? [{ label: "", options: options ?? [] }], [groupsProp, options]);

    const visibleGroups = useMemo(() => (typed?.trim() ? filterGroups(groups, typed) : groups), [groups, typed]);
    const showEmptyOption = !!emptyOptionLabel && !typed?.trim();
    const emptyOption = useMemo<AppSelectOption | null>(
        () => (emptyOptionLabel ? { label: emptyOptionLabel, value: EMPTY_VALUE } : null),
        [emptyOptionLabel],
    );
    const collection = useMemo(() => {
        const items: AppSelectOption[] = visibleGroups.flatMap((group) => group.options);
        return createListCollection({
            items: showEmptyOption && emptyOption ? [emptyOption, ...items] : items,
            isItemDisabled: (item) => !!item.disabled,
            // A opção vazia preenche o input com nada, não com o próprio rótulo.
            itemToString: (item) => (item.value === EMPTY_VALUE ? "" : item.label),
        });
    }, [visibleGroups, showEmptyOption, emptyOption]);
    const selectedLabel = useMemo(
        () => groups.flatMap((group) => group.options).find((option) => option.value === value)?.label ?? "",
        [groups, value],
    );

    const combobox = useCombobox({
        collection,
        value: value ? [value] : emptyOption ? [EMPTY_VALUE] : [],
        defaultInputValue: selectedLabel,
        onInputValueChange: (e) => setTyped(e.reason === "input-change" ? e.inputValue : null),
        onValueChange: (e) => {
            const [picked] = e.value;
            // Esvaziar o input não gera valor; limpar é pela opção vazia.
            if (!picked) return;
            onValueChange(picked === EMPTY_VALUE ? "" : picked);
        },
        onOpenChange: (e) => {
            if (!e.open) setTyped(null);
        },
        positioning: { sameWidth: true, placement: "bottom-start", flip: true, gutter: 4 },
        // O rótulo padrão do toggle do zag é em inglês.
        translations: { triggerLabel: label },
        openOnClick: true,
        allowCustomValue: false,
        disabled,
    });

    // O zag preenche o input a partir da collection após uma escolha, o que o deixa vazio para um
    // valor definido antes de os grupos chegarem.
    const syncInput = useEffectEvent(() => {
        if (typed === null && combobox.inputValue !== selectedLabel) combobox.setInputValue(selectedLabel, "script");
    });
    useEffect(() => {
        syncInput();
    }, [selectedLabel, collection]);

    return (
        <Combobox.RootProvider
            value={combobox}
            // Montada só enquanto aberta: uma lista fechada duplicaria cada opção no DOM.
            lazyMount
            unmountOnExit
            {...rootProps}
        >
            <Combobox.Control>
                <Combobox.Input
                    h={{ base: "48px", md: "40px" }}
                    px={3}
                    borderRadius="control"
                    bg="surface"
                    textStyle="body"
                    // Um FormField já rotula o input; um segundo <label> duplicaria o nome.
                    aria-label={label}
                    placeholder={placeholder}
                />
                <Combobox.IndicatorGroup>
                    <Combobox.Trigger color="muted" />
                </Combobox.IndicatorGroup>
            </Combobox.Control>
            {/* Em portal: dentro de um Dialog (ou de qualquer ancestral overflow:auto) um
                 listbox no lugar é cortado pelo container de rolagem. */}
            <Portal>
                <Combobox.Positioner>
                    <Combobox.Content
                        borderRadius="surface"
                        borderColor="border"
                        boxShadow="popover"
                        bg="surface"
                        // Sem padding no topo: a faixa sticky gruda no scrollport, e padding acima dela é uma fresta
                        // onde as opções roladas reaparecem.
                        pt={0}
                        pb={1}
                        px={1}
                        maxH="min(320px, 50dvh)"
                        overflowY="auto"
                    >
                        <Combobox.Empty textStyle="body" color="muted" px={3} py={3}>
                            {noMatchText}
                        </Combobox.Empty>
                        {showEmptyOption && emptyOption && <AppComboboxItem item={emptyOption} query="" />}
                        {visibleGroups.map((group) => (
                            <Combobox.ItemGroup key={group.label} _notFirst={{ mt: 2 }}>
                                {group.label && <Combobox.ItemGroupLabel
                                    textStyle="label"
                                    color="muted"
                                    bg="surfaceContainer.low"
                                    borderBottomWidth="1px"
                                    borderColor="border"
                                    textTransform="uppercase"
                                    // mx anula o inset do menu para o divisor ir de ponta a ponta.
                                    mx={-1}
                                    px={3}
                                    py={2}
                                    position="sticky"
                                    top={0}
                                    // Itens empilhados explicitamente abaixo para uma opção rolada não aparecer através.
                                    zIndex={2}
                                >
                                    {group.label}
                                </Combobox.ItemGroupLabel>}
                                {group.options.map((item) => (
                                    <AppComboboxItem key={item.value} item={item} query={typed ?? ""} />
                                ))}
                            </Combobox.ItemGroup>
                        ))}
                    </Combobox.Content>
                </Combobox.Positioner>
            </Portal>
        </Combobox.RootProvider>
    );
}

function AppComboboxItem({ item, query }: { item: AppSelectOption; query: string }) {
    return (
        <Combobox.Item
            item={item}
            textStyle="body"
            px={2}
            minH={density.control}
            borderRadius="control"
            color="text"
            position="relative"
            zIndex={0}
            _hover={{ bg: "surfaceContainer.high" }}
            _highlighted={{ bg: "surfaceContainer.high" }}
            _selected={{ bg: "primaryContainer", color: "onPrimaryContainer" }}
        >
            <Combobox.ItemText>
                <MatchedLabel label={item.label} query={query} />
            </Combobox.ItemText>
        </Combobox.Item>
    );
}

function MatchedLabel({ label, query }: { label: string; query: string }) {
    const parts = splitMatch(label, query);
    if (!parts) return <>{label}</>;
    const [before, match, after] = parts;
    return (
        <>
            {before}
            <Box as="mark" bg="transparent" color="primary" fontWeight="semibold">{match}</Box>
            {after}
        </>
    );
}
