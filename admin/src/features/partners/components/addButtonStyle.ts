// Filled on a list's own page; outlined inside a record page's tab, where the
// record's Editar is the page action and a second filled button would compete.
export function addButtonStyle(inTab: boolean) {
    return inTab
        ? { variant: "outline" as const, borderColor: "outline", color: "primary", _hover: { bg: "primaryContainer" } }
        : { bg: "primary", color: "onPrimary", _hover: { bg: "primaryHover" } };
}
