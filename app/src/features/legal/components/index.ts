// Rotas lazy ficam fora deste barrel: código eager o importa, então reexportá-las as põe
// de volta no chunk de entrada e o split não gera chunk.
export * from "./AcceptTerms";
export * from "./TermsUpdateDialog";
