import { Box, Button, Flex, HStack, Icon, IconButton, Image, Skeleton, Text, useBreakpointValue } from "@chakra-ui/react";
import { useMemo, useState } from "react";
import {
    MdAdd, MdArrowDownward, MdArrowUpward, MdDeleteOutline, MdEdit, MdHideImage, MdOutlineCopyright,
} from "react-icons/md";
import { CardActions, ConfirmDialog, EmptyState, ErrorState, LoadingState } from "@/components/common";
import { toaster } from "@/components/ui";
// Direct path: the layout barrel re-exports AccountSurface, which reaches pages again.
import { usePageHeader, PageActions } from "@/components/layout/PageHeaderContext";
import { useImageURLs } from "@/features/images";
import { usePartners } from "@/features/partners";
import { type DictKey, useLanguage } from "@/i18n";
import { ApiError } from "@/lib/api";
import { logoPlateBg } from "@/utils/logoPlate";
import { useCredits } from "../hooks";
import { MAX_CREDITS, type CreateCreditRequest, type Credit, type UpdateCreditRequest } from "../types";
import { CreditDialog } from "./CreditDialog";

const ERROR_KEYS: Record<string, DictKey> = {
    credits_full: 'credits.fullError',
    partner_already_credited: 'credits.partnerAlreadyCreditedError',
    credit_not_found: 'credits.notFoundError',
    credits_order_mismatch: 'credits.orderMismatchError',
};

function errorDescription(err: unknown, t: (key: DictKey, params?: Record<string, string | number>) => string): string {
    const key = err instanceof ApiError && err.code ? ERROR_KEYS[err.code] : undefined;
    return key ? t(key, { max: MAX_CREDITS }) : t('credits.tryAgain');
}

function CreditLogo({ credit, url, isResolving }: { credit: Credit; url: string | undefined; isResolving: boolean }) {
    return (
        // The footer's plate, so the row previews the logo as the app paints it.
        <Flex
            align="center"
            justify="center"
            w="72px"
            h="40px"
            flexShrink={0}
            p={1}
            bg={logoPlateBg(credit.logo_plate)}
            border="1px solid"
            borderColor="border"
            borderRadius="control"
        >
            {isResolving ? (
                <Skeleton w="full" h="full" borderRadius="control" />
            ) : url ? (
                <Image src={url} alt={credit.name} maxW="full" maxH="full" objectFit="contain" />
            ) : (
                <Icon color="outlineVariant" boxSize="20px"><MdHideImage /></Icon>
            )}
        </Flex>
    );
}

function MoveButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <IconButton
            size="xs"
            variant="ghost"
            color="muted"
            borderRadius="control"
            aria-label={label}
            disabled={disabled}
            _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
            onClick={onClick}
        >
            {children}
        </IconButton>
    );
}

export function CreditsPage() {
    usePageHeader('pageTitles.credits');
    const { t } = useLanguage();
    const { credits, isLoading, error, refetch, create, update, remove, move } = useCredits();
    const { partners } = usePartners();
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingCredit, setEditingCredit] = useState<Credit | null>(null);
    const [removingCredit, setRemovingCredit] = useState<Credit | null>(null);
    const [isRemoving, setIsRemoving] = useState(false);
    const [movingId, setMovingId] = useState<string | null>(null);
    // Below sm two arrows beside the menu left a 360px row ~80px for the name, so
    // reordering moves into the menu there.
    const showArrows = useBreakpointValue({ base: false, sm: true }, { ssr: false }) ?? false;

    const { urls: logoUrls, isResolving } = useImageURLs(credits.map((c) => c.logo_image_id));
    const isFull = credits.length >= MAX_CREDITS;

    const uncreditedPartners = useMemo(() => {
        const credited = new Set(credits.map((c) => c.partner_id));
        return partners.filter((p) => !credited.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
    }, [credits, partners]);

    const openAdd = () => { setEditingCredit(null); setDialogOpen(true); };
    const openEdit = (credit: Credit) => { setEditingCredit(credit); setDialogOpen(true); };

    const handleSubmit = async (data: CreateCreditRequest | UpdateCreditRequest) => {
        try {
            if (editingCredit) await update(editingCredit.id, data as UpdateCreditRequest);
            else await create(data as CreateCreditRequest);
            toaster.create({
                title: editingCredit ? t('credits.updatedToast') : t('credits.addedToast'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch (err) {
            toaster.create({
                title: t('credits.saveErrorToast'),
                description: errorDescription(err, t),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const handleMove = async (credit: Credit, direction: -1 | 1) => {
        setMovingId(credit.id);
        try {
            await move(credit.id, direction);
        } catch (err) {
            toaster.create({
                title: t('credits.reorderErrorToast'),
                description: errorDescription(err, t),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setMovingId(null);
        }
    };

    const handleRemoveConfirm = async () => {
        if (!removingCredit) return;
        const credit = removingCredit;
        setIsRemoving(true);
        try {
            await remove(credit.id);
            toaster.create({
                title: t('credits.removedToast'),
                description: t('credits.removedDescription', { name: credit.name }),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch (err) {
            toaster.create({
                title: t('credits.removeErrorToast'),
                description: errorDescription(err, t),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setRemovingCredit(null);
            setIsRemoving(false);
        }
    };

    if (isLoading) {
        return (
            <Box px={{ base: 4, md: 8 }} py={{ base: 4, md: 8 }}>
                <LoadingState rows={2} columns={["72px", "1fr", "96px"]} />
            </Box>
        );
    }
    if (error) {
        return (
            <Box px={{ base: 4, md: 8 }} py={{ base: 4, md: 8 }}>
                <ErrorState message={t('credits.loadError')} onRetry={refetch} />
            </Box>
        );
    }

    return (
        <>
            <Box px={{ base: 4, md: 8 }} py={{ base: 4, md: 8 }} maxW="3xl">
                <PageActions>
                    <Button
                        bg="primary"
                        color="onPrimary"
                        size="md"
                        textStyle="label"
                        flexShrink={0}
                        _hover={{ bg: "primaryHover" }}
                        onClick={openAdd}
                        disabled={isFull}
                        aria-label={t('credits.addButton')}
                    >
                        <MdAdd />
                        <Box as="span" display={{ base: "none", md: "inline" }}>
                            {t('credits.addButton')}
                        </Box>
                    </Button>
                </PageActions>

                {credits.length === 0 ? (
                    <EmptyState
                        icon={MdOutlineCopyright}
                        title={t('credits.emptyState')}
                        description={t('credits.emptyDescription')}
                        action={{ label: t('credits.addButton'), onClick: openAdd }}
                    />
                ) : (
                    <>
                        <Text textStyle="bodySm" color="muted" mb={4}>
                            {isFull ? t('credits.full', { max: MAX_CREDITS }) : t('credits.intro', { max: MAX_CREDITS })}
                        </Text>
                        <Box
                            as="ol"
                            listStyleType="none"
                            bg="surface"
                            border="1px solid"
                            borderColor="border"
                            borderRadius="surface"
                            overflow="hidden"
                        >
                            {credits.map((credit, index) => {
                                const isPartner = credit.partner_id !== null;
                                const site = credit.website_url?.replace(/^https?:\/\//, "").replace(/\/$/, "");
                                return (
                                    <Flex
                                        as="li"
                                        key={credit.id}
                                        data-testid={`credit-row-${credit.id}`}
                                        align="center"
                                        gap={3}
                                        ps={{ base: 3, md: 4 }}
                                        pe={1}
                                        py={2}
                                        borderTop={index === 0 ? "none" : "1px solid"}
                                        borderColor="border"
                                    >
                                        <CreditLogo
                                            credit={credit}
                                            url={logoUrls[credit.logo_image_id]}
                                            isResolving={isResolving(credit.logo_image_id)}
                                        />
                                        <Box flex="1" minW={0}>
                                            <Text textStyle="body" color="text" truncate>{credit.name}</Text>
                                            <Text textStyle="bodySm" color="muted" truncate>
                                                {[isPartner ? t('credits.partnerChip') : null, site].filter(Boolean).join(" · ") || "—"}
                                            </Text>
                                        </Box>
                                        <HStack gap={0} flexShrink={0}>
                                            {showArrows && (
                                                <>
                                                    <MoveButton
                                                        label={t('credits.moveUpAria', { name: credit.name })}
                                                        disabled={index === 0 || movingId !== null}
                                                        onClick={() => handleMove(credit, -1)}
                                                    >
                                                        <MdArrowUpward />
                                                    </MoveButton>
                                                    <MoveButton
                                                        label={t('credits.moveDownAria', { name: credit.name })}
                                                        disabled={index === credits.length - 1 || movingId !== null}
                                                        onClick={() => handleMove(credit, 1)}
                                                    >
                                                        <MdArrowDownward />
                                                    </MoveButton>
                                                </>
                                            )}
                                            <CardActions
                                                actions={[
                                                    ...(showArrows ? [] : [
                                                        {
                                                            key: "up",
                                                            label: t('credits.moveUp'),
                                                            icon: <MdArrowUpward />,
                                                            disabled: index === 0 || movingId !== null,
                                                            onSelect: () => handleMove(credit, -1),
                                                        },
                                                        {
                                                            key: "down",
                                                            label: t('credits.moveDown'),
                                                            icon: <MdArrowDownward />,
                                                            disabled: index === credits.length - 1 || movingId !== null,
                                                            onSelect: () => handleMove(credit, 1),
                                                        },
                                                    ]),
                                                    // A partner credit is its partner's record; it is edited there.
                                                    ...(isPartner ? [] : [{
                                                        key: "edit",
                                                        label: t('credits.edit'),
                                                        icon: <MdEdit />,
                                                        onSelect: () => openEdit(credit),
                                                    }]),
                                                    {
                                                        key: "remove",
                                                        label: t('credits.remove'),
                                                        icon: <MdDeleteOutline />,
                                                        destructive: true,
                                                        onSelect: () => setRemovingCredit(credit),
                                                    },
                                                ]}
                                            />
                                        </HStack>
                                    </Flex>
                                );
                            })}
                        </Box>
                    </>
                )}
            </Box>

            <ConfirmDialog
                open={!!removingCredit}
                title={t('credits.removeDialogTitle', { name: removingCredit?.name ?? '' })}
                description={credits.length === 1 ? t('credits.removeDialogLastBody') : t('credits.removeDialogBody')}
                confirmLabel={t('credits.remove')}
                isLoading={isRemoving}
                onConfirm={handleRemoveConfirm}
                onClose={() => setRemovingCredit(null)}
            />

            <CreditDialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                credit={editingCredit}
                partners={uncreditedPartners}
                onSubmit={handleSubmit}
            />
        </>
    );
}
