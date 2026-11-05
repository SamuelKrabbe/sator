import { toSlug } from "@/utils/slug";
import {
  CULTIVAR_USES,
  RANGE_KEYS,
  SCALE_KEYS,
  SCALE_STEPS,
  SOURCES_MAX,
  cleanDetailsDTO,
  detailsFieldErrors,
  detailsToForm,
  emptyRange,
  todayISO,
  type CultivarCreateRequest,
  type CultivarDetailsRequest,
  type CultivarResponse,
  type CultivarUpdateRequest,
  type CultivarWithDetailsResponse,
  type DetailsErrorKey,
  type DetailsField,
  type DetailsSource,
  type DetailsForm,
  type NumericRange,
} from "./cultivars";

export const DETAILS_FILE_FORMAT = "sator-cultivar-details";
export const DETAILS_FILE_VERSION = 2;
export const DETAILS_FILE_MAX_BYTES = 2 * 1024 * 1024;

export interface DetailsFileEntry {
  name: string;
  is_brs: boolean;
  species: string | null;
  details: CultivarDetailsRequest | null;
}

export interface DetailsFile {
  format: typeof DETAILS_FILE_FORMAT;
  version: typeof DETAILS_FILE_VERSION;
  exported_at: string;
  cultivars: DetailsFileEntry[];
}

export interface RawEntry {
  label: string;
  name: unknown;
  is_brs: unknown;
  species: unknown;
  details: unknown;
}

export type FileErrorCode = "notJson" | "wrongFormat" | "wrongVersion" | "malformed" | "empty" | "tooMany";
export type ParsedFile = { ok: true; entries: RawEntry[] } | { ok: false; error: FileErrorCode; version?: unknown };

export type DetailsIssue =
  | { code: "notObject" }
  | { code: "invalidValue"; field: string }
  | { code: DetailsErrorKey; field: DetailsField };
export type ImportIssue =
  | DetailsIssue
  | { code: "noName" | "duplicate" | "ambiguous" }
  | { code: "unknownSpecies"; value: string };

export interface IdentityChange {
  field: "is_brs" | "species";
  from: boolean | string | null;
  to: boolean | string | null;
}

export interface PlannedEntry {
  key: string;
  name: string;
  existing: CultivarResponse | null;
  create: CultivarCreateRequest | null;
  patch: CultivarUpdateRequest | null;
  changes: IdentityChange[];
  details: CultivarDetailsRequest | null;
  detailsAction: "create" | "update" | null;
  nearMiss: string | null;
}

export interface ImportPlan {
  entries: PlannedEntry[];
  unchanged: number;
  invalid: { name: string; issue: ImportIssue }[];
}

export type EntryPick = { entry: RawEntry; sameName: boolean } | { error: "empty" | "noMatch" };

/** Espaço nas pontas, caixa e forma Unicode nunca distinguem dois nomes; o UNIQUE da API é exato. */
export function nameKey(name: string): string {
  return name.trim().normalize("NFC").toLowerCase();
}

// Só para o aviso de quase igual: "Aruanã" digitado como "Aruana" é duplicata, não cultivar nova.
function looseKey(name: string): string {
  return name.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function toDetailsRequest(d: Partial<CultivarDetailsRequest>): CultivarDetailsRequest {
  return cleanDetailsDTO(detailsToForm({ id: "", cultivar_id: "", ...d }));
}

function toEntry(c: CultivarWithDetailsResponse): DetailsFileEntry {
  return { name: c.name, is_brs: c.is_brs, species: c.species ?? null, details: c.details ? toDetailsRequest(c.details) : null };
}

function envelope(cultivars: DetailsFileEntry[], now: Date): DetailsFile {
  return { format: DETAILS_FILE_FORMAT, version: DETAILS_FILE_VERSION, exported_at: now.toISOString(), cultivars };
}

export function buildDetailsFile(list: CultivarWithDetailsResponse[], now: Date = new Date()): DetailsFile {
  const sorted = list.map(toEntry).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return envelope(sorted, now);
}

/** Um formato para os dois lugares: o export de uma cultivar é o mesmo envelope com uma entrada. */
export function buildSingleDetailsFile(cultivar: CultivarWithDetailsResponse, now: Date = new Date()): DetailsFile {
  return envelope([toEntry(cultivar)], now);
}

export function detailsFileName(now: Date, cultivarName?: string): string {
  const subject = cultivarName === undefined ? "cultivares" : toSlug(cultivarName) || "cultivar";
  return `detalhes-${subject}-${todayISO(now)}.json`;
}

// Muito acima do catálogo real; a revisão lista cada entrada, e milhares travariam o console.
const MAX_FILE_ENTRIES = 1000;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseDetailsFile(text: string): ParsedFile {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    return { ok: false, error: "notJson" };
  }
  if (!isObject(doc) || doc.format !== DETAILS_FILE_FORMAT) return { ok: false, error: "wrongFormat" };
  if (doc.version !== DETAILS_FILE_VERSION) return { ok: false, error: "wrongVersion", version: doc.version };
  if (!Array.isArray(doc.cultivars)) return { ok: false, error: "malformed" };
  if (doc.cultivars.length === 0) return { ok: false, error: "empty" };
  if (doc.cultivars.length > MAX_FILE_ENTRIES) return { ok: false, error: "tooMany" };
  const entries = doc.cultivars.map((item, i): RawEntry => {
    const entry = isObject(item) ? item : {};
    const label = typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : `#${i + 1}`;
    return { label, name: entry.name, is_brs: entry.is_brs, species: entry.species, details: entry.details };
  });
  return { ok: true, entries };
}

const GROWTH_CYCLES = ["perene", "anual"];
const PROPAGATIONS = ["seed", "seedlings"];
const SOURCE_TYPES = ["embrapa", "unipasto", "other"];

function isCalendarDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const textOrNull = (v: unknown): string | null | undefined => (v === null || v === undefined ? null : typeof v === "string" ? v : undefined);

// Chave de texto ausente é null: diferente de uma chave do registro inteiro, não há valor gravado a manter.
function readSource(raw: unknown): DetailsSource | null {
  if (!isObject(raw) || typeof raw.type !== "string" || !SOURCE_TYPES.includes(raw.type)) return null;
  const title = textOrNull(raw.title);
  const url = textOrNull(raw.url);
  const checked_on = textOrNull(raw.checked_on);
  if (title === undefined || url === undefined || checked_on === undefined) return null;
  if (checked_on !== null && !isCalendarDate(checked_on)) return null;
  return { type: raw.type as DetailsSource["type"], title, url, checked_on };
}

function readBound(v: unknown): string | null | undefined {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return undefined;
}

/** Guarda só as chaves que o arquivo traz, para uma chave ausente poder significar "deixe como está". */
export function readDetails(raw: unknown): { ok: true; details: Partial<CultivarDetailsRequest> } | { ok: false; issue: DetailsIssue } {
  if (!isObject(raw)) return { ok: false, issue: { code: "notObject" } };
  const out: Record<string, unknown> = {};
  const bad = (field: string) => ({ ok: false as const, issue: { code: "invalidValue" as const, field } });
  const has = (key: string) => raw[key] !== undefined;
  const oneOf = (key: string, allowed: string[]) => {
    if (!has(key)) return true;
    const v = raw[key];
    if (v !== null && !(typeof v === "string" && allowed.includes(v))) return false;
    out[key] = v;
    return true;
  };

  if (has("uses")) {
    const uses = raw.uses;
    const known: readonly unknown[] = CULTIVAR_USES;
    if (!Array.isArray(uses) || !uses.every((u) => known.includes(u))) return bad("uses");
    out.uses = CULTIVAR_USES.filter((u) => uses.includes(u));
  }
  if (!oneOf("growth_cycle", GROWTH_CYCLES)) return bad("growth_cycle");
  if (!oneOf("propagation", PROPAGATIONS)) return bad("propagation");
  if (has("sources")) {
    const sources = raw.sources;
    if (sources === null) out.sources = [];
    else {
      if (!Array.isArray(sources) || sources.length > SOURCES_MAX) return bad("sources");
      const read: DetailsSource[] = [];
      for (const item of sources) {
        const entry = readSource(item);
        if (!entry) return bad("sources");
        read.push(entry);
      }
      out.sources = read;
    }
  }
  for (const key of SCALE_KEYS) {
    if (!has(key)) continue;
    const v = raw[key];
    if (v !== null && !(typeof v === "number" && (SCALE_STEPS as readonly number[]).includes(v))) return bad(key);
    out[key] = v;
  }
  for (const key of RANGE_KEYS) {
    if (!has(key)) continue;
    const v = raw[key];
    if (v === null) {
      out[key] = null;
      continue;
    }
    const lower = isObject(v) ? readBound(v.lower) : undefined;
    const upper = isObject(v) ? readBound(v.upper) : undefined;
    if (lower === undefined || upper === undefined) return bad(key);
    out[key] = { lower, upper };
  }
  return { ok: true, details: out as Partial<CultivarDetailsRequest> };
}

// As checagens do próprio formulário, para um arquivo não enviar o que o formulário recusaria.
function formIssue(dto: CultivarDetailsRequest): DetailsIssue | null {
  const errors = detailsFieldErrors(detailsToForm({ id: "", cultivar_id: "", ...dto }));
  const first = Object.keys(errors)[0] as keyof typeof errors | undefined;
  if (!first) return null;
  // Todo erro por entrada é reportado na lista: o problema nomeia um campo, não um índice.
  return { code: errors[first]!, field: first.startsWith("sources") ? "sources" : (first as DetailsField) };
}

// Faixas comparam como números: o servidor pode devolver "8" como "8.0".
function detailsSignature(d: CultivarDetailsRequest): string {
  const bound = (v: string | null) => (v !== null && v.trim() !== "" && Number.isFinite(Number(v)) ? String(Number(v)) : v);
  const canon: Record<string, unknown> = { ...d };
  for (const key of RANGE_KEYS) {
    const r = d[key];
    canon[key] = r && { lower: bound(r.lower), upper: bound(r.upper) };
  }
  // Não um replacer em array: ele filtra chaves em toda profundidade e descarta lower/upper.
  return JSON.stringify(Object.fromEntries(Object.entries(canon).sort(([a], [b]) => (a < b ? -1 : 1))));
}

export function planImport(entries: RawEntry[], local: CultivarWithDetailsResponse[], species: readonly string[]): ImportPlan {
  const byKey = new Map<string, CultivarWithDetailsResponse[]>();
  for (const c of local) byKey.set(nameKey(c.name), [...(byKey.get(nameKey(c.name)) ?? []), c]);
  const loose = new Map<string, string>();
  for (const c of local) loose.set(looseKey(c.name), c.name);

  const plan: ImportPlan = { entries: [], unchanged: 0, invalid: [] };
  const seen = new Set<string>();
  const skip = (name: string, issue: ImportIssue) => plan.invalid.push({ name, issue });

  for (const raw of entries) {
    if (typeof raw.name !== "string" || !raw.name.trim()) {
      skip(raw.label, { code: "noName" });
      continue;
    }
    const name = raw.name.trim();
    const key = nameKey(name);
    if (seen.has(key)) {
      skip(name, { code: "duplicate" });
      continue;
    }
    seen.add(key);

    if (typeof raw.is_brs !== "boolean") {
      skip(name, { code: "invalidValue", field: "is_brs" });
      continue;
    }
    if (raw.species !== null && (typeof raw.species !== "string" || !raw.species.trim())) {
      skip(name, { code: "invalidValue", field: "species" });
      continue;
    }
    const fileSpecies = raw.species === null ? null : (raw.species as string).trim();
    if (fileSpecies !== null && !species.includes(fileSpecies)) {
      skip(name, { code: "unknownSpecies", value: fileSpecies });
      continue;
    }

    let fileDetails: Partial<CultivarDetailsRequest> | null = null;
    if (raw.details !== null && raw.details !== undefined) {
      const read = readDetails(raw.details);
      if (!read.ok) {
        skip(name, read.issue);
        continue;
      }
      fileDetails = read.details;
    }

    const candidates = byKey.get(key) ?? [];
    // Aqui duas cultivares podem diferir só pela caixa; a grafia exata do arquivo decide.
    const existing = candidates.length > 1 ? candidates.filter((c) => c.name === name) : candidates;
    if (candidates.length > 1 && existing.length !== 1) {
      skip(name, { code: "ambiguous" });
      continue;
    }

    // Chave que o arquivo omite mantém o valor gravado, como na página de registro; só null explícito limpa.
    const stored = existing[0]?.details;
    const details = fileDetails && toDetailsRequest(stored ? { ...toDetailsRequest(stored), ...fileDetails } : fileDetails);
    const issue = details && formIssue(details);
    if (issue) {
      skip(name, issue);
      continue;
    }

    if (existing.length === 0) {
      const near = loose.get(looseKey(name)) ?? null;
      plan.entries.push({
        key, name, existing: null, create: { name, is_brs: raw.is_brs, species: fileSpecies },
        patch: null, changes: [], details, detailsAction: details ? "create" : null, nearMiss: near,
      });
      continue;
    }

    const { details: current, ...cultivar } = existing[0];
    const changes: IdentityChange[] = [];
    const patch: CultivarUpdateRequest = {};
    if (cultivar.is_brs !== raw.is_brs) {
      changes.push({ field: "is_brs", from: cultivar.is_brs, to: raw.is_brs });
      patch.is_brs = raw.is_brs;
    }
    if ((cultivar.species ?? null) !== fileSpecies) {
      changes.push({ field: "species", from: cultivar.species ?? null, to: fileSpecies });
      // Para o PATCH species null quer dizer "deixe como está"; só a string vazia limpa.
      patch.species = fileSpecies ?? "";
    }
    let detailsAction: PlannedEntry["detailsAction"] = null;
    if (details) {
      if (!current) detailsAction = "create";
      else if (detailsSignature(toDetailsRequest(current)) !== detailsSignature(details)) detailsAction = "update";
    }
    if (changes.length === 0 && !detailsAction) {
      plan.unchanged += 1;
      continue;
    }
    plan.entries.push({
      key, name: cultivar.name, existing: cultivar, create: null, patch: changes.length ? patch : null,
      changes, details: detailsAction ? details : null, detailsAction, nearMiss: null,
    });
  }
  return plan;
}

/** A entrada do arquivo para esta cultivar, senão a única entrada (cópia de outra cultivar). */
export function pickEntryForCultivar(entries: RawEntry[], cultivarName: string): EntryPick {
  if (entries.length === 0) return { error: "empty" };
  const key = nameKey(cultivarName);
  const same = entries.find((e) => typeof e.name === "string" && nameKey(e.name) === key);
  if (same) return { entry: same, sameName: true };
  if (entries.length === 1) return { entry: entries[0], sameName: false };
  return { error: "noMatch" };
}

/** Ao contrário do preenchimento do Pasto Certo, campo que o arquivo não tem fica como está; só os alterados são marcados. */
export function applyFileDetails(
  form: DetailsForm,
  partial: Partial<CultivarDetailsRequest>,
): { form: DetailsForm; filled: Set<DetailsField> } {
  const next: DetailsForm = { ...form };
  const filled = new Set<DetailsField>();
  const set = (key: DetailsField, value: unknown) => {
    if (JSON.stringify(next[key]) === JSON.stringify(value)) return;
    (next as Record<string, unknown>)[key] = value;
    filled.add(key);
  };
  for (const key of Object.keys(partial) as DetailsField[]) {
    const value = partial[key];
    if ((RANGE_KEYS as readonly string[]).includes(key)) set(key, (value as NumericRange | null) ?? emptyRange());
    else set(key, value);
  }
  return { form: next, filled };
}
