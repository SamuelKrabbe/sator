import { Box, Button, Flex, HStack, Icon, IconButton, Image, Link, Separator, Skeleton, Stack, Text, useBreakpointValue } from "@chakra-ui/react";
import { Fragment, useMemo, useState } from "react";
import {
    MdAdd, MdArrowDownward, MdArrowUpward, MdDeleteOutline, MdEdit, MdHideImage, MdOutlineCallToAction,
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
import { useFooterEntries } from "../hooks";
import { MAX_FOOTER_ENTRIES, type CreateFooterEntryRequest, type FooterEntry, type UpdateFooterEntryRequest } from "../types";
import { FooterEntryDialog } from "./FooterEntryDialog";

const ERROR_KEYS: Record<string, DictKey> = {
    footer_full: 'footer.fullError',
    partner_already_in_footer: 'footer.partnerAlreadyInFooterError',
    footer_entry_not_found: 'footer.notFoundError',
    footer_order_mismatch: 'footer.orderMismatchError',
};

function errorDescription(err: unknown, t: (key: DictKey, params?: Record<string, string | number>) => string): string {
    const key = err instanceof ApiError && err.code ? ERROR_KEYS[err.code] : undefined;
    return key ? t(key, { max: MAX_FOOTER_ENTRIES }) : t('footer.tryAgain');
}

function FooterEntryLogo({ entry, url, isResolving }: { entry: FooterEntry; url: string | undefined; isResolving: boolean }) {
    return (
        // The footer's plate, so the row previews the logo as the app paints it.
        <Flex
            align="center"
            justify="center"
            w="72px"
            h="40px"
            flexShrink={0}
            p={1}
            bg={logoPlateBg(entry.logo_plate)}
            border="1px solid"
            borderColor="border"
            borderRadius="control"
        >
            {isResolving ? (
                <Skeleton w="full" h="full" borderRadius="control" />
            ) : url ? (
                <Image src={url} alt={entry.name} maxW="full" maxH="full" objectFit="contain" />
            ) : (
                <Icon color="outlineVariant" boxSize="20px"><MdHideImage /></Icon>
            )}
        </Flex>
    );
}

// The app footer's plate and left-to-right order, so a move shows where a logo
// lands. Hidden from screen readers: the numbered list already says the order.
function FooterPreview({ entries, urls, isResolving }: {
    entries: FooterEntry[];
    urls: Record<string, string | undefined>;
    isResolving: (id: string) => boolean;
}) {
    return (
        <Flex
            data-testid="footer-preview"
            aria-hidden
            justify="center"
            bg="surface"
            border="1px solid"
            borderColor="border"
            borderRadius="surface"
            px={4}
            py={6}
        >
            <HStack
                gap={entries.length > 2 ? 3 : 6}
                minW={0}
                maxW="full"
                bg="logoPlate"
                borderRadius="surface"
                px={4}
                py={2}
            >
                {entries.map((entry, i) => {
                    const url = urls[entry.logo_image_id];
                    return (
                        <Fragment key={entry.id}>
                            {i > 0 && <Separator orientation="vertical" h="24px" borderColor="onLogoPlate" />}
                            <Flex
                                data-entry-id={entry.id}
                                align="center"
                                minW={0}
                                {...(entry.logo_plate === "dark" && { bg: "logoPlateDark", borderRadius: "control", px: 2, py: 1 })}
                            >
                                {isResolving(entry.logo_image_id) ? (
                                    <Skeleton w="72px" h="32px" borderRadius="control" />
                                ) : url ? (
                                    <Image src={url} alt="" display="block" h="32px" w="auto" maxW="full" objectFit="contain" />
                                ) : (
                                    <Icon color="outlineVariant" boxSize="20px"><MdHideImage /></Icon>
                                )}
                            </Flex>
                        </Fragment>
                    );
                })}
            </HStack>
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

export function FooterPage() {
    usePageHeader('pageTitles.footer');
    const { t } = useLanguage();
    const { entries, isLoading, error, refetch, create, update, remove, move } = useFooterEntries();
    const { partners } = usePartners();
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingFooterEntry, setEditingFooterEntry] = useState<FooterEntry | null>(null);
    const [removingFooterEntry, setRemovingFooterEntry] = useState<FooterEntry | null>(null);
    const [isRemoving, setIsRemoving] = useState(false);
    const [movingId, setMovingId] = useState<string | null>(null);
    // Below sm two arrows beside the menu left a 360px row ~80px for the name, so
    // reordering moves into the menu there.
    const showArrows = useBreakpointValue({ base: false, sm: true }, { ssr: false }) ?? false;

    const { urls: logoUrls, isResolving } = useImageURLs(entries.map((c) => c.logo_image_id));
    const isFull = entries.length >= MAX_FOOTER_ENTRIES;

    const partnersNotInFooter = useMemo(() => {
        const inFooter = new Set(entries.map((c) => c.partner_id));
        return partners.filter((p) => !inFooter.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
    }, [entries, partners]);

    const openAdd = () => { setEditingFooterEntry(null); setDialogOpen(true); };
    const openEdit = (entry: FooterEntry) => { setEditingFooterEntry(entry); setDialogOpen(true); };

    const handleSubmit = async (data: CreateFooterEntryRequest | UpdateFooterEntryRequest) => {
        try {
            if (editingFooterEntry) await update(editingFooterEntry.id, data as UpdateFooterEntryRequest);
            else await create(data as CreateFooterEntryRequest);
            toaster.create({
                title: editingFooterEntry ? t('footer.updatedToast') : t('footer.addedToast'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch (err) {
            toaster.create({
                title: t('footer.saveErrorToast'),
                description: errorDescription(err, t),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const handleMove = async (entry: FooterEntry, direction: -1 | 1) => {
        setMovingId(entry.id);
        try {
            await move(entry.id, direction);
        } catch (err) {
            toaster.create({
                title: t('footer.reorderErrorToast'),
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
        if (!removingFooterEntry) return;
        const entry = removingFooterEntry;
        setIsRemoving(true);
        try {
            await remove(entry.id);
            toaster.create({
                title: t('footer.removedToast'),
                description: t('footer.removedDescription', { name: entry.name }),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch (err) {
            toaster.create({
                title: t('footer.removeErrorToast'),
                description: errorDescription(err, t),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setRemovingFooterEntry(null);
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
                <ErrorState message={t('footer.loadError')} onRetry={refetch} />
            </Box>
        );
    }

    return (
        <>
            <Box px={{ base: 4, md: 8 }} py={{ base: 4, md: 8 }} maxW="3xl" w="full" mx="auto">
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
                        aria-label={t('footer.addButton')}
                    >
                        <MdAdd />
                        <Box as="span" display={{ base: "none", md: "inline" }}>
                            {t('footer.addButton')}
                        </Box>
                    </Button>
                </PageActions>

                {entries.length === 0 ? (
                    <EmptyState
                        icon={MdOutlineCallToAction}
                        title={t('footer.emptyState')}
                        description={t('footer.emptyDescription')}
                        action={{ label: t('footer.addButton'), onClick: openAdd }}
                    />
                ) : (
                    <>
                        <Stack gap={2} mb={6}>
                            <Text textStyle="label" color="text">{t('footer.footerPreview')}</Text>
                            <FooterPreview entries={entries} urls={logoUrls} isResolving={isResolving} />
                            <Text textStyle="bodySm" color="muted">
                                {t('footer.intro')} {isFull ? t('footer.full', { max: MAX_FOOTER_ENTRIES }) : t('footer.capacity', { max: MAX_FOOTER_ENTRIES })}
                            </Text>
                        </Stack>
                        <Box
                            as="ol"
                            listStyleType="none"
                            bg="surface"
                            border="1px solid"
                            borderColor="border"
                            borderRadius="surface"
                            overflow="hidden"
                        >
                            {entries.map((entry, index) => {
                                const isPartner = entry.partner_id !== null;
                                const site = entry.website_url?.replace(/^https?:\/\//, "").replace(/\/$/, "");
                                return (
                                    <Flex
                                        as="li"
                                        key={entry.id}
                                        data-testid={`entry-row-${entry.id}`}
                                        align="center"
                                        gap={3}
                                        ps={{ base: 3, md: 4 }}
                                        pe={1}
                                        py={2}
                                        borderTop={index === 0 ? "none" : "1px solid"}
                                        borderColor="border"
                                    >
                                        <Text aria-hidden textStyle="label" color="muted" w="4" textAlign="center" flexShrink={0}>
                                            {index + 1}
                                        </Text>
                                        <FooterEntryLogo
                                            entry={entry}
                                            url={logoUrls[entry.logo_image_id]}
                                            isResolving={isResolving(entry.logo_image_id)}
                                        />
                                        <Box flex="1" minW={0}>
                                            <Text textStyle="body" color="text" truncate>{entry.name}</Text>
                                            <Text textStyle="bodySm" color="muted" truncate>
                                                {isPartner && t('footer.partnerChip')}
                                                {isPartner && site && " · "}
                                                {site && entry.website_url ? (
                                                    // Opens what the footer logo opens, as a partner card's site does.
                                                    <Link
                                                        href={entry.website_url}
                                                        display="inline"
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        color="primary"
                                                        _hover={{ textDecoration: "underline" }}
                                                    >
                                                        {site}
                                                    </Link>
                                                ) : !isPartner && "—"}
                                            </Text>
                                        </Box>
                                        <HStack gap={0} flexShrink={0}>
                                            {showArrows && (
                                                <>
                                                    <MoveButton
                                                        label={t('footer.moveUpAria', { name: entry.name })}
                                                        disabled={index === 0 || movingId !== null}
                                                        onClick={() => handleMove(entry, -1)}
                                                    >
                                                        <MdArrowUpward />
                                                    </MoveButton>
                                                    <MoveButton
                                                        label={t('footer.moveDownAria', { name: entry.name })}
                                                        disabled={index === entries.length - 1 || movingId !== null}
                                                        onClick={() => handleMove(entry, 1)}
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
                                                            label: t('footer.moveUp'),
                                                            icon: <MdArrowUpward />,
                                                            disabled: index === 0 || movingId !== null,
                                                            onSelect: () => handleMove(entry, -1),
                                                        },
                                                        {
                                                            key: "down",
                                                            label: t('footer.moveDown'),
                                                            icon: <MdArrowDownward />,
                                                            disabled: index === entries.length - 1 || movingId !== null,
                                                            onSelect: () => handleMove(entry, 1),
                                                        },
                                                    ]),
                                                    // A partner entry is its partner's record; it is edited there.
                                                    ...(isPartner ? [] : [{
                                                        key: "edit",
                                                        label: t('footer.edit'),
                                                        icon: <MdEdit />,
                                                        onSelect: () => openEdit(entry),
                                                    }]),
                                                    {
                                                        key: "remove",
                                                        label: t('footer.remove'),
                                                        icon: <MdDeleteOutline />,
                                                        destructive: true,
                                                        onSelect: () => setRemovingFooterEntry(entry),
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
                open={!!removingFooterEntry}
                title={t('footer.removeDialogTitle', { name: removingFooterEntry?.name ?? '' })}
                description={entries.length === 1 ? t('footer.removeDialogLastBody') : t('footer.removeDialogBody')}
                confirmLabel={t('footer.remove')}
                isLoading={isRemoving}
                onConfirm={handleRemoveConfirm}
                onClose={() => setRemovingFooterEntry(null)}
            />

            <FooterEntryDialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                entry={editingFooterEntry}
                partners={partnersNotInFooter}
                onSubmit={handleSubmit}
            />
        </>
    );
}
