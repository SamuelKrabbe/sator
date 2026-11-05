import type { CultivarResponse } from "@/features/cultivars";
import type { StandardWithPms } from "@/features/standards";
import type { FormState } from "../types";

export type StaleSelection = "cultivar" | "standard" | null;

/**
 * Silencioso enquanto uma lista pode não ter chegado: um falso positivo apaga um form ainda
 * em preenchimento, o que é pior que um nome obsoleto por mais uma sincronização.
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
