import type { ReactNode } from 'react'
import { chakra, Text } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'

export interface ComparisonTableRow {
    key: string
    testId: string
    label: string
    footnote?: string | null
    a: ReactNode
    b: ReactNode
    winner?: 'a' | 'b' | null
}

interface ComparisonTableProps {
    label: string
    nameA: string
    nameB: string
    rows: ComparisonTableRow[]
}

/** A forma larga da comparação: o nome fica no cabeçalho uma vez, e a leitura desce
 * por uma coluna em vez de saltar entre pares de cartões. */
export function ComparisonTable({ label, nameA, nameB, rows }: ComparisonTableProps) {
    const { t } = useLanguage()

    return (
        <chakra.table aria-label={label} width="full" tableLayout="fixed" borderCollapse="collapse" color="text">
            <chakra.thead>
                <chakra.tr borderBottom="1px solid" borderColor="outline">
                    <chakra.th scope="col" width="40%" p={3} textAlign="start" verticalAlign="bottom" textStyle="label" color="muted">
                        {t('comparison.metricColumn')}
                    </chakra.th>
                    {[nameA, nameB].map((name, i) => (
                        <chakra.th key={i} scope="col" p={3} textAlign="start" verticalAlign="bottom" textStyle="cardTitle" translate="no">
                            {name}
                        </chakra.th>
                    ))}
                </chakra.tr>
            </chakra.thead>
            <chakra.tbody>
                {rows.map((row) => (
                    <chakra.tr key={row.key} data-testid={row.testId} borderBottom="1px solid" borderColor="border">
                        <chakra.th scope="row" p={3} textAlign="start" verticalAlign="top" fontWeight="normal">
                            <Text textStyle="body">{row.label}</Text>
                            {row.footnote && <Text textStyle="bodySm" color="muted" mt={1}>{row.footnote}</Text>}
                        </chakra.th>
                        <ValueCell isWinner={row.winner === 'a'}>{row.a}</ValueCell>
                        <ValueCell isWinner={row.winner === 'b'}>{row.b}</ValueCell>
                    </chakra.tr>
                ))}
            </chakra.tbody>
        </chakra.table>
    )
}

function ValueCell({ isWinner, children }: { isWinner: boolean; children: ReactNode }) {
    return (
        <chakra.td
            p={3}
            verticalAlign="top"
            textStyle="body"
            fontVariantNumeric="tabular-nums"
            bg={isWinner ? 'successContainer' : undefined}
            color={isWinner ? 'onSuccessContainer' : undefined}
            data-winner={isWinner ? 'true' : undefined}
        >
            {children}
        </chakra.td>
    )
}
