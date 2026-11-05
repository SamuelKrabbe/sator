import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type {
  CompareMode,
  DateRange,
  Dimension,
  Metric,
  RangePreset,
  ReportFilters,
  ReportQuery,
} from "../types/report";
import { resolveRange, saoPauloToday } from "./dateRange";

const PRESETS: readonly RangePreset[] = ["thisMonth", "lastMonth", "thisYear", "last12Months", "custom"];
export const DIMENSIONS: readonly Dimension[] = ["partner", "code", "brand", "city", "state", "cultivar", "client"];
export const METRICS: readonly Metric[] = ["count", "volume_kg", "value_brl", "value_usd"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Parceiro por padrão: o vendedor é quem o staff procura e, ao contrário de um código, a linha dele detalha.
const DEFAULTS = { range: "thisMonth", compare: "previous", dim: "partner", sort: "count" } as const;

function oneOf<T extends string>(allowed: readonly T[], value: string | null, fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function page(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export interface ReportParams {
  preset: RangePreset;
  custom: { from: string; to: string };
  compareWith: CompareMode;
  filters: ReportFilters;
  dimension: Dimension;
  metric: Metric;
  page: number;
  listPage: number;
  range: DateRange;
  query: ReportQuery;
  setPreset: (preset: RangePreset) => void;
  setCustom: (custom: { from: string; to: string }) => void;
  setCompareWith: (mode: CompareMode) => void;
  setFilter: (key: keyof ReportFilters, value: string) => void;
  setDimension: (dimension: Dimension) => void;
  setMetric: (metric: Metric) => void;
  setPage: (page: number) => void;
  setListPage: (page: number) => void;
}

const FILTER_PARAM: Record<keyof ReportFilters, string> = {
  brandId: "brand",
  partnerId: "partner",
  state: "state",
  client: "client",
};

/** A URL é o estado, para uma visão filtrada poder ser recarregada ou enviada a um colega.
    Os padrões ficam fora dela para o link continuar curto. */
export function useReportParams(): ReportParams {
  const [search, setSearch] = useSearchParams();
  const [today] = useState(() => saoPauloToday());

  const preset = oneOf(PRESETS, search.get("range"), DEFAULTS.range);
  const rawFrom = search.get("from") ?? "";
  const rawTo = search.get("to") ?? "";
  const custom = useMemo(
    () => ({ from: DATE.test(rawFrom) ? rawFrom : "", to: DATE.test(rawTo) ? rawTo : "" }),
    [rawFrom, rawTo],
  );
  const compareWith = oneOf<CompareMode>(["previous", "yearAgo"], search.get("compare"), DEFAULTS.compare);
  const dimension = oneOf(DIMENSIONS, search.get("dim"), DEFAULTS.dim);
  const metric = oneOf(METRICS, search.get("sort"), DEFAULTS.sort);
  const pageNumber = page(search.get("page"));
  const listPage = page(search.get("lpage"));

  const brandId = search.get("brand") ?? "";
  const partnerId = search.get("partner") ?? "";
  const state = search.get("state") ?? "";
  const client = search.get("client") ?? "";
  const filters = useMemo<ReportFilters>(
    () => ({ brandId, partnerId, state, client }),
    [brandId, partnerId, state, client],
  );

  const range = useMemo(
    () => resolveRange(preset, today, custom, compareWith),
    [preset, today, custom, compareWith],
  );
  const query = useMemo<ReportQuery>(() => ({ ...range, filters }), [range, filters]);

  const update = useCallback(
    (change: (next: URLSearchParams) => void, resetPages = true) => {
      setSearch(
        (prev) => {
          const next = new URLSearchParams(prev);
          change(next);
          if (resetPages) {
            next.delete("page");
            next.delete("lpage");
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearch],
  );

  const setOrDelete = (next: URLSearchParams, key: string, value: string, fallback = "") => {
    if (value === fallback) next.delete(key);
    else next.set(key, value);
  };

  const setPreset = useCallback(
    (value: RangePreset) =>
      update((next) => {
        setOrDelete(next, "range", value, DEFAULTS.range);
        if (value === "custom") {
          // Semeado com o período na tela para escolher "Personalizado" começar de algo real.
          if (!next.get("from") || !next.get("to")) {
            next.set("from", range.from);
            next.set("to", range.to);
          }
        } else {
          next.delete("from");
          next.delete("to");
        }
      }),
    [update, range.from, range.to],
  );

  const setCustom = useCallback(
    (value: { from: string; to: string }) =>
      update((next) => {
        next.set("range", "custom");
        next.set("from", value.from);
        next.set("to", value.to);
      }),
    [update],
  );

  const setCompareWith = useCallback(
    (value: CompareMode) => update((next) => setOrDelete(next, "compare", value, DEFAULTS.compare)),
    [update],
  );

  const setFilter = useCallback(
    (key: keyof ReportFilters, value: string) => update((next) => setOrDelete(next, FILTER_PARAM[key], value)),
    [update],
  );

  const setDimension = useCallback(
    (value: Dimension) =>
      update((next) => {
        setOrDelete(next, "dim", value, DEFAULTS.dim);
        next.delete("page");
      }, false),
    [update],
  );

  const setMetric = useCallback(
    (value: Metric) =>
      update((next) => {
        setOrDelete(next, "sort", value, DEFAULTS.sort);
        next.delete("page");
      }, false),
    [update],
  );

  const setPage = useCallback(
    (value: number) => update((next) => setOrDelete(next, "page", String(value), "1"), false),
    [update],
  );

  const setListPage = useCallback(
    (value: number) => update((next) => setOrDelete(next, "lpage", String(value), "1"), false),
    [update],
  );

  return {
    preset, custom, compareWith, filters, dimension, metric,
    page: pageNumber, listPage, range, query,
    setPreset, setCustom, setCompareWith, setFilter, setDimension, setMetric, setPage, setListPage,
  };
}
