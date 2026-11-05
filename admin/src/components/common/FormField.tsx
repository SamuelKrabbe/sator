import { Field, HStack, Text } from "@chakra-ui/react";
import { type ReactNode } from "react";

export interface FormFieldProps {
    label: string;
    children: ReactNode;
    helpText?: string;
    errorText?: string;
    required?: boolean;
    id?: string;
    /** Contador de caracteres M3; só para um tamanho que a API impõe de fato. */
    counter?: { length: number; max: number };
}

/** Campo opcional diz isso no rótulo ("(opcional)"), como nos consoles do Google, então campo
    obrigatório não leva asterisco: `required` só define aria-required. */
export function FormField({ label, children, helpText, errorText, required, id, counter }: FormFieldProps) {
    const invalid = Boolean(errorText);
    // Uma descrição por vez: erro e dica juntos no aria-describedby fazem o leitor de tela ler
    // primeiro o que está velho.
    const message = invalid ? (
        <Field.ErrorText textStyle="bodySm">{errorText}</Field.ErrorText>
    ) : (
        helpText && <Field.HelperText textStyle="bodySm" color="muted">{helpText}</Field.HelperText>
    );
    return (
        <Field.Root id={id} required={required} invalid={invalid}>
            <Field.Label textStyle="label" color="muted">
                {label}
            </Field.Label>
            {children}
            {counter ? (
                <HStack w="full" align="start" justify="space-between" gap={4}>
                    {message}
                    <Text textStyle="bodySm" color={invalid ? "danger" : "muted"} ms="auto" flexShrink={0}>
                        {counter.length}/{counter.max}
                    </Text>
                </HStack>
            ) : (
                message
            )}
        </Field.Root>
    );
}
