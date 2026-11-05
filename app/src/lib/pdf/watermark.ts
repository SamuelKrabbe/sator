import type { WatermarkData } from './types';

export function resolveWatermark(
  cultivarIsBrs: boolean,
  sessionWatermark: WatermarkData,
  brsWatermark: WatermarkData | null
): WatermarkData | null {
  if (!cultivarIsBrs) return sessionWatermark;
  if (!brsWatermark) return null;
  // Um relatório BRS leva a marca da licenciada, mas ainda é emitido pelo parceiro do
  // usuário logado: só o logo da marca é trocado.
  return {
    partnerLogoUrl: sessionWatermark.partnerLogoUrl,
    partnerWebsiteUrl: sessionWatermark.partnerWebsiteUrl,
    partnerBrandLogoUrl: brsWatermark.partnerBrandLogoUrl,
  };
}
