import { useCallback } from "react";
import { useAuth } from "@/features/auth";
import { useLanguage } from "@/i18n";
import { requestNegotiationFlush } from "../context/flushSignal";
import { enqueueNegotiation } from "../storage/negotiationQueue";
import type { BuildNegotiationInput } from "../types";
import { buildNegotiation } from "../utils/buildNegotiation";

// Best-effort: a failed record must never reach the seller, who is mid-sale.
export function useRecordNegotiation(): (input: Omit<BuildNegotiationInput, "language">) => void {
  const { brand } = useAuth();
  const { language } = useLanguage();
  const sessionBrandId = brand?.id ?? "";

  return useCallback(
    (input) => {
      if (!sessionBrandId) return;
      try {
        const payload = buildNegotiation({ ...input, language });
        enqueueNegotiation(payload, sessionBrandId).then(requestNegotiationFlush, (error: unknown) => {
          console.warn("[negotiations] could not queue the record", error);
        });
      } catch (error) {
        console.warn("[negotiations] could not build the record", error);
      }
    },
    [sessionBrandId, language],
  );
}
