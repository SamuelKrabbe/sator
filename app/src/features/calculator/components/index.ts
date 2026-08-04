// Route components loaded lazily by App.tsx are deliberately absent from
// this barrel: eager code imports the barrel, so a re-export here puts them
// back in the entry chunk and the lazy() boundary yields no chunk at all.
export * from './ComparisonCard';
export * from './GeneratePDFDialog';
export * from './NumericField';
export * from './NumericFields';
export * from './PdfPreviewDialog';
export * from './SPVCalculator';
export * from './SPVResult';
