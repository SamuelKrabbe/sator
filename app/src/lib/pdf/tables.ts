import type { UserOptions } from 'jspdf-autotable';
import type { jsPDF } from 'jspdf';
import type { Padding, PdfLayoutSpec } from './layout';
import { PDF_COLORS } from './chrome';
import { formatValue } from '@/utils/formatting';
import type { DictKey, Language } from '@/i18n';
import type { FormState } from '@/features/calculator';

// What every table of a report shares. Margins reserve the footer, so a table that
// breaks onto another page cannot run into it.
export function tableBase(layout: PdfLayoutSpec): Pick<UserOptions, 'theme' | 'rowPageBreak' | 'showHead' | 'margin' | 'alternateRowStyles' | 'styles'> {
  return {
    theme: 'plain',
    // A row split across pages leaves its label on one page and its value on the other.
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    margin: { left: layout.table.margin, right: layout.table.margin, top: layout.pageTopY, bottom: layout.bottomReserve },
    ...(layout.table.zebra ? { alternateRowStyles: { fillColor: PDF_COLORS.neutral } } : {}),
    // A hairline under each row rather than a fill: quieter on a small screen.
    ...(layout.table.dividers ? { styles: { lineWidth: { bottom: 0.2 }, lineColor: PDF_COLORS.neutralMedium } } : {}),
  }
}

const MM_PER_PT = 25.4 / 72;

function padOf(pad: Padding) {
  return typeof pad === 'number' ? { top: pad, bottom: pad, left: pad, right: pad } : pad;
}

interface RowShape {
  cells: string[];
  fontSize: number;
  pad: Padding;
}

function rowHeight(doc: jsPDF, row: RowShape, widths: number[]): number {
  const pad = padOf(row.pad);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(row.fontSize);
  const lines = Math.max(
    ...row.cells.map((cell, i) => doc.splitTextToSize(cell, Math.max(widths[i] - pad.left - pad.right, 1)).length),
  );
  return lines * row.fontSize * doc.getLineHeightFactor() * MM_PER_PT + pad.top + pad.bottom;
}

// How much page a table must have below its title before it may start there: the head
// and the first row. autoTable carries the rest over, so asking for the whole table
// only leaves the page blank. Widths are the final column widths, padding included.
export function tableStartNeed(
  doc: jsPDF,
  widths: number[],
  first: RowShape,
  head?: RowShape,
): number {
  const font = doc.getFont();
  const size = doc.getFontSize();
  const need = rowHeight(doc, first, widths) + (head ? rowHeight(doc, head, widths) : 0);
  doc.setFont(font.fontName, font.fontStyle);
  doc.setFontSize(size);
  return need;
}

// A reverse calculation's input: kg/ha below it is derived, so the report states what it was derived from.
export function targetRow(
  form: Pick<FormState, 'plantTarget' | 'plantationMethod'>,
  t: (key: DictKey, params?: Record<string, string | number>) => string,
  language: Language,
  locale: string,
): string[] {
  const unit = form.plantationMethod === 'throw' ? t('calculator.unitM2') : t('calculator.unitLinearM');
  return [t('pdf.target'), t('calculator.targetValue', { value: formatValue(form.plantTarget, locale, language), unit })];
}
