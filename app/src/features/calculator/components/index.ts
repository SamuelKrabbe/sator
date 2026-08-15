// Route components and on-demand dialogs are deliberately absent from this
// barrel: eager code imports it, so a re-export here puts them back in the
// entry chunk and their lazy() boundaries yield no chunk at all. The
// ClientData re-export below is type-only, which the build erases, so it
// costs nothing.
export type { ClientData } from './GeneratePDFDialog';

export * from './ComparisonCard';
export * from './ComparisonDashboard';
export * from './ComparisonDetails';
export * from './ComparisonReport';
export * from './ComparisonSubjects';
export * from './ComparisonVerdict';
export * from './comparisonFormat';
export * from './NumericField';
export * from './NumericFields';
export * from './SPVCalculator';
export * from './SPVResult';
