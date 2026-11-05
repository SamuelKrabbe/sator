/** A barra fixa tem 80dp, então todo container de rolagem por baixo reserva esta altura à mão. */
export const MOBILE_NAV_HEIGHT = "80px";

/** Um elemento fixed não sofre o padding dos ancestrais, então a barra tem o próprio inset
    inferior, e quem desvia da barra também precisa desviar do inset. */
export const MOBILE_NAV_TOTAL_HEIGHT = `calc(${MOBILE_NAV_HEIGHT} + env(safe-area-inset-bottom))`;

/** O FAB do M3 tem 56dp; abaixo de md o conteúdo reserva essa altura mais um espaço para a última
    linha rolar livre dele. */
export const FAB_SIZE = "56px";
