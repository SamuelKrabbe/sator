import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { FormState, Result } from '@/types/index';
import { parseNumber } from '@/utils/numbers';
import { toLocaleFormat } from '@/utils/formatting';

declare module 'jspdf' {
  interface jsPDF {
    lastAutoTable: {
      finalY: number;
    };
  }
}

export async function generateAndDownloadPDF(
  result: Result | null,
  form: FormState,
  clientData: { clientName: string; farmName: string }
) {
  if (!result) {
    alert('Faça o cálculo antes de gerar o PDF.')
    return
  }

  const doc = new jsPDF()

  const colors = {
    primary: [198, 232, 208] as [number, number, number],      // #C6E8D0 - Verde principal
    primaryDark: [156, 203, 171] as [number, number, number],   // Tom mais escuro do verde
    neutral: [248, 249, 250] as [number, number, number],       // Cinza muito claro
    neutralMedium: [233, 236, 239] as [number, number, number], // Cinza claro
    text: [52, 58, 64] as [number, number, number],             // Cinza escuro para textos
    textLight: [108, 117, 125] as [number, number, number],     // Cinza médio para textos secundários
    white: [255, 255, 255] as [number, number, number]
  }

  // Helper function to safely format numeric values
  const formatValue = (value: string | number, suffix = ''): string => {
    const num = typeof value === 'string' ? parseNumber(value) : value;
    if (Number.isNaN(num)) return '-';
    return toLocaleFormat(num, 'pt-BR') + suffix;
  };

  // Helper function to format currency
  const formatCurrency = (value: string | number): string => {
    const num = typeof value === 'string' ? parseNumber(value) : value;
    if (Number.isNaN(num)) return 'R$ -';
    return 'R$ ' + num.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  };

  // Helper function to format percentage
  const formatPercentage = (value: string | number): string => {
    const num = typeof value === 'string' ? parseNumber(value) : value;
    if (Number.isNaN(num)) return '-';
    return toLocaleFormat(num, 'pt-BR') + '%';
  };

  // Professional Header with gradient effect
  doc.setFillColor(...colors.primary)
  doc.rect(0, 0, 210, 50, 'F')

  // Accent bar
  doc.setFillColor(...colors.primaryDark)
  doc.rect(0, 0, 210, 8, 'F')

  // Company/System name
  doc.setTextColor(...colors.text)
  doc.setFontSize(24)
  doc.setFont('helvetica', 'bold')
  doc.text('RELATÓRIO SPV', 14, 22)

  // Subtitle
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...colors.textLight)
  doc.text('Análise de Sementes Puras e Viáveis', 14, 29)

  // Client information box (right side)
  if (clientData.clientName || clientData.farmName) {
    const boxX = 120
    const boxY = 14

    doc.setDrawColor(...colors.primaryDark)
    doc.setLineWidth(0.5)
    doc.roundedRect(boxX, boxY, 76, 28, 2, 2, 'S')

    doc.setFontSize(8)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...colors.text)

    let infoY = boxY + 6

    if (clientData.clientName) {
      doc.text('CLIENTE', boxX + 3, infoY)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.text(clientData.clientName, boxX + 3, infoY + 5)
      infoY += 11
    }

    if (clientData.farmName) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.text('FAZENDA', boxX + 3, infoY)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.text(clientData.farmName, boxX + 3, infoY + 5)
    }
  }

  // Date
  doc.setTextColor(...colors.textLight)
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  const now = new Date()
  const dateStr = now.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  })
  const timeStr = now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit'
  })
  doc.text(`Emitido em ${dateStr} às ${timeStr}`, 14, 45)

  let currentY = 60

  // Cultivation Info
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text('Dados da Cultivar', 14, currentY)

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Campo', 'Valor']],
    body: [
      ['Nome da Cultivar', form.cultivarName || '-'],
      ['Linha', form.cultivarLine === 'podium' ? 'Podium' : form.cultivarLine === 'golden' ? 'Golden' : '-'],
      ['Método de Plantio', form.plantationMethod === 'throw' ? 'A Lanço' : 'Em Linha'],
      ...(form.plantationMethod === 'inline'
        ? [['Espaçamento entre Linhas', formatValue(form.plantationLineSpacing, ' cm')]]
        : []),
    ],
    theme: 'plain',
    headStyles: {
      fillColor: colors.neutralMedium,
      textColor: colors.text,
      fontSize: 9,
      fontStyle: 'bold',
      halign: 'left',
      cellPadding: 3
    },
    bodyStyles: {
      fontSize: 9,
      textColor: colors.text,
      cellPadding: 2.5
    },
    columnStyles: {
      0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight },
      1: { cellWidth: 'auto', halign: 'left' }
    },
    alternateRowStyles: {
      fillColor: colors.neutral
    },
    margin: { left: 14, right: 14 },
  })

  // Seed Quality
  currentY = doc.lastAutoTable.finalY + 10
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text('Qualidade das Sementes', 14, currentY)

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Parâmetro', 'Valor']],
    body: [
      ['Pureza', formatPercentage(form.purityPoint)],
      ['Viabilidade', formatPercentage(form.viability)],
      ['Pegamento de Planta', formatPercentage(form.germination)],
    ],
    theme: 'plain',
    headStyles: {
      fillColor: colors.neutralMedium,
      textColor: colors.text,
      fontSize: 9,
      fontStyle: 'bold',
      halign: 'left',
      cellPadding: 3
    },
    bodyStyles: {
      fontSize: 9,
      textColor: colors.text,
      cellPadding: 2.5
    },
    columnStyles: {
      0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight },
      1: { cellWidth: 'auto', halign: 'left' }
    },
    alternateRowStyles: {
      fillColor: colors.neutral
    },
    margin: { left: 14, right: 14 },
  })

  // Economic Info
  currentY = doc.lastAutoTable.finalY + 10
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text('Informações Econômicas', 14, currentY)

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Campo', 'Valor']],
    body: [
      ['Peso por Hectare', formatValue(form.weightPerHectare, ' kg')],
      ['Preço por Kg', formatCurrency(form.pricePerKg)],
    ],
    theme: 'plain',
    headStyles: {
      fillColor: colors.neutralMedium,
      textColor: colors.text,
      fontSize: 9,
      fontStyle: 'bold',
      halign: 'left',
      cellPadding: 3
    },
    bodyStyles: {
      fontSize: 9,
      textColor: colors.text,
      cellPadding: 2.5
    },
    columnStyles: {
      0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight },
      1: { cellWidth: 'auto', halign: 'left' }
    },
    alternateRowStyles: {
      fillColor: colors.neutral
    },
    margin: { left: 14, right: 14 },
  })

  // Results
  currentY = doc.lastAutoTable.finalY + 10
  doc.setFillColor(...colors.primary)
  doc.rect(10, currentY - 5, 190, 9, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text('Resultados Calculados', 14, currentY)

  autoTable(doc, {
    startY: currentY + 4,
    head: [['Métrica', 'Valor']],
    body: [
      ...(form.plantationMethod === 'throw'
        ? [
          ['Sementes Puras e Viáveis por m²', formatValue(result.pureAndViableSeedsPerM2)],
          ['Plantas Estabelecidas por m²', formatValue(result.establishedPlantsPerM2)],
        ]
        : [
          ['Sementes Puras e Viáveis por Metro Linear', formatValue(result.pureAndViableSeedsPerLinearM)],
          ['Plantas Estabelecidas por Metro Linear', formatValue(result.establishedPlantsPerLinearM)],
        ]),
      ['Investimento por Hectare', formatCurrency(result.investmentPerHectare)],
    ],
    theme: 'plain',
    headStyles: {
      fillColor: colors.primaryDark,
      textColor: colors.text,
      fontSize: 9,
      fontStyle: 'bold',
      halign: 'left',
      cellPadding: 3
    },
    bodyStyles: {
      fontSize: 9,
      textColor: colors.text,
      cellPadding: 2.5
    },
    columnStyles: {
      0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight },
      1: { cellWidth: 'auto', halign: 'left', fontStyle: 'bold', textColor: colors.text }
    },
    alternateRowStyles: {
      fillColor: colors.neutral
    },
    margin: { left: 14, right: 14 },
  })

  // Footer
  const pageHeight = doc.internal.pageSize.height
  doc.setFontSize(8)
  doc.setTextColor(...colors.textLight)
  doc.setFont('helvetica', 'normal')
  doc.text('Calculadora SPV - Documento gerado automaticamente', 105, pageHeight - 10, { align: 'center' })

  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  const seconds = String(now.getSeconds()).padStart(2, '0')
  const timestamp = `${year}-${month}-${day}T${hours}-${minutes}-${seconds}`
  const cultivarSlug = form.cultivarName.toLowerCase().replace(/\s+/g, '-') || 'cultivar'
  const methodSlug = form.plantationMethod === 'throw' ? 'lanco' : 'linha'
  const filename = `relatório-spv_${cultivarSlug}_${methodSlug}_${timestamp}.pdf`

  doc.save(filename)
}
