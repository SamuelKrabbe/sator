import { Field, HStack, Text } from "@chakra-ui/react";
import { type ReactNode } from "react";

export interface FormFieldProps {
    label: string;
    children: ReactNode;
    helpText?: string;
    errorText?: string;
    required?: boolean;
    id?: string;
    /** M3 character counter; only for a length the API actually enforces. */
    counter?: { length: number; max: number };
}

// Optional fields say so in their label ("(opcional)"), as Google's admin consoles do, so a
// required field carries no asterisk: `required` only sets aria-required.
export function FormField({ label, children, helpText, errorText, required, id, counter }: FormFieldProps) {
    const invalid = Boolean(errorText);
    // One description at a time: an error and a hint both wired into
    // aria-describedby makes the screen reader read the stale one first.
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
