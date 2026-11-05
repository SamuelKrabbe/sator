import { Field, SegmentGroup } from '@chakra-ui/react';
import { useLanguage } from '@/i18n';
import { PDF_LAYOUTS, type PdfLayout } from '@/lib/pdf/layout';

interface PdfLayoutFieldProps {
    value: PdfLayout;
    onChange: (layout: PdfLayout) => void;
    disabled?: boolean;
}

/** Compartilhado pelos dois diálogos de relatório, que oferecem as mesmas duas páginas. */
export function PdfLayoutField({ value, onChange, disabled = false }: PdfLayoutFieldProps) {
    const { t } = useLanguage();

    const items = PDF_LAYOUTS.map((layout) => ({
        value: layout,
        label: layout === 'mobile' ? t('pdf.layoutMobile') : t('pdf.layoutA4'),
    }));

    return (
        <Field.Root>
            <Field.Label>{t('pdf.layoutLabel')}</Field.Label>
            <SegmentGroup.Root
                value={value}
                disabled={disabled}
                onValueChange={(e) => {
                    const next = PDF_LAYOUTS.find((layout) => layout === e.value);
                    if (next) onChange(next);
                }}
                w="full"
                borderRadius="control"
                bg="surfaceContainer"
                css={{ '--segment-indicator-bg': 'colors.primaryContainer', '--segment-radius': 'radii.control' }}
            >
                <SegmentGroup.Indicator />
                <SegmentGroup.Items items={items} flex="1" color="text" _checked={{ color: 'onPrimaryContainer', fontWeight: 'semibold' }} />
            </SegmentGroup.Root>
            <Field.HelperText>
                {value === 'mobile' ? t('pdf.layoutMobileHint') : t('pdf.layoutA4Hint')}
            </Field.HelperText>
        </Field.Root>
    );
}
