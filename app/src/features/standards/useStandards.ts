import { useStandardsContext } from "./context/StandardsContext";

/**
 * Um bootstrap e um listener SSE para o app inteiro: isto rodava por ponto de uso,
 * e são dois.
 */
export const useStandards = useStandardsContext;
