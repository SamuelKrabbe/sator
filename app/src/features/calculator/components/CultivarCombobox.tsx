import { Box, Combobox, Field, Portal, createListCollection, useCombobox } from '@chakra-ui/react'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { CultivarGroup } from '@/features/cultivars'
import { useLanguage } from '@/i18n'
import { density } from '@/theme/density'
import { focusNextField } from '@/utils/dom'
import { filterGroups, splitMatch, withRecentGroup } from '@/utils/search'

interface CultivarComboboxProps {
    label: string
    value: string
    groups: CultivarGroup[]
    // Shown as their own group while the query is empty; typing returns them to their species.
    recentNames?: string[]
    onChange: (name: string) => void
    errorText?: string
    // The list has not landed yet; an empty picker then is not "no match".
    loading?: boolean
    disabled?: boolean
}

export function CultivarCombobox({ label, value, groups, recentNames = [], onChange, errorText, loading = false, disabled = false }: CultivarComboboxProps) {
    const { t } = useLanguage()
    const inputRef = useRef<HTMLInputElement>(null)
    const advanceOnClose = useRef(false)
    // What the user has typed; null shows the selected cultivar and the whole list.
    const [typed, setTyped] = useState<string | null>(null)
    const [touched, setTouched] = useState(false)
    const isInvalid = (touched && !value) || !!errorText

    // Joined because the default [] is a new array every render, which would rebuild the list each time.
    const recentKey = recentNames.join('\u0000')
    const recentLabel = t('calculator.recentGroup')
    const visibleGroups = useMemo(
        () => (typed?.trim()
            ? filterGroups(groups, typed)
            : withRecentGroup(groups, recentKey ? recentKey.split('\u0000') : [], recentLabel)),
        [groups, typed, recentKey, recentLabel],
    )
    const collection = useMemo(
        () => createListCollection({ items: visibleGroups.flatMap((group) => group.options) }),
        [visibleGroups],
    )
    const selectedLabel = useMemo(
        () => groups.flatMap((group) => group.options).find((option) => option.value === value)?.label ?? value,
        [groups, value],
    )

    const combobox = useCombobox({
        collection,
        value: value ? [value] : [],
        defaultInputValue: selectedLabel,
        onInputValueChange: (e) => setTyped(e.reason === 'input-change' ? e.inputValue : null),
        onValueChange: (e) => {
            const [picked] = e.value
            if (!picked) return
            onChange(picked)
            advanceOnClose.current = true
        },
        onOpenChange: (e) => {
            if (!e.open) {
                setTouched(true)
                setTyped(null)
            }
        },
        invalid: isInvalid,
        openOnClick: true,
        allowCustomValue: false,
        disabled,
        // zag's default label is English; the chevron is named after the field it opens.
        translations: { triggerLabel: label },
    })

    // zag refills the input from the collection when the value changes, which is empty
    // for a cultivar set before the list arrived or from another route.
    const syncInput = useEffectEvent(() => {
        if (typed === null && combobox.inputValue !== selectedLabel) combobox.setInputValue(selectedLabel, 'script')
    })
    useEffect(() => {
        syncInput()
    }, [selectedLabel, collection])

    return (
        <Field.Root invalid={isInvalid} disabled={disabled}>
            <Combobox.RootProvider
                value={combobox}
                // Mounted only while open: a closed list would still answer text queries and
                // duplicate every cultivar name in the DOM.
                lazyMount
                // zag refocuses the input one frame after closing; a select opened before that
                // frame loses focus to it and closes, so the advance queues behind it.
                onExitComplete={() => {
                    if (!advanceOnClose.current) return
                    advanceOnClose.current = false
                    requestAnimationFrame(() => {
                        if (inputRef.current) focusNextField(inputRef.current)
                    })
                }}
                unmountOnExit
            >
                <Combobox.Label textStyle="label" color="muted" mb={2}>
                    {label}
                </Combobox.Label>
                <Combobox.Control>
                    <Combobox.Input
                        ref={inputRef}
                        h={12}
                        px={2}
                        borderRadius="control"
                        borderColor={isInvalid ? 'danger' : 'border'}
                        textStyle="body"
                        color="text"
                        placeholder={t('common.selectOption')}
                        _hover={{ borderColor: isInvalid ? 'danger' : 'outline' }}
                    />
                    <Combobox.IndicatorGroup>
                        <Combobox.Trigger color="muted" />
                    </Combobox.IndicatorGroup>
                </Combobox.Control>
                <Portal>
                    <Combobox.Positioner>
                        <Combobox.Content
                            borderRadius="surface"
                            borderColor="border"
                            boxShadow="popover"
                            bg="surface"
                            pt={0}
                            pb={1}
                            px={1}
                        >
                            <Combobox.Empty textStyle="body" color="muted" px={3} py={3}>
                                {t(loading ? 'calculator.cultivarsLoading' : 'calculator.noCultivarMatch')}
                            </Combobox.Empty>
                            {visibleGroups.map((group) => (
                                <Combobox.ItemGroup key={group.label} _notFirst={{ mt: 2 }}>
                                    <Combobox.ItemGroupLabel
                                        textStyle="label"
                                        color="muted"
                                        bg="surfaceContainer.low"
                                        borderBottomWidth="1px"
                                        borderColor="border"
                                        textTransform="uppercase"
                                        mx={-1}
                                        px={3}
                                        py={2}
                                        position="sticky"
                                        top={0}
                                        zIndex={2}
                                    >
                                        {group.label}
                                    </Combobox.ItemGroupLabel>
                                    {group.options.map((option) => (
                                        <Combobox.Item
                                            key={option.value}
                                            item={option}
                                            textStyle="body"
                                            px={2}
                                            minH={density.control}
                                            borderRadius="control"
                                            color="text"
                                            position="relative"
                                            zIndex={0}
                                            _hover={{ bg: 'surfaceContainer.high' }}
                                            _highlighted={{ bg: 'surfaceContainer.high' }}
                                            _selected={{ bg: 'primaryContainer', color: 'onPrimaryContainer' }}
                                        >
                                            <Combobox.ItemText>
                                                <MatchedLabel label={option.label} query={typed ?? ''} />
                                            </Combobox.ItemText>
                                        </Combobox.Item>
                                    ))}
                                </Combobox.ItemGroup>
                            ))}
                        </Combobox.Content>
                    </Combobox.Positioner>
                </Portal>
            </Combobox.RootProvider>
            {isInvalid && (
                <Field.ErrorText textStyle="bodySm" color="danger">
                    {errorText ?? t('common.requiredField')}
                </Field.ErrorText>
            )}
        </Field.Root>
    )
}

function MatchedLabel({ label, query }: { label: string; query: string }) {
    const parts = splitMatch(label, query)
    if (!parts) return <>{label}</>
    const [before, match, after] = parts
    return (
        <>
            {before}
            <Box as="mark" bg="transparent" color="primary" fontWeight="semibold">{match}</Box>
            {after}
        </>
    )
}
