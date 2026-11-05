// Rotas e diálogos lazy ficam fora deste barrel: código eager o importa, e um re-export os
// devolve ao chunk de entrada. O export só de tipo é apagado.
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
