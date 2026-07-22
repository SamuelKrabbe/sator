import { Box, Flex, Text, Button, Grid, GridItem, Icon } from "@chakra-ui/react";
import { MdOutlineListAlt } from "react-icons/md";
import { Section, Field, FieldValue, RangeDisplay, IndicatorDisplay } from "./primitives";
import { type CultivarDetailsResponse, GROWTH_CYCLE_LABELS } from "@/features/cultivars";
import { useLanguage } from "@/i18n";

interface Props {
    details: CultivarDetailsResponse | null | undefined;
    onEdit: () => void;
}

export function DetailsView({ details, onEdit }: Props) {
    const { t } = useLanguage();

    if (!details) {
        return (
            <Flex direction="column" align="center" justify="center" gap={4} py={16} px={8} textAlign="center">

                <Box
                    w="48px" h="48px" borderRadius="full"
                    bg={{ _light: "pasture.50", _dark: "pasture.900" }} border="1px dashed" borderColor={{ _light: "pasture.200", _dark: "pasture.700" }}
                    display="flex" alignItems="center" justifyContent="center"
                >
                    <Icon as={MdOutlineListAlt} boxSize={6} color={{ _light: "pasture.500", _dark: "pasture.400" }} />
                </Box>
                <Box>
                    <Text fontWeight="600" color="text" fontSize="sm" mb={1}>{t('cultivarsDetails.noDetailsTitle')}</Text>
                    <Text color="muted" fontSize="xs">{t('cultivarsDetails.noDetailsBody')}</Text>
                </Box>
                <Button
                    size="sm" bg="primary"
                    color={{ _light: "white", _dark: "gray.900" }} px={5} fontWeight="600"
                    _hover={{ bg: "primaryHover" }}
                    onClick={onEdit}
                >
                    {t('cultivarsDetails.addDetailsButton')}
                </Button>
            </Flex >
        );
    }

    return (
        <Flex direction="column" gap={7}>
            <Section title={t('cultivarsDetails.sectionGeneral')}>
                <Grid templateColumns="1fr 1fr" gap={5}>
                    <GridItem>
                        <Field label={t('cultivarsDetails.growthForm')}><FieldValue>{details.growth_form}</FieldValue></Field>
                    </GridItem>
                    <GridItem>
                        <Field label={t('cultivarsDetails.usage')}><FieldValue>{details.usage}</FieldValue></Field>
                    </GridItem>
                    <GridItem>
                        <Field label={t('cultivarsDetails.growthCycle')}>
                            <FieldValue>{details.growth_cycle ? GROWTH_CYCLE_LABELS[details.growth_cycle] : undefined}</FieldValue>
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
                <Grid templateColumns="1fr 1fr" gap={5}>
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
