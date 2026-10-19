import type { DictKey } from "@/i18n";
import type { Dimension, Metric } from "../types/report";

export const DIMENSION_KEYS: Record<Dimension, DictKey> = {
  brand: "reports.dimBrand",
  partner: "reports.dimPartner",
  code: "reports.dimCode",
  city: "reports.dimCity",
  state: "reports.dimState",
  cultivar: "reports.dimCultivar",
  client: "reports.dimClient",
};

export const METRIC_KEYS: Record<Metric, DictKey> = {
  count: "reports.cardCount",
  volume_kg: "reports.cardVolume",
  value_brl: "reports.cardValueBrl",
  value_usd: "reports.cardValueUsd",
};
