import {
    Dialog,
    Button,
    Box,
    Image,
    Text,
    IconButton,
    HStack,
    Stack,
    Separator,
    Icon,
    Flex,
    Spinner,
} from "@chakra-ui/react";
import { useState, useEffect } from "react";
import { LuPencil, LuTrash2, LuImageOff } from "react-icons/lu";
import { MdAdd } from "react-icons/md";
import { toaster } from "@/components/ui";
import {
    type PartnerResponse,
    type PartnerBrand,
    type PartnerBrandSubmitData,
    usePartners,
    PartnerBrandFormDialog
} from "@/features/partners";
import { useImageURLs } from "@/features/images";
import { useLanguage } from "@/i18n";

interface Props {
    open: boolean;
    partner: PartnerResponse | null;
    onClose: () => void;
    onChange: () => void;
}

function BrandLogo({ name, url }: { name: string; url: string | undefined }) {
    if (!url) {
        return (
            <Icon color={{ _light: "gray.300", _dark: "gray.600" }} boxSize={4}>
                <LuImageOff />
            </Icon>
        );
    }

    return (
        <Image
            src={url}
            alt={name}
            w="full"
            h="full"
            objectFit="contain"
        />
    );
}

export function PartnerBrandsDialog({ open, partner, onClose, onChange }: Props) {
    const { t } = useLanguage();
    const {
        brands,
        isBrandsLoading: isLoading,
        setSelectedPartnerId,
        createBrand: create,
        updateBrand: update,
        removeBrand: remove,
        refetchBrands: refetch,
        suggestBrandCode: suggestCode,
        getDefaultBrsBrandInfo,
    } = usePartners();

    useEffect(() => {
        setSelectedPartnerId(open ? (partner?.id ?? null) : null);
    }, [open, partner?.id, setSelectedPartnerId]);

    const [formOpen, setFormOpen] = useState(false);
    const [editingBrand, setEditingBrand] = useState<PartnerBrand | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    // Resolve every visible brand's logo in one batched request rather than
    // one request per row.
    const logoUrls = useImageURLs(brands.map((b) => b.logo_image_id));

    const handleAdd = async () => {
        setEditingBrand(null);
        setFormOpen(true);
    };

    const handleEdit = (brand: PartnerBrand) => {
        setEditingBrand(brand);
        setFormOpen(true);
    };

    const handleFormSubmit = async (
        data: PartnerBrandSubmitData
    ) => {
        try {
            if (editingBrand) {
                await update(editingBrand.id, data);

                toaster.create({
                    title: t('partnersBrandsDialog.updatedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } else {
                if (!data.logo) {
                    throw new Error(t('partnersBrandsDialog.logoRequiredError'));
                }
                await create({ ...data, logo: data.logo });

                toaster.create({
                    title: t('partnersBrandsDialog.addedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            }

            refetch();
        } catch (err) {
            const message =
                err instanceof Error ? err.message : null;

            const knownErrors: Record<string, string> = {
                "brand code already in use": t('partnersBrandsDialog.codeInUseError'),
            };

            toaster.create({
                title: editingBrand
                    ? t('partnersBrandsDialog.updateErrorToast')
                    : t('partnersBrandsDialog.addErrorToast'),
                description:
                    (message && knownErrors[message]) ??
                    t('partnersBrandsDialog.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });

            throw err;
        }
    };

    const handleDeleteClick = async (id: string) => {
        if (deletingId === id) {
            try {
                await remove(id);
                setDeletingId(null);
                refetch();
                onChange();

                toaster.create({
                    title: t('partnersBrandsDialog.removedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } catch {
                setDeletingId(null);

                toaster.create({
                    title: t('partnersBrandsDialog.removeErrorToast'),
                    type: "error",
                    duration: 4000,
                    closable: true,
                });
            }
        } else {
            setDeletingId(id);
        }
    };

    return (
        <>
            <Dialog.Root
                open={open}
                onOpenChange={({ open }) => !open && onClose()}
            >
                <Dialog.Positioner
                    overflowY="auto"
                    alignItems="flex-start"
                    py={4}
                >
                    <Dialog.Backdrop />

                    <Dialog.Content
                        borderRadius="2xl"
                        p={2}
                        my="auto"
                        maxH="calc(100dvh - 2rem)"
                        overflowY="auto"
                        maxW="480px"
                    >
                        <Dialog.Header>
                            <Dialog.Title>
                                {t('partnersBrandsDialog.titlePrefix', { name: partner?.name ?? "" })}
                            </Dialog.Title>
                        </Dialog.Header>

                        <Dialog.Body>
                            {isLoading ? (
                                <Flex align="center" justify="center" w="full" minH="120px">
                                    <Spinner size="lg" />
                                </Flex>
                            ) : (
                                <Stack gap={2}>
                                    {brands.length === 0 && (
                                        <Text
                                            fontSize="sm"
                                            color="muted"
                                            py={4}
                                            textAlign="center"
                                        >
                                            {t('partnersBrandsDialog.emptyState')}
                                        </Text>
                                    )}

                                    {brands.map((brand) => (
                                        <Box key={brand.id}>
                                            <HStack py={2} gap={3}>
                                                <Box
                                                    w="40px"
                                                    h="40px"
                                                    flexShrink={0}
                                                    borderRadius="md"
                                                    border="1px solid"
                                                    borderColor="border"
                                                    bg="border"
                                                    display="flex"
                                                    alignItems="center"
                                                    justifyContent="center"
                                                    overflow="hidden"
                                                >
                                                    <BrandLogo name={brand.name} url={logoUrls[brand.logo_image_id]} />
                                                </Box>

                                                <Box
                                                    flex="1"
                                                    minW={0}
                                                >
                                                    <Text
                                                        fontSize="sm"
                                                        fontWeight="500"
                                                        color="text"
                                                        lineClamp={1}
                                                    >
                                                        {brand.name}
                                                    </Text>

                                                    <Text
                                                        fontSize="xs"
                                                        color="muted"
                                                        fontFamily="mono"
                                                        letterSpacing="0.1em"
                                                    >
                                                        {brand.code}
                                                    </Text>
                                                </Box>

                                                <HStack
                                                    gap={1}
                                                    flexShrink={0}
                                                >
                                                    <IconButton
                                                        size="xs"
                                                        variant="ghost"
                                                        color="muted"
                                                        borderRadius="md"
                                                        aria-label={t('partnersBrandsDialog.editAria')}
                                                        _hover={{
                                                            color: { _light: "pasture.700", _dark: "pasture.300" },
                                                            bg: { _light: "pasture.50", _dark: "pasture.900" },
                                                        }}
                                                        onClick={() =>
                                                            handleEdit(brand)
                                                        }
                                                    >
                                                        <LuPencil />
                                                    </IconButton>

                                                    <Button
                                                        size="xs"
                                                        variant="ghost"
                                                        borderRadius="md"
                                                        fontWeight="500"
                                                        color={
                                                            deletingId ===
                                                            brand.id
                                                                ? "white"
                                                                : "muted"
                                                        }
                                                        bg={
                                                            deletingId ===
                                                            brand.id
                                                                ? "red.500"
                                                                : "transparent"
                                                        }
                                                        _hover={{
                                                            color:
                                                                deletingId ===
                                                                brand.id
                                                                    ? "white"
                                                                    : { _light: "red.500", _dark: "red.400" },
                                                            bg:
                                                                deletingId ===
                                                                brand.id
                                                                    ? "red.600"
                                                                    : { _light: "red.50", _dark: "red.900" },
                                                        }}
                                                        onClick={() =>
                                                            handleDeleteClick(
                                                                brand.id
                                                            )
                                                        }
                                                        onBlur={() =>
                                                            setDeletingId(null)
                                                        }
                                                    >
                                                        {deletingId ===
                                                        brand.id ? (
                                                            t('partners.confirmButton')
                                                        ) : (
                                                            <LuTrash2 />
                                                        )}
                                                    </Button>
                                                </HStack>
                                            </HStack>

                                            <Separator borderColor="border" />
                                        </Box>
                                    ))}

                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        color={{ _light: "pasture.600", _dark: "pasture.400" }}
                                        _hover={{
                                            bg: { _light: "pasture.50", _dark: "pasture.900" },
                                        }}
                                        onClick={handleAdd}
                                        mt={2}
                                    >
                                        <MdAdd />
                                        {t('partnersBrandsDialog.addButton')}
                                    </Button>
                                </Stack>
                            )}
                        </Dialog.Body>

                        <Dialog.Footer>
                            <Button
                                variant="ghost"
                                color="muted"
                                _hover={{
                                    bg: "border",
                                    color: "text",
                                }}
                                onClick={onClose}
                            >
                                {t('partnersBrandsDialog.closeButton')}
                            </Button>
                        </Dialog.Footer>

                        <Dialog.CloseTrigger />
                    </Dialog.Content>
                </Dialog.Positioner>
            </Dialog.Root>

            <PartnerBrandFormDialog
                open={formOpen}
                brand={editingBrand}
                onClose={() => setFormOpen(false)}
                onChange={onChange}
                onSubmit={handleFormSubmit}
                onSuggestCode={suggestCode}
                onGetDefaultBrsBrandInfo={getDefaultBrsBrandInfo}
            />
        </>
    );
}
