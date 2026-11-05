import { useCallback, useEffect, useRef, useState } from "react";

/** O tempo do Google: o erro aparece quando o campo é deixado ou o formulário é enviado, e
    depois segue cada tecla, sumindo assim que o valor é corrigido. */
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
    // Revela todos os erros de uma vez; o FormDialog então move o foco para o primeiro.
    const validate = () => {
        setSubmitted(true);
        return isValid;
    };

    return { errorFor, touch, reset, validate, isValid };
}

/** M3: um envio falho leva o foco ao primeiro campo com erro. O foco espera o commit que renderiza
    os erros, senão nenhum campo está marcado como inválido ainda. */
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
