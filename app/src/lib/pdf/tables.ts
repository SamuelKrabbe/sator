import type { UserOptions } from 'jspdf-autotable';
import type { jsPDF } from 'jspdf';
import type { Padding, PdfLayoutSpec } from './layout';
import { PDF_COLORS } from './chrome';
import { formatValue } from '@/utils/formatting';
import type { DictKey, Language } from '@/i18n';
import type { FormState } from '@/features/calculator';

// O que toda tabela de relatório divide. As margens reservam o rodapé, para uma tabela
// que quebra de página não invadi-lo.
export function tableBase(layout: PdfLayoutSpec): Pick<UserOptions, 'theme' | 'rowPageBreak' | 'showHead' | 'margin' | 'alternateRowStyles' | 'styles'> {
  return {
    theme: 'plain',
    // Uma linha dividida entre páginas deixa o rótulo numa e o valor na outra.
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    margin: { left: layout.table.margin, right: layout.table.margin, top: layout.pageTopY, bottom: layout.bottomReserve },
    ...(layout.table.zebra ? { alternateRowStyles: { fillColor: PDF_COLORS.neutral } } : {}),
    // Um hairline sob cada linha em vez de preenchimento: mais quieto numa tela pequena.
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

// Quanto de página a tabela precisa abaixo do título para começar ali: cabeçalho e primeira
// linha. O autoTable leva o resto; larguras são as finais das colunas, com padding.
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

// A entrada de um cálculo reverso: o kg/ha abaixo é derivado, então o relatório diz de onde.
export function targetRow(
  form: Pick<FormState, 'plantTarget' | 'plantationMethod'>,
  t: (key: DictKey, params?: Record<string, string | number>) => string,
  language: Language,
  locale: string,
): string[] {
  const unit = form.plantationMethod === 'throw' ? t('calculator.unitM2') : t('calculator.unitLinearM');
  return [t('pdf.target'), t('calculator.targetValue', { value: formatValue(form.plantTarget, locale, language), unit })];
}
