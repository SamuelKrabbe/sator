import { useCallback, useEffect, useRef, useState } from "react";

// Google's timing: an error shows once its field is left or the form is submitted, then
// follows every keystroke so it clears the moment the value is fixed.
export function useFieldErrors<K extends string>(errors: Record<K, string | null>) {
    const [touched, setTouched] = useState<ReadonlySet<K>>(() => new Set());
    const [submitted, setSubmitted] = useState(false);

    const isValid = (Object.values(errors) as (string | null)[]).every((error) => !error);
    const errorFor = (key: K): string | undefined =>
        submitted || touched.has(key) ? errors[key] ?? undefined : undefined;

    const touch = useCallback((key: K) => {
        setTouched((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
    }, []);
    const reset = useCallback(() => {
        setTouched(new Set());
        setSubmitted(false);
    }, []);
    // Reveals every error at once; FormDialog then moves focus to the first one.
    const validate = () => {
        setSubmitted(true);
        return isValid;
    };

    return { errorFor, touch, reset, validate, isValid };
}

// M3: a failed submit moves focus to the first field in error. The focus waits for the commit
// that renders the errors, or no field is marked invalid yet.
export function useFocusFirstInvalid<T extends HTMLElement = HTMLFormElement>() {
    const containerRef = useRef<T>(null);
    const [failures, setFailures] = useState(0);
    useEffect(() => {
        if (failures === 0) return;
        containerRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }, [failures]);
    const focusFirstInvalid = useCallback(() => setFailures((n) => n + 1), []);
    return { containerRef, focusFirstInvalid };
}
