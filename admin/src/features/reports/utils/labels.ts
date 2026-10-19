import type { DictKey } from "@/i18n";
import type { Dimension, Metric, NegotiationDelivery, NegotiationFormat } from "../types/report";
import type { UsageDimension } from "../types/usage";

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

export const USAGE_DIMENSION_KEYS: Record<UsageDimension, DictKey> = {
  city: "reports.dimCity",
  state: "reports.dimState",
  brand: "reports.dimBrand",
  partner: "reports.dimPartner",
  code: "reports.dimCode",
  device_type: "reports.dimDeviceType",
  os: "reports.dimOs",
};

export const FORMAT_KEYS: Record<NegotiationFormat, DictKey> = {
  pdf: "reports.formatPdf",
  summary: "reports.formatSummary",
};

export const DELIVERY_KEYS: Record<NegotiationDelivery, DictKey> = {
  shared: "reports.deliveryShared",
  downloaded: "reports.deliveryDownloaded",
  copied: "reports.deliveryCopied",
};

export const DELIVERED_AT_KEYS: Record<NegotiationFormat, Record<NegotiationDelivery, DictKey>> = {
  pdf: { shared: "reports.detailSentAt", downloaded: "reports.detailDownloadedAt", copied: "reports.detailSentAt" },
  summary: { shared: "reports.detailSummarySentAt", downloaded: "reports.detailSummarySentAt", copied: "reports.detailSummaryCopiedAt" },
};
