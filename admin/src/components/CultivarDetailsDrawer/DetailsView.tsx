import { Box, Flex, Text, Button, Grid, GridItem } from "@chakra-ui/react";
import type { CultivarDetailsResponse } from "@/types";
import { GROWTH_CYCLE_LABELS } from "@/types/cultivarDetails";
import { Section, Field, FieldValue, RangeDisplay, IndicatorDisplay } from "./primitives";
import { MdOutlineListAlt } from "react-icons/md";
import { Icon } from "@chakra-ui/react"

interface Props {
    details: CultivarDetailsResponse | null | undefined;
    onEdit: () => void;
}

export function DetailsView({ details, onEdit }: Props) {
    if (!details) {
        return (
            <Flex direction="column" align="center" justify="center" gap={4} py={16} px={8} textAlign="center">

                <Box
                    w="48px" h="48px" borderRadius="full"
                    bg="pasture.50" border="1px dashed" borderColor="pasture.200"
                    display="flex" alignItems="center" justifyContent="center"
                >
                    <Icon as={MdOutlineListAlt} boxSize={6} color="pasture.500" />
                </Box>
                <Box>
                    <Text fontWeight="600" color="text" fontSize="sm" mb={1}>Nenhum detalhe cadastrado</Text>
                    <Text color="muted" fontSize="xs">Adicione informações sobre este cultivar.</Text>
                </Box>
                <Button
                    size="sm" bg="pasture.500"
                    color="white" px={5} fontWeight="600"
                    _hover={{ bg: "pasture.600" }}
                    onClick={onEdit}
                >
                    Adicionar detalhes
                </Button>
            </Flex >
        );
    }

    return (
        <Flex direction="column" gap={7}>
            <Section title="Geral">
                <Grid templateColumns="1fr 1fr" gap={5}>
                    <GridItem>
                        <Field label="Forma de crescimento"><FieldValue>{details.growth_form}</FieldValue></Field>
                    </GridItem>
                    <GridItem>
                        <Field label="Uso"><FieldValue>{details.usage}</FieldValue></Field>
                    </GridItem>
                    <GridItem>
                        <Field label="Ciclo de crescimento">
                            <FieldValue>{details.growth_cycle ? GROWTH_CYCLE_LABELS[details.growth_cycle] : undefined}</FieldValue>
                        </Field>
                    </GridItem>
                    <GridItem>
                        <Field label="Pluviosidade mínima">
                            <FieldValue>{details.rainfall_min_mm != null ? `${details.rainfall_min_mm} mm` : undefined}</FieldValue>
                        </Field>
                    </GridItem>
                </Grid>
            </Section>

            <Section title="Medidas">
                <Grid templateColumns="1fr 1fr" gap={5}>
                    <GridItem><Field label="Altura"><RangeDisplay range={details.height_cm} unit="cm" /></Field></GridItem>
                    <GridItem><Field label="Prof. de semeadura"><RangeDisplay range={details.sowing_depth_cm} unit="cm" /></Field></GridItem>
                    <GridItem><Field label="Proteína MS"><RangeDisplay range={details.dry_matter_protein_percent} unit="%" /></Field></GridItem>
                    <GridItem><Field label="Produção de forragem"><RangeDisplay range={details.forage_production_ton_ms_ha_year} unit="ton" /></Field></GridItem>
                </Grid>
            </Section>

            <Section title="Indicadores">
                <Flex direction="column" gap={4}>
                    <IndicatorDisplay label="Fertilidade do solo" value={details.ind_soil_fertility} />
                    <IndicatorDisplay label="Digestibilidade" value={details.ind_digestibility} />
                    <IndicatorDisplay label="Palatabilidade" value={details.ind_palatability} />
                    <IndicatorDisplay label="Tolerância à seca" value={details.ind_drought_tolerance} />
                    <IndicatorDisplay label="Tolerância ao frio" value={details.ind_cold_tolerance} />
                    <IndicatorDisplay label="Tolerância à cigarrinha" value={details.ind_spittlebug_tolerance} />
                </Flex>
            </Section>
        </Flex>
    );
}
