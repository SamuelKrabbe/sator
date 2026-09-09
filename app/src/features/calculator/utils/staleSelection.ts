import type { CultivarResponse } from "@/features/cultivars";
import type { StandardWithPms } from "@/features/standards";
import type { FormState } from "../types";

export type StaleSelection = "cultivar" | "standard" | null;

/**
 * Reports a held selection the live lists can no longer resolve, after staff edited
 * or deleted the row mid-session. Silent whenever a list may simply not have arrived
 * yet: a false positive wipes a form the user is still filling in, which is worse
 * than showing a stale name for one more sync.
 */
export function findStaleSelection(
  form: Pick<FormState, "cultivarName" | "cultivarStandard">,
  cultivars: CultivarResponse[],
  standards: StandardWithPms[],
  standardsLoading: boolean
): StaleSelection {
  if (cultivars.length === 0) return null;

  if (form.cultivarName !== "" && !cultivars.some((c) => c.name === form.cultivarName)) {
    return "cultivar";
  }

  if (form.cultivarStandard === "" || form.cultivarStandard === "other") return null;
  if (standardsLoading || standards.length === 0) return null;
  if (standards.some((s) => s.id === form.cultivarStandard)) return null;

  return "standard";
}
