import { Portal, Select, createListCollection, type SelectRootProps } from "@chakra-ui/react";
import { useMemo } from "react";
import { density } from "@/theme/density";

export interface AppSelectOption {
    label: string;
    value: string;
    disabled?: boolean;
}

export interface AppSelectGroup {
    label: string;
    options: AppSelectOption[];
}

export interface AppSelectProps extends Omit<SelectRootProps, "collection" | "value" | "onValueChange" | "children"> {
    value: string;
    onValueChange: (value: string) => void;
    /** Exclusivo com `groups`: com `groups` definido, `options` é
        ignorado e os itens achatados dos grupos formam a collection. */
    options?: AppSelectOption[];
    groups?: AppSelectGroup[];
    placeholder: string;
    label: string;
    // Um primeiro item que seleciona o valor vazio: o caminho do filtro de volta a "todos", já que o
    // placeholder só é alcançável antes da primeira escolha.
    emptyOptionLabel?: string;
}

// O zag indexa os itens pelo valor, e "" não serve de chave ali: a escolha vazia (sem filtro)
// viaja como sentinela, traduzido nas duas pontas.
const EMPTY_VALUE = "__empty__";

/** Um NativeSelect entrega ao Android o seletor do sistema, que ignora o tema. Espelha o
    FormSelect do app/ para os dois apps mostrarem um só controle. */
export function AppSelect({ value, onValueChange, options, groups, placeholder, label, emptyOptionLabel, ...rootProps }: AppSelectProps) {
    const flatOptions = useMemo(() => {
        const items = groups ? groups.flatMap((g) => g.options) : (options ?? []);
        return emptyOptionLabel ? [{ label: emptyOptionLabel, value: EMPTY_VALUE }, ...items] : items;
    }, [groups, options, emptyOptionLabel]);
    const collection = useMemo(() => createListCollection({ items: flatOptions, isItemDisabled: (item) => !!item.disabled }), [flatOptions]);

    return (
        <Select.Root
            collection={collection}
            value={value ? [value] : emptyOptionLabel ? [EMPTY_VALUE] : []}
            // Desfazer a seleção gera um array vazio, que
            // é o estado de placeholder, não undefined.
            onValueChange={(e) => {
                const next = e.value[0] ?? "";
                onValueChange(next === EMPTY_VALUE ? "" : next);
            }}
            positioning={{ sameWidth: true, placement: "bottom-start", flip: true, gutter: 4 }}
            {...rootProps}
        >
            <Select.HiddenSelect />
            <Select.Label srOnly>{label}</Select.Label>
            <Select.Control>
                <Select.Trigger
                    h="40px"
                    px={3}
                    borderRadius="control"
                    bg="surface"
                    textStyle="body"
                >
                    <Select.ValueText placeholder={placeholder} color={value ? "text" : "muted"} />
                </Select.Trigger>
                <Select.IndicatorGroup>
                    <Select.Indicator color="muted" />
                </Select.IndicatorGroup>
            </Select.Control>
            {/* Em portal: dentro de um Dialog (ou de qualquer ancestral overflow:auto) um
                 listbox no lugar é cortado pelo container de rolagem. */}
            <Portal>
                <Select.Positioner>
                    <Select.Content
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
                        {groups && emptyOptionLabel && (
                            <AppSelectItem item={{ label: emptyOptionLabel, value: EMPTY_VALUE }} />
                        )}
                        {groups
                            ? groups.map((group) => (
                                <Select.ItemGroup key={group.label} _notFirst={{ mt: 2 }}>
                                    {/* Subheader de lista M3, como no app/: neutro parecia opção,
                                         tingido parecia linha. Opaco: as opções rolam por baixo. */}
                                    <Select.ItemGroupLabel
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
                                        // Itens empilhados explicitamente abaixo para uma
                                        // opção rolada não aparecer através.
                                        zIndex={2}
                                    >
                                        {group.label}
                                    </Select.ItemGroupLabel>
                                    {group.options.map((item) => (
                                        <AppSelectItem key={item.value} item={item} />
                                    ))}
                                </Select.ItemGroup>
                            ))
                            : flatOptions.map((item) => <AppSelectItem key={item.value} item={item} />)}
                    </Select.Content>
                </Select.Positioner>
            </Portal>
        </Select.Root>
    );
}

function AppSelectItem({ item }: { item: AppSelectOption }) {
    return (
        <Select.Item
            item={item}
            textStyle="body"
            px={2}
            minH={density.control}
            borderRadius="control"
            color="text"
            position="relative"
            zIndex={0}
            _hover={{ bg: "surfaceContainer.high" }}
            _selected={{ bg: "primaryContainer", color: "onPrimaryContainer" }}
        >
            {item.label}
            <Select.ItemIndicator />
        </Select.Item>
    );
}
