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
    // Viram grupo próprio enquanto a busca está vazia; ao digitar voltam à sua espécie.
    recentNames?: string[]
    onChange: (name: string) => void
    errorText?: string
    // A lista ainda não chegou; um seletor vazio nesse momento não é "nenhum resultado".
    loading?: boolean
    disabled?: boolean
}

export function CultivarCombobox({ label, value, groups, recentNames = [], onChange, errorText, loading = false, disabled = false }: CultivarComboboxProps) {
    const { t } = useLanguage()
    const inputRef = useRef<HTMLInputElement>(null)
    const advanceOnClose = useRef(false)
    // O que o usuário digitou; null mostra o cultivar selecionado e a lista inteira.
    const [typed, setTyped] = useState<string | null>(null)
    const [touched, setTouched] = useState(false)
    const isInvalid = (touched && !value) || !!errorText

    // Unido porque o [] padrão é um array novo a cada render, o que reconstruiria a lista toda vez.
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
        // O rótulo padrão do zag é em inglês; a seta leva o nome do campo que abre.
        translations: { triggerLabel: label },
    })

    // O zag preenche o input a partir da coleção quando o valor muda, e ela está vazia
    // para um cultivar definido antes de a lista chegar ou vindo de outra rota.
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
                // Montado só quando aberto: uma lista fechada ainda responderia a queries de texto e
                // duplicaria no DOM o nome de cada cultivar.
                lazyMount
                // O zag refoca o input um frame depois de fechar; um select aberto antes desse frame
                // perde o foco para ele e fecha, então o avanço espera atrás dele.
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
