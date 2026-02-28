import { useState, useEffect } from "react";
import { Box, Flex, Text, Button, HStack, Spinner, Badge, Drawer, IconButton } from "@chakra-ui/react";
import { useCultivarDetails } from "@/hooks/cultivarDetails";
import { toaster } from "@/components/ui/toaster";
import type { CultivarResponse } from "@/types";
import { emptyDetailsForm, detailsToForm, cleanDetailsDTO } from "@/types/cultivarDetails";
import { DetailsView } from "./DetailsView";
import { DetailsForm } from "./DetailsForm";
import { MdClose } from "react-icons/md";

interface Props {
    cultivar: CultivarResponse | null;
    open: boolean;
    onClose: () => void;
}

export function CultivarDetailsDrawer({ cultivar, open, onClose }: Props) {
    const { details, isLoading, error, save, refetch } = useCultivarDetails(cultivar?.id ?? null);
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState(emptyDetailsForm());
    const [saving, setSaving] = useState(false);

    useEffect(() => { if (!open) setEditing(false); }, [open]);
    useEffect(() => { if (!isLoading) setForm(detailsToForm(details)); }, [details, isLoading]);

    const handleSave = async () => {
        setSaving(true);
        try {
            await save(cleanDetailsDTO(form));
            await refetch();
            setEditing(false);
            toaster.create({ title: "Detalhes salvos com sucesso.", type: "success", duration: 3000 });
        } catch {
            toaster.create({ title: "Erro ao salvar detalhes.", description: "Tente novamente.", type: "error", duration: 4000 });
        } finally {
            setSaving(false);
        }
    };

    const handleCancel = () => {
        setEditing(false);
        setForm(detailsToForm(details));
    };

    return (
        <Drawer.Root open={open} onOpenChange={(e) => { if (!e.open) onClose(); }} placement="end" size="md">
            <Drawer.Positioner>
                <Drawer.Content bg="surface" borderLeft="1px solid" borderColor="border" shadow="2xl" display="flex" flexDir="column" maxH="100dvh">

                    {/* Header */}
                    <Drawer.Header px={6} py={5} borderBottom="1px solid" borderColor="border">
                        <Flex justify="space-between" align="center" gap={4}>
                            <Box minW={0} flex={1}>
                                <HStack gap={2} mb={0.5}>
                                    <Text fontWeight="700" fontSize="md" color="text" truncate>
                                        {cultivar?.name ?? "—"}
                                    </Text>
                                    {editing && (
                                        <Badge
                                            fontSize="10px" borderRadius="full" px={2} flexShrink={0}
                                            bg="pasture.100" color="pasture.700" borderColor="pasture.200"
                                        >
                                            Editando
                                        </Badge>
                                    )}
                                </HStack>
                                <Text fontSize="xs" color="muted">Detalhes do cultivar</Text>
                            </Box>
                            <HStack gap={2} flexShrink={0}>
                                {!editing && !isLoading && !error && (
                                    <Button
                                        size="xs" variant="outline" borderRadius="full" px={3} fontWeight="600"
                                        color="pasture.700" borderColor="pasture.200" _hover={{ bg: "pasture.50" }}
                                        onClick={() => setEditing(true)}
                                    >
                                        Editar
                                    </Button>
                                )}
                                <Drawer.CloseTrigger asChild>
                                    <IconButton
                                        size="lg" variant="ghost" color="muted"
                                        w={7} h={7} minW={7} aria-label="Fechar" _hover={{ bg: "border" }}
                                    >
                                        <MdClose />
                                    </IconButton>
                                </Drawer.CloseTrigger>
                            </HStack>
                        </Flex>
                    </Drawer.Header>

                    {/* Body */}
                    <Drawer.Body flex={1} overflowY="auto" px={6} py={6}>
                        {isLoading ? (
                            <Flex justify="center" align="center" h="120px">
                                <Spinner size="sm" color="pasture.500" />
                            </Flex>
                        ) : editing ? (
                            <DetailsForm form={form} onChange={setForm} />
                        ) : (
                            <DetailsView details={error ? null : details} onEdit={() => setEditing(true)} />
                        )}
                    </Drawer.Body>

                    {/* Footer */}
                    {editing && (
                        <Drawer.Footer px={6} py={4} borderTop="1px solid" borderColor="border">
                            <HStack gap={3} justify="flex-end" w="full">
                                <Button size="sm" variant="ghost" color="muted" _hover={{ bg: "border" }} onClick={handleCancel}>
                                    Cancelar
                                </Button>
                                <Button
                                    size="sm" bg="pasture.500" color="white"
                                    px={6} fontWeight="600" _hover={{ bg: "pasture.600" }}
                                    loading={saving} onClick={handleSave}
                                >
                                    Salvar
                                </Button>
                            </HStack>
                        </Drawer.Footer>
                    )}

                </Drawer.Content>
            </Drawer.Positioner>
        </Drawer.Root>
    );
}
