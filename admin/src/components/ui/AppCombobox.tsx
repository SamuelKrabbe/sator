import { Box, Combobox, Portal, createListCollection, useCombobox, type ComboboxRootProviderProps } from "@chakra-ui/react";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { density } from "@/theme/density";
import { filterGroups, splitMatch } from "@/utils/search";
import type { AppSelectGroup, AppSelectOption } from "./AppSelect";

export interface AppComboboxProps extends Pick<ComboboxRootProviderProps, "w" | "minW"> {
    value: string;
    onValueChange: (value: string) => void;
    // Mutually exclusive: `options` is a flat list with no group headers.
    groups?: AppSelectGroup[];
    options?: AppSelectOption[];
    placeholder: string;
    label: string;
    // A first item selecting the empty value, shown while nothing is typed.
    emptyOptionLabel?: string;
    // What the list says when the typed text matches nothing.
    noMatchText: string;
    disabled?: boolean;
}

// zag keys items by value, and "" is not a usable key there.
const EMPTY_VALUE = "__empty__";

// The typeahead twin of AppSelect: same control, surface and item states, so the two sit
// side by side in a form.
export function AppCombobox({ value, onValueChange, groups: groupsProp, options, placeholder, label, emptyOptionLabel, noMatchText, disabled = false, ...rootProps }: AppComboboxProps) {
    // What the user has typed; null shows the selected label and the whole list.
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
            // The empty option fills the input with nothing, not its own label.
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
            // Emptying the input yields no value; the way to clear is the empty option.
            if (!picked) return;
            onValueChange(picked === EMPTY_VALUE ? "" : picked);
        },
        onOpenChange: (e) => {
            if (!e.open) setTyped(null);
        },
        positioning: { sameWidth: true, placement: "bottom-start", flip: true, gutter: 4 },
        // zag's default toggle label is English.
        translations: { triggerLabel: label },
        openOnClick: true,
        allowCustomValue: false,
        disabled,
    });

    // zag refills the input from the collection after a pick, which leaves it empty for a
    // value set before the groups arrived.
    const syncInput = useEffectEvent(() => {
        if (typed === null && combobox.inputValue !== selectedLabel) combobox.setInputValue(selectedLabel, "script");
    });
    useEffect(() => {
        syncInput();
    }, [selectedLabel, collection]);

    return (
        <Combobox.RootProvider
            value={combobox}
            // Mounted only while open: a closed list would duplicate every option in the DOM.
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
                    // A FormField already labels the input; a second <label> would double the name.
                    aria-label={label}
                    placeholder={placeholder}
                />
                <Combobox.IndicatorGroup>
                    <Combobox.Trigger color="muted" />
                </Combobox.IndicatorGroup>
            </Combobox.Control>
            {/* Portalled: inside a Dialog (or any overflow:auto ancestor) an
                in-place listbox is clipped by the scroll container. */}
            <Portal>
                <Combobox.Positioner>
                    <Combobox.Content
                        borderRadius="surface"
                        borderColor="border"
                        boxShadow="popover"
                        bg="surface"
                        // No top padding: the sticky band pins to the scrollport, and padding above it is
                        // a gap scrolled options reappear in.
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
                                    // mx cancels the menu's inset so the divider runs edge to edge.
                                    mx={-1}
                                    px={3}
                                    py={2}
                                    position="sticky"
                                    top={0}
                                    // Items are explicitly stacked below so a scrolled option cannot show through.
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
