import type { ComparisonEntry } from './comparison';

// Handed to /comparison through router state when a stored pair is opened from elsewhere.
export interface ComparisonLoad {
  entries: [ComparisonEntry, ComparisonEntry];
}
