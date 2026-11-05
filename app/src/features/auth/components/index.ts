// Rotas lazy ficam fora deste barrel: código eager o importa, então um re-export as
// devolve ao chunk de entrada e o split não gera chunk.
export * from "./AccountPanel";
export * from "./GuestRoute";
export * from "./ProtectedRoute";
export * from "./SignIn";
