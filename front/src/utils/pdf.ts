import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { FormState, Result } from '@/types/index';

declare module 'jspdf' {
  interface jsPDF {
    lastAutoTable: {
      finalY: number;
    };
  }
}

export async function generateAndDownloadPDF(
  result: Result | null,
  form: FormState
) {
  if (!result) {
    alert('Faça o cálculo antes de gerar o PDF.')
    return
  }

  const clientName = prompt('Digite o nome do cliente (opcional):') || ''
  const doc = new jsPDF()

  // Paleta de cores
  const colors = {
    primary: [198, 232, 208] as [number, number, number],      // #C6E8D0 - Verde principal
    primaryDark: [156, 203, 171] as [number, number, number],   // Tom mais escuro do verde
    neutral: [248, 249, 250] as [number, number, number],       // Cinza muito claro
    neutralMedium: [233, 236, 239] as [number, number, number], // Cinza claro
    text: [52, 58, 64] as [number, number, number],             // Cinza escuro para textos
    textLight: [108, 117, 125] as [number, number, number],     // Cinza médio para textos secundários
    white: [255, 255, 255] as [number, number, number]
  }

  // Header com cor primária suave
  doc.setFillColor(...colors.primary)
  doc.rect(0, 0, 210, 40, 'F')

  // Title
  doc.setTextColor(...colors.text)
  doc.setFontSize(22)
  doc.setFont('helvetica', 'bold')
  doc.text('Relatório SPV', 105, 18, { align: 'center' })

  if (clientName) {
    doc.setFontSize(11)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...colors.textLight)
    doc.text(`Cliente: ${clientName}`, 105, 27, { align: 'center' })
  }

  doc.setTextColor(...colors.textLight)
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'normal')
  doc.text(`Data de emissão: ${new Date().toLocaleDateString('pt-BR')}`, 105, 35, { align: 'center' })

  let currentY = 50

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
        ? [['Espaçamento entre Linhas', `${form.plantationLineSpacing} cm`]]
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
      0: { cellWidth: 85, fontStyle: 'bold', textColor: colors.textLight },
      1: { cellWidth: 'auto' }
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
      ['Pureza', `${form.purityPoint}%`],
      ['Viabilidade', `${form.viability}%`],
      ['Germinação', `${form.germination}%`],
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
      0: { cellWidth: 85, fontStyle: 'bold', textColor: colors.textLight },
      1: { cellWidth: 'auto', halign: 'center' }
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
      ['Peso por Hectare', `${form.weightPerHectare} kg`],
      ['Preço por Kg', `R$ ${parseFloat(form.pricePerKg).toFixed(2)}`],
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
      0: { cellWidth: 85, fontStyle: 'bold', textColor: colors.textLight },
      1: { cellWidth: 'auto', halign: 'right' }
    },
    alternateRowStyles: {
      fillColor: colors.neutral
    },
    margin: { left: 14, right: 14 },
  })

  // Results - Destaque com verde principal
  currentY = doc.lastAutoTable.finalY + 10
  doc.setFillColor(...colors.primary)
  doc.rect(10, currentY - 5, 190, 9, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text('Resultados Calculados', 14, currentY)

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Métrica', 'Valor']],
    body: [
      ...(form.plantationMethod === 'throw'
        ? [
          ['Sementes Puras e Viáveis por m²', result.pureAndViableSeedsPerM2],
          ['Plantas Estabelecidas por m²', result.establishedPlantsPerM2],
        ]
        : [
          ['Sementes Puras e Viáveis por Metro Linear', result.pureAndViableSeedsPerLinearM],
          ['Plantas Estabelecidas por Metro Linear', result.establishedPlantsPerLinearM],
        ]),
      ['Investimento por Hectare', `R$ ${result.investmentPerHectare.toFixed(2)}`],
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
      1: { cellWidth: 'auto', halign: 'center', fontStyle: 'bold', textColor: colors.text }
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

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5)
  const cultivarSlug = form.cultivarName.toLowerCase().replace(/\s+/g, '-') || 'cultivar'
  const methodSlug = form.plantationMethod === 'throw' ? 'lanco' : 'linha'
  const filename = `relatório-spv_${cultivarSlug}_${methodSlug}_${timestamp}.pdf`

  doc.save(filename)
}
