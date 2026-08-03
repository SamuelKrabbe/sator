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
                    >
                        <Select.ValueText
                            placeholder={t('common.selectOption')}
                            color="muted"
                        />
                    </Select.Trigger>
                    <Select.IndicatorGroup>
                        <Select.Indicator color="muted" />
                    </Select.IndicatorGroup>
                </Select.Control>
                <Select.Positioner>
                    <Select.Content
                        borderRadius="surface"
                        borderColor="border"
                        boxShadow="popover"
                        bg="surface"
                        py={2}
                    >
                        {options.map((item) => (
                            <Select.Item
                                key={item.value}
                                item={item.value}
                                textStyle="body"
                                px={2}
                                py={1}
                                borderRadius="control"
                                color="text"
                                _hover={{ bg: 'surfaceContainer.high' }}
                                _selected={{ bg: 'primaryContainer', color: 'onPrimaryContainer' }}
                            >
                                {item.label}
                            </Select.Item>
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
