import { Box, Flex, Text, Button, Grid, GridItem, Icon } from "@chakra-ui/react";
import { MdList } from "react-icons/md";
import { Section, Field, FieldValue, RangeDisplay, IndicatorDisplay } from "./primitives";
import { type CultivarDetailsResponse, viewerLanguageText } from "@/features/cultivars";
import { useLanguage } from "@/i18n";

interface Props {
    details: CultivarDetailsResponse | null | undefined;
    onEdit: () => void;
}

export function DetailsView({ details, onEdit }: Props) {
    const { t, language } = useLanguage();

    if (!details) {
        return (
            <Flex direction="column" align="center" justify="center" gap={4} py={12} px={8} textAlign="center">

                <Box
                    w="48px" h="48px" borderRadius="full"
                    bg="primaryContainer" border="1px dashed" borderColor="primary"
                    display="flex" alignItems="center" justifyContent="center"
                >
                    <Icon as={MdList} boxSize={6} color="primary" />
                </Box>
                <Box>
                    <Text textStyle="body" color="text" mb={1}>{t('cultivarsDetails.noDetailsTitle')}</Text>
                    <Text textStyle="bodySm" color="muted">{t('cultivarsDetails.noDetailsBody')}</Text>
                </Box>
                <Button
                    size="sm" bg="primary"
                    color="onPrimary" px={4} textStyle="label"
                    _hover={{ bg: "primaryHover" }}
                    onClick={onEdit}
                >
                    {t('cultivarsDetails.addDetailsButton')}
                </Button>
            </Flex >
        );
    }

    return (
        <Flex direction="column" gap={8}>
            <Section title={t('cultivarsDetails.sectionGeneral')}>
                <Grid templateColumns="1fr 1fr" gap={4}>
                    <GridItem>
                        <Field label={t('cultivarsDetails.growthForm')}><FieldValue>{viewerLanguageText(details.growth_form, language)}</FieldValue></Field>
                    </GridItem>
                    <GridItem>
                        <Field label={t('cultivarsDetails.usage')}><FieldValue>{viewerLanguageText(details.usage, language)}</FieldValue></Field>
                    </GridItem>
                    <GridItem>
                        <Field label={t('cultivarsDetails.growthCycle')}>
                            <FieldValue>
                                {details.growth_cycle
                                    ? t(details.growth_cycle === 'perene'
                                        ? 'cultivarsDetails.perennial'
                                        : 'cultivarsDetails.annual')
                                    : undefined}
                            </FieldValue>
                        </Field>
                    </GridItem>
                    <GridItem>
                        <Field label={t('cultivarsDetails.minRainfall')}>
                            <FieldValue>{details.rainfall_min_mm != null ? `${details.rainfall_min_mm} mm` : undefined}</FieldValue>
                        </Field>
                    </GridItem>
                </Grid>
            </Section>

            <Section title={t('cultivarsDetails.sectionMeasures')}>
                <Grid templateColumns="1fr 1fr" gap={4}>
                    <GridItem><Field label={t('cultivarsDetails.height')}><RangeDisplay range={details.height_cm} unit="cm" /></Field></GridItem>
                    <GridItem><Field label={t('cultivarsDetails.sowingDepth')}><RangeDisplay range={details.sowing_depth_cm} unit="cm" /></Field></GridItem>
                    <GridItem><Field label={t('cultivarsDetails.protein')}><RangeDisplay range={details.dry_matter_protein_percent} unit="%" /></Field></GridItem>
                    <GridItem><Field label={t('cultivarsDetails.forageProduction')}><RangeDisplay range={details.forage_production_ton_ms_ha_year} unit="ton" /></Field></GridItem>
                </Grid>
            </Section>

            <Section title={t('cultivarsDetails.sectionIndicators')}>
                <Flex direction="column" gap={4}>
                    <IndicatorDisplay label={t('cultivarsDetails.soilFertility')} value={details.ind_soil_fertility} />
                    <IndicatorDisplay label={t('cultivarsDetails.digestibility')} value={details.ind_digestibility} />
                    <IndicatorDisplay label={t('cultivarsDetails.palatability')} value={details.ind_palatability} />
                    <IndicatorDisplay label={t('cultivarsDetails.droughtTolerance')} value={details.ind_drought_tolerance} />
                    <IndicatorDisplay label={t('cultivarsDetails.coldTolerance')} value={details.ind_cold_tolerance} />
                    <IndicatorDisplay label={t('cultivarsDetails.spittlebugTolerance')} value={details.ind_spittlebug_tolerance} />
                </Flex>
            </Section>
        </Flex>
    );
}
