// Lazy routes and dialogs stay out of this barrel: eager code imports it, so a
// re-export puts them back in the entry chunk. The type-only export is erased.
export type { ClientData } from './GeneratePDFDialog';

export * from './CalculationTrace';
export * from './ComparisonCard';
export * from './ComparisonDashboard';
export * from './ComparisonDetails';
export * from './ComparisonReport';
export * from './ComparisonSubjects';
export * from './ComparisonVerdict';
export * from './NumericField';
export * from './NumericFields';
export * from './SPVCalculator';
export * from './SPVResult';
