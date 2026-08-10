import { Portal, Select, createListCollection, type SelectRootProps } from "@chakra-ui/react";
import { useMemo } from "react";
import { density } from "@/theme/density";

export interface AppSelectOption {
    label: string;
    value: string;
}

export interface AppSelectGroup {
    label: string;
    options: AppSelectOption[];
}

export interface AppSelectProps extends Omit<SelectRootProps, "collection" | "value" | "onValueChange" | "children"> {
    value: string;
    onValueChange: (value: string) => void;
    /** Mutually exclusive with `groups` — when `groups` is set, `options` is
        ignored and the flattened group items back the collection instead. */
    options?: AppSelectOption[];
    groups?: AppSelectGroup[];
    placeholder: string;
    label: string;
    /** Renders a first item that selects the empty value — how a filter gets
        back to "all" once something is picked, since the placeholder is only
        reachable before the first selection. */
    emptyOptionLabel?: string;
}

// zag keys items by value, and "" is not a usable key there — the empty
// (= no filter) choice travels as a sentinel and is translated at both edges.
const EMPTY_VALUE = "__empty__";

// Every select in admin/ used a NativeSelect, which on Android hands the user
// the OS picker sheet — a full-screen radio list in the system's own palette
// that ignores the theme entirely. Mirrors app/'s FormSelect so the two apps
// present one control.
export function AppSelect({ value, onValueChange, options, groups, placeholder, label, emptyOptionLabel, ...rootProps }: AppSelectProps) {
    const flatOptions = useMemo(() => {
        const items = groups ? groups.flatMap((g) => g.options) : (options ?? []);
        return emptyOptionLabel ? [{ label: emptyOptionLabel, value: EMPTY_VALUE }, ...items] : items;
    }, [groups, options, emptyOptionLabel]);
    const collection = useMemo(() => createListCollection({ items: flatOptions }), [flatOptions]);

    return (
        <Select.Root
            collection={collection}
            value={value ? [value] : emptyOptionLabel ? [EMPTY_VALUE] : []}
            // Clearing the selection (deselect) yields an empty array, which
            // is the placeholder state, not undefined.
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
                    borderColor="border"
                    borderRadius="control"
                    bg="surface"
                    fontSize="sm"
                    _hover={{ borderColor: "outline" }}
                >
                    <Select.ValueText placeholder={placeholder} color={value ? "text" : "muted"} />
                </Select.Trigger>
                <Select.IndicatorGroup>
                    <Select.Indicator color="muted" />
                </Select.IndicatorGroup>
            </Select.Control>
            {/* Portalled: inside a Dialog (or any overflow:auto ancestor) an
                in-place listbox is clipped by the scroll container. */}
            <Portal>
                <Select.Positioner>
                    <Select.Content
                        borderRadius="surface"
                        borderColor="border"
                        boxShadow="popover"
                        bg="surface"
                        // No top padding: the sticky group band pins to the
                        // scrollport top, and any padding above it is a gap
                        // scrolled options reappear in.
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
                                    {/* M3's list subheader, matching app/'s
                                        FormSelect — a muted line at option size
                                        reads as one more option, and a heavy
                                        tinted slab reads as a third kind of row.
                                        The fill still has to be opaque: it is
                                        what options scroll behind. */}
                                    <Select.ItemGroupLabel
                                        fontSize="xs"
                                        fontWeight="600"
                                        color="muted"
                                        bg="surfaceContainer.low"
                                        borderBottomWidth="1px"
                                        borderColor="border"
                                        textTransform="uppercase"
                                        letterSpacing="0.06em"
                                        // mx cancels the menu's own inset so the
                                        // divider runs edge to edge while the
                                        // label still aligns with option text.
                                        mx={-1}
                                        px={3}
                                        py={2}
                                        position="sticky"
                                        top={0}
                                        // Items are explicitly stacked below so a
                                        // scrolled option cannot show through.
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
            item={item.value}
            fontSize="sm"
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
