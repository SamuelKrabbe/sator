import { useCallback } from "react";
import { useAuth } from "@/features/auth";
import { useLanguage } from "@/i18n";
import { requestNegotiationFlush } from "../context/flushSignal";
import { enqueueNegotiation } from "../storage/negotiationQueue";
import type { RecordNegotiationInput } from "../types";
import { buildNegotiation } from "../utils/buildNegotiation";

/** Best-effort: uma falha no registro nunca pode chegar ao vendedor, que está no meio da venda. */
export function useRecordNegotiation(): (input: RecordNegotiationInput) => void {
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
