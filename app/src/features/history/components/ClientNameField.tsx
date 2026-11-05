import { Box, Combobox, Field, HStack, IconButton, Portal, Stack, Text, createListCollection, useCombobox } from '@chakra-ui/react'
import { useEffect, useMemo, useState } from 'react'
import { MdClose } from 'react-icons/md'
import { useAuth } from '@/features/auth'
import { useLanguage } from '@/i18n'
import { density } from '@/theme/density'
import { normalizeForSearch } from '@/utils/search'
import { forgetClient, listClients } from '../storage/clientStorage'
import { subscribeHistory } from '../storage/historyEvents'
import type { ClientSuggestion } from '../types'

interface ClientNameFieldProps {
    value: string
    onChange: (value: string) => void
    onPick: (suggestion: { clientName: string; farmName: string }) => void
    disabled?: boolean
}

function useClientSuggestions(brandId: string | undefined): ClientSuggestion[] {
    const [clients, setClients] = useState<ClientSuggestion[]>([])

    useEffect(() => {
        if (!brandId) return
        let cancelled = false
        const load = () => {
            listClients(brandId).then(
                (rows) => { if (!cancelled) setClients(rows) },
                (error: unknown) => console.warn('[history] could not read client suggestions', error),
            )
        }
        load()
        const unsubscribe = subscribeHistory(load)
        return () => {
            cancelled = true
            unsubscribe()
        }
    }, [brandId])

    return brandId ? clients : []
}

/**
 * Texto livre antes de tudo: ao contrário da lista de cultivares, aceita qualquer nome, e as
 * sugestões só poupam digitar os que este aparelho já viu.
 */
export function ClientNameField({ value, onChange, onPick, disabled = false }: ClientNameFieldProps) {
    const { t } = useLanguage()
    const { brand } = useAuth()
    const clients = useClientSuggestions(brand?.id)

    const visible = useMemo(() => {
        const needle = normalizeForSearch(value.trim())
        return clients.filter((client) => normalizeForSearch(client.clientName).includes(needle))
    }, [clients, value])
    const collection = useMemo(
        () => createListCollection({ items: visible, itemToValue: (c) => c.id, itemToString: (c) => c.clientName }),
        [visible],
    )

    const combobox = useCombobox({
        collection,
        // Controlado e sempre vazio: escolher preenche o campo mas nunca marca o item, então a
        // mesma sugestão pode ser escolhida de novo depois de editar o texto.
        value: [],
        inputValue: value,
        onInputValueChange: (e) => onChange(e.inputValue),
        onValueChange: (e) => {
            const [picked] = e.items
            if (picked) onPick({ clientName: picked.clientName, farmName: picked.farmName })
        },
        allowCustomValue: true,
        openOnClick: true,
        disabled,
    })

    return (
        <Field.Root disabled={disabled}>
            <Combobox.RootProvider value={combobox} lazyMount unmountOnExit>
                <Combobox.Label textStyle="label" color="muted" mb={2}>
                    {t('calculator.clientNameLabel')}
                </Combobox.Label>
                <Combobox.Control>
                    <Combobox.Input
                        h={12}
                        px={2}
                        borderRadius="control"
                        borderColor="border"
                        textStyle="body"
                        color="text"
                        placeholder={t('calculator.clientNamePlaceholder')}
                        _hover={{ borderColor: 'outline' }}
                    />
                </Combobox.Control>
                {visible.length > 0 && (
                    <Portal>
                        <Combobox.Positioner>
                            <Combobox.Content borderRadius="surface" borderColor="border" boxShadow="popover" bg="surface" p={1}>
                                {visible.map((client) => (
                                    <Combobox.Item
                                        key={client.id}
                                        item={client}
                                        px={2}
                                        minH={density.control}
                                        borderRadius="control"
                                        color="text"
                                        _hover={{ bg: 'surfaceContainer.high' }}
                                        _highlighted={{ bg: 'surfaceContainer.high' }}
                                    >
                                        <HStack w="full" gap={2}>
                                            <Stack gap={0} flex="1" minW={0}>
                                                <Combobox.ItemText textStyle="body" truncate>{client.clientName}</Combobox.ItemText>
                                                {client.farmName && (
                                                    <Text textStyle="bodySm" color="muted" truncate>{client.farmName}</Text>
                                                )}
                                            </Stack>
                                            <Box flexShrink={0}>
                                                <IconButton
                                                    size="sm"
                                                    variant="ghost"
                                                    color="muted"
                                                    // O item seleciona no press e no click; nenhum dos dois pode ver este.
                                                    onPointerDown={(e) => { e.preventDefault(); e.stopPropagation() }}
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        forgetClient(client.id).catch((error: unknown) => {
                                                            console.warn('[history] could not forget the client', error)
                                                        })
                                                    }}
                                                    aria-label={t('history.forgetClient', { name: client.clientName })}
                                                >
                                                    <MdClose />
                                                </IconButton>
                                            </Box>
                                        </HStack>
                                    </Combobox.Item>
                                ))}
                            </Combobox.Content>
                        </Combobox.Positioner>
                    </Portal>
                )}
            </Combobox.RootProvider>
            <Field.HelperText>{t('common.optional')}</Field.HelperText>
        </Field.Root>
    )
}
