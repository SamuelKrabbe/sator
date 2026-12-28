/** A barra de navegação do M3 tem 80dp. É position: fixed, então tudo que ficaria
 * por baixo dela reserva esta altura à mão. */
export const NAV_BAR_HEIGHT = "80px";

/** Elemento fixo ignora o padding dos ancestrais, então a barra tem o próprio inset
 * inferior; quem libera a barra tem de liberar o inset também. */
export const NAV_BAR_TOTAL_HEIGHT = `calc(${NAV_BAR_HEIGHT} + env(safe-area-inset-bottom))`;

/** Larguras do rail e do drawer padrão do M3. Os dois estão no fluxo, então, ao
 * contrário da barra, não há conta de inset. */
export const NAV_RAIL_WIDTH = "80px";

/** Dividida pelo Header, dono da altura, e pelo rail/drawer que grudam abaixo dele,
 * para os dois não divergirem de novo. */
export const HEADER_HEIGHT = { base: "60px", md: "72px" };

/** O cabeçalho reserva o inset de cima com padding, então o que gruda na sua borda de
 * baixo conta esse inset também, como NAV_BAR_TOTAL_HEIGHT. */
export const HEADER_TOTAL_HEIGHT_MD = `calc(${HEADER_HEIGHT.md} + env(safe-area-inset-top))`;

/** Para o que gruda abaixo do cabeçalho em toda largura, não só a partir de md. */
export const HEADER_TOTAL_HEIGHT = {
  base: `calc(${HEADER_HEIGHT.base} + env(safe-area-inset-top))`,
  md: HEADER_TOTAL_HEIGHT_MD,
};

/** Painel lateral no desktop: gruda um respiro abaixo do cabeçalho e rola por dentro
 * quando não cabe na janela. */
export const SIDE_PANE_TOP = `calc(${HEADER_TOTAL_HEIGHT_MD} + 1rem)`;
export const SIDE_PANE_MAX_HEIGHT = `calc(100dvh - ${HEADER_TOTAL_HEIGHT_MD} - 2rem)`;
