import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth";
import { useFooterEntries } from "./context";
import { BUNDLED_FOOTER_ITEMS, resolveFooterItems } from "./footerItems";
import type { FooterItem } from "./types";

/**
 * null enquanto o cache ou os logos ainda são lidos, para o par embutido não piscar antes
 * de as entradas configuradas o substituírem.
 */
export function useFooterItems(): FooterItem[] | null {
  const { entries } = useFooterEntries();
  const { brand } = useAuth();
  const brandId = brand?.id;
  const [resolved, setResolved] = useState<FooterItem[] | null>(null);

  useEffect(() => {
    if (!entries?.length || !brandId) return;
    let cancelled = false;
    void resolveFooterItems(entries, brandId).then((list) => { if (!cancelled) setResolved(list); });
    return () => { cancelled = true; };
  }, [entries, brandId]);

  if (entries === null) return null;
  if (entries.length === 0 || !brandId) return BUNDLED_FOOTER_ITEMS;
  // Numa atualização, os logos anteriores ficam até os novos chegarem.
  return resolved;
}
