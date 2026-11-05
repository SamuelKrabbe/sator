import type { DictKey } from "@/i18n";
import { ApiError } from "@/lib/api";
import type { FileErrorCode, ImportIssue } from "@/features/cultivars";
import { SAVE_ERRORS, fieldLabel } from "../CultivarPage/fields";

export type Translate = (key: DictKey, params?: Record<string, string | number>) => string;

const FILE_ERRORS: Record<FileErrorCode, DictKey> = {
  notJson: "detailsTransfer.errorNotJson",
  wrongFormat: "detailsTransfer.errorWrongFormat",
  wrongVersion: "detailsTransfer.errorWrongVersion",
  malformed: "detailsTransfer.errorMalformed",
  empty: "detailsTransfer.errorEmpty",
  tooMany: "detailsTransfer.errorTooMany",
};

export function fileErrorText(t: Translate, error: FileErrorCode, version?: unknown): string {
  return t(FILE_ERRORS[error], { version: typeof version === "string" || typeof version === "number" ? String(version) : "?" });
}

function label(t: Translate, field: string): string {
  if (field === "is_brs") return t("detailsTransfer.fieldIsBrs");
  if (field === "species") return t("detailsTransfer.fieldSpecies");
  const key = fieldLabel(field);
  return key ? t(key) : field;
}

export function issueText(t: Translate, issue: ImportIssue): string {
  switch (issue.code) {
    case "notObject": return t("detailsTransfer.reasonNotObject");
    case "invalidValue": return t("detailsTransfer.reasonInvalidValue", { field: label(t, issue.field) });
    case "unknownSpecies": return t("detailsTransfer.reasonUnknownSpecies", { value: issue.value });
    case "noName": return t("detailsTransfer.reasonNoName");
    case "duplicate": return t("detailsTransfer.reasonDuplicate");
    case "ambiguous": return t("detailsTransfer.reasonAmbiguous");
    default: return `${label(t, issue.field)}: ${t(`cultivarsDetails.${issue.code}`)}`;
  }
}

/** A mensagem da própria API quando ela mandou uma; os erros de detalhes com código saem nas palavras do formulário. */
export function failureText(t: Translate, error: unknown): string {
  if (error instanceof ApiError) {
    const key = error.code ? SAVE_ERRORS[error.code] : undefined;
    return key ? t(key) : error.message || t("detailsTransfer.saveFailed");
  }
  return t("detailsTransfer.saveFailed");
}
