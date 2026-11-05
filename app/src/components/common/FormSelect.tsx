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
    /** Exclui `groups`: com `groups`, `options` é ignorado e os itens achatados dos
     * grupos formam a coleção. */
    options?: Option[];
    groups?: Group[];
    onChange: (value: string) => void;
    /** Avança o foco para o próximo campo após escolher. Só age dentro de um <form>. */
    advanceOnSelect?: boolean;
    disabled?: boolean;
    // Ainda carregando: o gatilho continua montado e focável, porque um campo removido
    // sai da cadeia em ordem de DOM de focusNextField e o avanço o pula.
    loading?: boolean;
    /** Mostrado sob o campo no lugar da mensagem de obrigatório, com ou sem touched, para uma falha de carga assíncrona, não de validação. */
    errorText?: string;
};

export function FormSelect({ label, value, options, groups, onChange, advanceOnSelect = true, disabled = false, loading = false, errorText }: Props) {
    const { t } = useLanguage();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const [touched, setTouched] = useState(false);
    const isInvalid = (touched && !value) || !!errorText;
    // createListCollection quer a lista achatada nos dois casos; os grupos só mudam
    // como Select.Content as renderiza abaixo.
    const flatOptions = groups ? groups.flatMap((g) => g.options) : (options ?? []);
    const collection = createListCollection({
        items: flatOptions,
    });

    // Devolve o foco ao gatilho no fluxo de teclado, mas só se o foco ainda estiver ali,
    // para nunca roubá-lo de onde o usuário foi.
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
            <Field.Label textStyle="label" color="muted" mb={2}>
                {label}
            </Field.Label>
            <Select.Root
                collection={collection}
                value={value ? [value] : []}
                onValueChange={(e) => {
                    onChange(e.value[0]);
                    if (advanceOnSelect && triggerRef.current) {
                        // Deixa a animação de fechar da listbox começar antes de recuperar o foco.
                        focusNextField(triggerRef.current, 100);
                    }
                }}
                onOpenChange={(e) => !e.open && setTouched(true)}
                disabled={disabled}
                open={loading ? false : undefined}
            >
                <Select.HiddenSelect />
                <Select.Control>
                    {/* 48px, o mínimo de toque. O hover só de borda fica: isto também renderiza no
                        desktop. */}
                    <Select.Trigger
                        ref={triggerRef}
                        h={12}
                        borderColor={isInvalid ? 'danger' : 'border'}
                        borderRadius="control"
                        px={2}
                        textStyle="body"
                        // O valor escolhido aparece como texto; o prompt vazio usa a cor de placeholder dos
                        // inputs, porque o papel muted fica perto demais do texto no escuro.
                        color="text"
                        _placeholderShown={{ color: 'fg.muted/80' }}
                        _hover={{ borderColor: isInvalid ? 'danger' : 'outline' }}
                        aria-busy={loading || undefined}
                    >
                        <Select.ValueText placeholder={t('common.selectOption')} />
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
                        // Sem padding no topo: a faixa fixa do gênero gruda no scrollport, e padding acima
                        // dela vira uma fresta onde as opções reaparecem.
                        pt={0}
                        pb={1}
                        px={1}
                    >
                        {groups
                            ? groups.map((group) => (
                                <Select.ItemGroup key={group.label} _notFirst={{ mt: 2 }}>
                                    {/* Um gênero atenuado parecia mais uma opção, então ele é menor, espaçado, numa
                                        faixa que fica parada. */}
                                    <Select.ItemGroupLabel
                                        textStyle="label"
                                        color="muted"
                                        // O passo tonal mais baixo: tinta suficiente para achar um gênero de relance. Tem de
                                        // ser opaco, porque as opções rolam por trás.
                                        bg="surfaceContainer.low"
                                        borderBottomWidth="1px"
                                        borderColor="border"
                                        textTransform="uppercase"
                                        // O mx anula o recuo do menu para o divisor ir de borda a borda.
                                        mx={-1}
                                        px={3}
                                        py={2}
                                        position="sticky"
                                        top={0}
                                        // Empilhado abaixo para uma opção rolada não aparecer através da faixa fixa.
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
