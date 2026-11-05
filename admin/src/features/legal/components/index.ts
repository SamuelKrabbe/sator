// Rotas lazy ficam fora deste barrel: código eager o importa, e um reexport as devolve ao chunk
// de entrada e a divisão não gera chunk.
export * from "./AcceptTerms";
export * from "./TermsUpdateDialog";
