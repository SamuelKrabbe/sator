import { useSearchParams } from "react-router-dom";

/** A primeira aba deixa a query vazia. Replace, não push: Voltar sai do registro em vez de
    percorrer as abas, e trocar de aba descarta os filtros da anterior. */
export function useTabParam<T extends string>(tabs: readonly T[]): [T, (next: string) => void] {
    const [searchParams, setSearchParams] = useSearchParams();
    const param = searchParams.get("tab");
    const tab = tabs.includes(param as T) ? (param as T) : tabs[0];
    const select = (next: string) => setSearchParams(next === tabs[0] ? {} : { tab: next }, { replace: true });
    return [tab, select];
}
