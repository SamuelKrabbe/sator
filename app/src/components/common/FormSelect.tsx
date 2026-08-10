import {
    Select,
    Spinner,
    createListCollection,
    Field,
} from '@chakra-ui/react';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/i18n';
import { focusNextField } from '@/utils/dom';
import { density } from '@/theme/density';

type Option = {
    label: string;
    value: string;
};

type Group = {
    label: string;
    options: Option[];
};

type Props = {
    label: string;
    value: string;
    /** Mutually exclusive with `groups` — when `groups` is set, `options` is
        ignored and the flattened group items back the collection instead. */
    options?: Option[];
    groups?: Group[];
    onChange: (value: string) => void;
    /** Advance focus to the next field once a value is picked. Only fires inside a <form>, so it's a no-op wherever the select isn't part of a longer field sequence. */
    advanceOnSelect?: boolean;
    disabled?: boolean;
    /** Options are still loading. The trigger stays mounted and focusable — a
        removed field silently drops out of focusNextField's DOM-order chain and
        the advance lands on the field after it. */
    loading?: boolean;
    /** Shown below the field in place of the required-field message, regardless of touched state — for surfacing an async load failure rather than a validation error. */
    errorText?: string;
};

export function FormSelect({ label, value, options, groups, onChange, advanceOnSelect = true, disabled = false, loading = false, errorText }: Props) {
    const { t } = useLanguage();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const [touched, setTouched] = useState(false);
    const isInvalid = (touched && !value) || !!errorText;
    // createListCollection wants the flat item list either way; groups only
    // change how Select.Content renders them below.
    const flatOptions = groups ? groups.flatMap((g) => g.options) : (options ?? []);
    const collection = createListCollection({
        items: flatOptions,
    });

    // Fills the trigger back in with the keyboard-only flow focusNextField
    // exists for, once its options land — but only if focus is still there,
    // so this can never steal focus from wherever the user has moved on to.
    const wasLoading = useRef(loading);
    useEffect(() => {
        const justFinished = wasLoading.current && !loading;
        wasLoading.current = loading;
        if (justFinished && document.activeElement === triggerRef.current) {
            triggerRef.current?.click();
        }
    }, [loading]);

    return (
        <Field.Root invalid={isInvalid} disabled={disabled}>
            <Field.Label textStyle="label" color="muted" mb={1.5}>
                {label}
            </Field.Label>
            <Select.Root
                collection={collection}
                value={value ? [value] : []}
                onValueChange={(e) => {
                    onChange(e.value[0]);
                    if (advanceOnSelect && triggerRef.current) {
                        // Let the listbox's close animation start before stealing focus back.
                        focusNextField(triggerRef.current, 100);
                    }
                }}
                onOpenChange={(e) => !e.open && setTouched(true)}
                disabled={disabled}
                open={loading ? false : undefined}
            >
                <Select.HiddenSelect />
                <Select.Control>
                    {/* h={12} = 48px, app/'s touch density floor (spec 3.5); the global
                        :focus-visible ring replaces any hand-rolled _focus style. A
                        border-colour-only hover survives — app/ is touch-first, but this
                        control also renders on desktop at lg+ (spec 3.9). */}
                    <Select.Trigger
                        ref={triggerRef}
                        h={12}
                        borderColor={isInvalid ? 'danger' : 'border'}
                        borderRadius="control"
                        px={2}
                        textStyle="body"
                        _hover={{ borderColor: isInvalid ? 'danger' : 'outline' }}
                        aria-busy={loading || undefined}
                    >
                        <Select.ValueText
                            placeholder={t('common.selectOption')}
                            color="muted"
                        />
                    </Select.Trigger>
                    <Select.IndicatorGroup>
                        {loading ? <Spinner size="xs" color="muted" /> : <Select.Indicator color="muted" />}
                    </Select.IndicatorGroup>
                </Select.Control>
                <Select.Positioner>
                    <Select.Content
                        borderRadius="surface"
                        borderColor="border"
                        boxShadow="popover"
                        bg="surface"
                        // No top padding: the sticky genus band pins to the
                        // scrollport top, and any padding above it is a gap
                        // scrolled options reappear in.
                        pt={0}
                        pb={1}
                        px={1}
                    >
                        {groups
                            ? groups.map((group) => (
                                <Select.ItemGroup key={group.label} _notFirst={{ mt: 2 }}>
                                    {/* A plain muted line read as one more
                                        option in the list — the genus header
                                        needs to be a different kind of thing:
                                        smaller, tracked out, on its own tinted
                                        band that stays put while the group
                                        scrolls. */}
                                    <Select.ItemGroupLabel
                                        textStyle="label"
                                        color="muted"
                                        // Same fill as the menu, not a tinted
                                        // band: M3's list subheader is carried
                                        // by type and a divider, and the tint
                                        // read as a third kind of row. The fill
                                        // still has to be opaque — it is what
                                        // options scroll behind.
                                        bg="surface"
                                        borderBottomWidth="1px"
                                        borderColor="border"
                                        textTransform="uppercase"
                                        letterSpacing="0.06em"
                                        fontWeight="600"
                                        // mx cancels the menu's own inset so the
                                        // divider runs edge to edge while the
                                        // label still aligns with option text.
                                        mx={-1}
                                        px={3}
                                        py={2}
                                        position="sticky"
                                        top={0}
                                        // Items are explicitly stacked below so
                                        // a scrolled option cannot show through
                                        // the sticky band.
                                        zIndex={2}
                                    >
                                        {group.label}
                                    </Select.ItemGroupLabel>
                                    {group.options.map((item) => (
                                        <SelectOptionItem key={item.value} item={item} />
                                    ))}
                                </Select.ItemGroup>
                            ))
                            : flatOptions.map((item) => (
                                <SelectOptionItem key={item.value} item={item} />
                            ))}
                    </Select.Content>
                </Select.Positioner>
            </Select.Root>
            {isInvalid && (
                <Field.ErrorText textStyle="bodySm" color="danger">
                    {errorText ?? t('common.requiredField')}
                </Field.ErrorText>
            )}
        </Field.Root>
    );
}

function SelectOptionItem({ item }: { item: Option }) {
    return (
        <Select.Item
            item={item.value}
            textStyle="body"
            px={2}
            minH={density.control}
            borderRadius="control"
            color="text"
            position="relative"
            zIndex={0}
            _hover={{ bg: 'surfaceContainer.high' }}
            _selected={{ bg: 'primaryContainer', color: 'onPrimaryContainer' }}
        >
            {item.label}
        </Select.Item>
    );
}
