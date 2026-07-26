import type { WatermarkData } from './types';

export function resolveWatermark(
  cultivarIsBrs: boolean,
  sessionWatermark: WatermarkData,
  brsWatermark: WatermarkData | null
): WatermarkData | null {
  if (!cultivarIsBrs) return sessionWatermark;
  return brsWatermark;
}
