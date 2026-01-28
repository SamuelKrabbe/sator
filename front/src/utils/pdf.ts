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

  const doc = new jsPDF()

  // Title
  doc.setFontSize(18)
  doc.text('Relatório SPV', 105, 20, { align: 'center' })

  // Cultivation Info Section
  doc.setFontSize(14)
  doc.text('Dados da Cultivar', 14, 35)

  autoTable(doc, {
    startY: 40,
    head: [['Campo', 'Valor']],
    body: [
      ['Nome da Cultivar', form.cultivarName || '-'],
      ['Linha', form.cultivarLine === 'podium' ? 'Podium' : form.cultivarLine === 'golden' ? 'Golden' : '-'],
      ['Método de Plantio', form.plantationMethod === 'throw' ? 'A Lanço' : 'Em Linha'],
      ...(form.plantationMethod === 'inline'
        ? [['Espaçamento entre Linhas', `${form.plantationLineSpacing} cm`]]
        : []),
    ],
    headStyles: { fillColor: [57, 73, 171] },
    margin: { left: 14, right: 14 },
  })

  // Seed Quality Section
  const startY1 = doc.lastAutoTable.finalY + 10
  doc.setFontSize(14)
  doc.text('Qualidade das Sementes', 14, startY1)

  autoTable(doc, {
    startY: startY1 + 5,
    head: [['Parâmetro', 'Valor']],
    body: [
      ['Pureza', `${form.purityPoint}%`],
      ['Viabilidade', `${form.viability}%`],
      ['Germinação', `${form.germination}%`],
    ],
    headStyles: { fillColor: [57, 73, 171] },
    margin: { left: 14, right: 14 },
  })

  // Economic Info Section
  const startY2 = doc.lastAutoTable.finalY + 10
  doc.setFontSize(14)
  doc.text('Informações Econômicas', 14, startY2)

  autoTable(doc, {
    startY: startY2 + 5,
    head: [['Campo', 'Valor']],
    body: [
      ['Peso por Hectare', `${form.weightPerHectare} kg`],
      ['Preço por Kg', `R$ ${parseFloat(form.pricePerKg).toFixed(2)}`],
    ],
    headStyles: { fillColor: [57, 73, 171] },
    margin: { left: 14, right: 14 },
  })

  // Results Section
  const startY3 = doc.lastAutoTable.finalY + 10
  doc.setFontSize(14)
  doc.text('Resultados Calculados', 14, startY3)

  autoTable(doc, {
    startY: startY3 + 5,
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
    headStyles: { fillColor: [34, 139, 34] },
    margin: { left: 14, right: 14 },
  })

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5)
  const cultivarSlug = form.cultivarName.toLowerCase().replace(/\s+/g, '-') || ''
  const methodSlug = form.plantationMethod === 'throw' ? 'lanco' : 'linha'
  const filename = `relatório-spv_${cultivarSlug}_${methodSlug}_${timestamp}.pdf`

  doc.save(filename)
}
