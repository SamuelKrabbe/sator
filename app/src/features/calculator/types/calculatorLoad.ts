// Handed to the calculator through router state when another route changes what it shows.
export type CalculatorLoad =
  | { kind: 'cultivar'; cultivarName: string }
  | { kind: 'edit'; entryId: string };
