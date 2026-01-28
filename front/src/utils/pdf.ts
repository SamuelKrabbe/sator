import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { FormState, Result } from '@/types/index';

export async function generateAndDownloadPDF(
  result: Result | null,
  form: FormState
) {
  if (!result) {
    alert('Faça o cálculo antes de gerar o PDF.')
    return
  }

  const doc = new jsPDF()

  doc.setFontSize(18)
  doc.text('Relatório SPV', 105, 20, { align: 'center' })

  autoTable(doc, {
    startY: 35,
    head: [['Campo', 'Valor']],
    body: [
      ['Cultivar', form.cultivarName],
      ...(form.plantationMethod.toLowerCase() === 'throw'
        ? [
          [
            'Sementes puras e viáveis por m²',
            result.pureAndViableSeedsPerM2,
          ],
          [
            'Plantas estabelecidas por m²',
            result.establishedPlantsPerM2,
          ],
        ]
        : [
          [
            'Sementes puras e viáveis por metro linear',
            result.pureAndViableSeedsPerLinearM,
          ],
          [
            'Plantas estabelecidas por metro linear',
            result.establishedPlantsPerLinearM,
          ],
        ]),
      [
        'Investimento por hectare',
        `R$ ${result.investmentPerHectare.toFixed(2)}`,
      ],
    ],
    styles: {
      fontSize: 11,
    },
    headStyles: {
      fillColor: [57, 73, 171],
    },
  })

  doc.save(`relatorio-spv.pdf`)
}
