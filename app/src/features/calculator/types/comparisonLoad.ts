import type { ComparisonEntry } from './comparison';

/** Passado a /comparison pelo router state quando um par guardado é aberto de outro lugar. */
export interface ComparisonLoad {
  entries: [ComparisonEntry, ComparisonEntry];
}
