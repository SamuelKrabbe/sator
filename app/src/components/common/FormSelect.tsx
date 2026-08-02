import {
    Select,
    createListCollection,
    Field,
} from '@chakra-ui/react';
import { useRef, useState } from 'react';
import { useLanguage } from '@/i18n';
import { focusNextField } from '@/utils/dom';

type Option = {
    label: string;
    value: string;
};

type Props = {
    label: string;
    value: string;
    options: Option[];
    onChange: (value: string) => void;
    /** Advance focus to the next field once a value is picked. Only fires inside a <form>, so it's a no-op wherever the select isn't part of a longer field sequence. */
    advanceOnSelect?: boolean;
    disabled?: boolean;
    /** Shown below the field in place of the required-field message, regardless of touched state — for surfacing an async load failure rather than a validation error. */
    errorText?: string;
};

export function FormSelect({ label, value, options, onChange, advanceOnSelect = true, disabled = false, errorText }: Props) {
    const { t } = useLanguage();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const [touched, setTouched] = useState(false);
    const isInvalid = (touched && !value) || !!errorText;
    const collection = createListCollection({
        items: options,
    });

    return (
        <Field.Root invalid={isInvalid} disabled={disabled}>
            <Field.Label fontSize="xs" fontWeight="medium" color="text" mb={1.5}>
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
                size="sm"
            >
                <Select.HiddenSelect />
                <Select.Control>
                    <Select.Trigger
                        ref={triggerRef}
                        borderColor={isInvalid ? 'danger' : 'border'}
                        borderRadius="md"
                        px={2}
                        _focus={{
                            borderColor: isInvalid ? 'danger' : { _light: "pasture.500", _dark: "pasture.400" },
                            boxShadow: isInvalid
                                ? '0 0 0 1px var(--chakra-colors-danger)'
                                : { _light: "0 0 0 1px var(--chakra-colors-pasture-500)", _dark: "0 0 0 1px var(--chakra-colors-pasture-400)" },
                        }}
                        _hover={{ borderColor: { _light: "pasture.300", _dark: "pasture.600" } }}
                    >
                        <Select.ValueText
                            placeholder={t('common.selectOption')}
                            color="muted"
                        />
                    </Select.Trigger>
                    <Select.IndicatorGroup>
                        <Select.Indicator color={{ _light: "pasture.600", _dark: "pasture.400" }} />
                    </Select.IndicatorGroup>
                </Select.Control>
                <Select.Positioner>
                    <Select.Content
                        borderRadius="lg"
                        borderColor="border"
                        boxShadow="lg"
                        bg="surface"
                        py={2}
                    >
                        {options.map((item) => (
                            <Select.Item
                                key={item.value}
                                item={item.value}
                                fontSize="md"
                                px={2}
                                py={1}
                                color="text"
                                _hover={{ bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                _selected={{ bg: { _light: "pasture.100", _dark: "pasture.800" }, color: { _light: "pasture.800", _dark: "pasture.200" } }}
                            >
                                {item.label}
                            </Select.Item>
                        ))}
                    </Select.Content>
                </Select.Positioner>
            </Select.Root>
            {isInvalid && (
                <Field.ErrorText fontSize="xs" color="danger">
                    {errorText ?? t('common.requiredField')}
                </Field.ErrorText>
            )}
        </Field.Root>
    );
}
