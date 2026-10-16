import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth";
import { useCredits } from "./context";
import { BUNDLED_CREDITS, resolveFooterCredits } from "./footerCredits";
import type { FooterCredit } from "./types";

// null while the cache or the logos are still being read, so the bundled pair does
// not flash before configured credits replace it.
export function useFooterCredits(): FooterCredit[] | null {
  const { credits } = useCredits();
  const { brand } = useAuth();
  const brandId = brand?.id;
  const [resolved, setResolved] = useState<FooterCredit[] | null>(null);

  useEffect(() => {
    if (!credits?.length || !brandId) return;
    let cancelled = false;
    void resolveFooterCredits(credits, brandId).then((list) => { if (!cancelled) setResolved(list); });
    return () => { cancelled = true; };
  }, [credits, brandId]);

  if (credits === null) return null;
  if (credits.length === 0 || !brandId) return BUNDLED_CREDITS;
  // An update keeps the previous logos up until the new ones are in.
  return resolved;
}
