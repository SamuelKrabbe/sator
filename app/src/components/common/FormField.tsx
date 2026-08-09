import { Field } from "@chakra-ui/react";
import { type ReactNode } from "react";

export interface FormFieldProps {
    label: string;
    children: ReactNode;
    helpText?: string;
    errorText?: string;
    required?: boolean;
    id?: string;
}

export function FormField({ label, children, helpText, errorText, required, id }: FormFieldProps) {
    const invalid = Boolean(errorText);
    return (
        <Field.Root id={id} required={required} invalid={invalid}>
            <Field.Label textStyle="label" color="muted">
                {label}
                {required && <Field.RequiredIndicator />}
            </Field.Label>
            {children}
            {/* One description at a time: an error and a hint both wired into
                aria-describedby makes the screen reader read the stale one first. */}
            {invalid ? (
                <Field.ErrorText textStyle="bodySm">{errorText}</Field.ErrorText>
            ) : (
                helpText && (
                    <Field.HelperText textStyle="bodySm" color="muted">{helpText}</Field.HelperText>
                )
            )}
        </Field.Root>
    );
}
