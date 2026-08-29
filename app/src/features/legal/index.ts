// documents.ts stays out: eager code imports this barrel, and a re-export puts
// the six raw .md files back in the entry chunk.
export * from "./components";
export * from "./version";
export * from "./hooks";
