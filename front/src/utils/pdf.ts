import type { FormState, Result } from '@/types/index';
import { formatValue, formatPercentage, formatCurrency } from '@/utils/formatting';

async function fetchImage(path: string): Promise<string> {
  const res = await fetch(path)
  const blob = await res.blob()
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.readAsDataURL(blob)
  })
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

  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const doc = new jsPDF()

  const colors = {
    primary: [198, 232, 208] as [number, number, number],
    primaryDark: [156, 203, 171] as [number, number, number],
    neutral: [248, 249, 250] as [number, number, number],
    neutralMedium: [233, 236, 239] as [number, number, number],
    text: [52, 58, 64] as [number, number, number],
    textLight: [108, 117, 125] as [number, number, number],
    white: [255, 255, 255] as [number, number, number]
  }

  const pageWidth = doc.internal.pageSize.width
  const pageHeight = doc.internal.pageSize.height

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

  // Watermark
  let mhmW = 80
  const mhmH = 28
  let bassoW = 68
  const bassoH = 28
  const spacing = 20

  const totalH = mhmH + spacing + bassoH
  const startY = (pageHeight - totalH) / 2

  try {
    const mhmData = await fetchImage('/logos/mhm/mhm_160.png')
    doc.saveGraphicsState()
    doc.setGState(doc.GState({ opacity: 0.07 }))
    doc.addImage(mhmData, 'PNG', (pageWidth - mhmW) / 2, startY, mhmW, mhmH)
    doc.restoreGraphicsState()
  } catch (e) {
    console.warn('Could not load MHM watermark:', e)
  }

  try {
    const bassoData = await fetchImage('/logos/basso/basso_160.png')
    doc.saveGraphicsState()
    doc.setGState(doc.GState({ opacity: 0.07 }))
    doc.addImage(bassoData, 'PNG', (pageWidth - bassoW) / 2, startY + mhmH + spacing, bassoW, bassoH)
    doc.restoreGraphicsState()
  } catch (e) {
    console.warn('Could not load Basso watermark:', e)
  }

  // Footer
  const footerY = pageHeight - 18

  // Footer separator line
  doc.setDrawColor(...colors.primaryDark)
  doc.setLineWidth(0.4)
  doc.line(14, footerY - 5, 196, footerY - 5)

  // Footer background strip
  doc.setFillColor(...colors.neutral)
  doc.rect(0, footerY - 4, 210, 22, 'F')

  // Logos side by side, centered with gap
  const logoH = 10
  const logoY = footerY - 1
  const gap = 7
  mhmW = 28.5
  bassoW = 24
  const totalW = mhmW + gap + bassoW
  const startX = (210 - totalW) / 2

  try {
    const mhmData = await fetchImage('/logos/mhm/mhm_160.png')
    doc.addImage(mhmData, 'PNG', startX, logoY, mhmW, logoH)
  } catch (e) {
    console.warn('Could not load MHM logo:', e)
  }

  try {
    const bassoData = await fetchImage('/logos/basso/basso_160.png')
    doc.addImage(bassoData, 'PNG', startX + mhmW + gap, logoY, bassoW, logoH)
  } catch (e) {
    console.warn('Could not load Basso logo:', e)
  }

  // Bottom text
  doc.setFontSize(7.5)
  doc.setTextColor(...colors.textLight)
  doc.setFont('helvetica', 'normal')
  doc.text('Calculadora SPV · Documento gerado automaticamente', 105, footerY + 14, { align: 'center' })

  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const timestamp = `${day}-${month}-${year}`
  const cultivarSlug = form.cultivarName.toLowerCase().replace(/\s+/g, '-') || 'cultivar'
  const methodSlug = form.plantationMethod === 'throw' ? 'lanço' : 'linha'

  const { clientName, farmName } = clientData
  const nameParts = [clientName, farmName].filter(Boolean)

  const filename = nameParts.length > 0
    ? `relatório-spv_${nameParts.join('_')}_${timestamp}.pdf`
    : `relatório-spv_${cultivarSlug}_${methodSlug}_${timestamp}.pdf`

  doc.save(filename)
  return Promise.resolve()
}
