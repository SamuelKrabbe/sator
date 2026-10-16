import { useSearchParams } from "react-router-dom";

// The first tab is the default and leaves the query empty. Replace, not push: Back
// leaves the record instead of walking its tabs, and switching drops the last
// tab's filters with the rest of the query.
export function useTabParam<T extends string>(tabs: readonly T[]): [T, (next: string) => void] {
    const [searchParams, setSearchParams] = useSearchParams();
    const param = searchParams.get("tab");
    const tab = tabs.includes(param as T) ? (param as T) : tabs[0];
    const select = (next: string) => setSearchParams(next === tabs[0] ? {} : { tab: next }, { replace: true });
    return [tab, select];
}
