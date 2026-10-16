import { useState, useEffect } from "react";
import { Box, Flex, Text, Button, HStack, Spinner, Badge, Drawer, IconButton } from "@chakra-ui/react";
import { toaster } from "@/components/ui";
import { 
  type CultivarResponse, 
  emptyDetailsForm, 
  detailsToForm, 
  cleanDetailsDTO,
  detailsFormError,
  useCultivars
} from "@/features/cultivars";
import { DetailsView } from "./DetailsView";
import { DetailsForm } from "./DetailsForm";
import { MdClose } from "react-icons/md";
import { ApiError } from "@/lib/api";
import { useLanguage } from "@/i18n";

interface Props {
  cultivar: CultivarResponse | null;
  open: boolean;
  onClose: () => void;
}

export function CultivarDetailsDrawer({ cultivar, open, onClose }: Props) {
  const { details, isDetailsLoading, error, saveDetails, setCultivarId } = useCultivars();
  const { t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(emptyDetailsForm());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && cultivar?.id) {
      setCultivarId(cultivar.id);
    }
  }, [open, cultivar?.id, setCultivarId]);

  useEffect(() => {
    if (!isDetailsLoading) {
      setForm(detailsToForm(details));
    }
  }, [details, isDetailsLoading]);

  const formError = detailsFormError(form);

  const errorDescription = (err: unknown): string => {
    if (err instanceof ApiError && err.code === 'range_inverted') return t('cultivarsDetails.rangeInvertedError');
    if (err instanceof ApiError && err.code === 'integer_required') return t('cultivarsDetails.integerRequiredError');
    if (err instanceof ApiError && err.code === 'indicator_out_of_range') return t('cultivarsDetails.indicatorOutOfRangeError');
    if (err instanceof ApiError && err.code === 'rainfall_negative') return t('cultivarsDetails.rainfallNegativeError');
    return t('cultivarsDetails.genericRetry');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveDetails(cleanDetailsDTO(form, detailsToForm(details)));
      setEditing(false);
      toaster.create({ title: t('cultivarsDetails.savedToast'), type: "success", duration: 3000, closable: true });
    } catch (err) {
      toaster.create({
        title: t('cultivarsDetails.saveErrorToast'),
        description: errorDescription(err),
        type: "error",
        duration: 4000,
        closable: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setEditing(false);
    setForm(detailsToForm(details));
  };

  return (
    <Drawer.Root 
      open={open} 
      onOpenChange={(e) => { 
        if (!e.open) {
          setCultivarId(null);
          setEditing(false);
          onClose(); 
        }
      }} 
      placement="end" 
      size="md"
    >
      <Drawer.Positioner>
        <Drawer.Content bg="surface" borderLeft="1px solid" borderColor="border" shadow="2xl" display="flex" flexDir="column" maxH="100dvh">

          {/* Header */}
          <Drawer.Header px={6} py={4} borderBottom="1px solid" borderColor="border">
            <Flex justify="space-between" align="center" gap={4}>
              <Box minW={0} flex={1}>
                <HStack gap={2} mb={1}>
                  <Text textStyle="cardTitle" color="text" truncate>
                    {cultivar?.name ?? "—"}
                  </Text>
                  {editing && (
                    <Badge textStyle="label" borderRadius="full" px={2} bg="primaryContainer" color="onPrimaryContainer">
                      {t('cultivarsDetails.editingBadge')}
                    </Badge>
                  )}
                </HStack>
                <Text textStyle="bodySm" color="muted">{t('cultivarsDetails.subtitle')}</Text>
              </Box>
              <HStack gap={2} flexShrink={0}>
                {!editing && !isDetailsLoading && !error && (
                  <Button
                    size="xs" variant="outline" borderRadius="full" px={3} textStyle="label"
                    color="primary" borderColor="primary" _hover={{ bg: "primaryContainer" }}
                    onClick={() => setEditing(true)}
                  >
                    {t('cultivarsDetails.editButton')}
                  </Button>
                )}
                <Drawer.CloseTrigger asChild>
                  <IconButton size="lg" variant="ghost" color="muted" w={7} h={7} minW={7} aria-label={t('cultivarsDetails.closeAria')}>
                    <MdClose />
                  </IconButton>
                </Drawer.CloseTrigger>
              </HStack>
            </Flex>
          </Drawer.Header>

          {/* Body */}
          <Drawer.Body flex={1} overflowY="auto" px={6} py={6}>
            {isDetailsLoading ? (
              <Flex justify="center" align="center" h="120px">
                <Spinner size="sm" color="primary" />
              </Flex>
            ) : editing ? (
              <DetailsForm form={form} onChange={setForm} error={formError} />
            ) : (
              <DetailsView details={error ? null : details} onEdit={() => setEditing(true)} />
            )}
          </Drawer.Body>

          {/* Footer */}
          {editing && (
            <Drawer.Footer px={6} py={4} borderTop="1px solid" borderColor="border">
              <HStack gap={3} justify="flex-end" w="full">
                <Button size="sm" variant="ghost" color="muted" onClick={handleCancel}>
                  {t('cultivarsDetails.cancelButton')}
                </Button>
                <Button
                  size="sm" bg="primary" color="onPrimary" px={6} textStyle="label"
                  loading={saving} disabled={formError !== null} onClick={handleSave}
                >
                  {t('cultivarsDetails.saveButton')}
                </Button>
              </HStack>
            </Drawer.Footer>
          )}

        </Drawer.Content>
      </Drawer.Positioner>
    </Drawer.Root>
  );
}
