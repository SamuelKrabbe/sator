import { useState, useEffect } from "react";
import { Box, Flex, Text, Button, HStack, Spinner, Badge, Drawer, IconButton } from "@chakra-ui/react";
import { toaster } from "@/components/ui";
import { 
  type CultivarResponse, 
  emptyDetailsForm, 
  detailsToForm, 
  cleanDetailsDTO,
  useCultivars
} from "@/features/cultivars";
import { DetailsView } from "./DetailsView";
import { DetailsForm } from "./DetailsForm";
import { MdClose } from "react-icons/md";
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

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveDetails(cleanDetailsDTO(form));
      setEditing(false);
      toaster.create({ title: t('cultivarsDetails.savedToast'), type: "success", duration: 3000, closable: true });
    } catch (err) {
      toaster.create({
        title: t('cultivarsDetails.saveErrorToast'),
        description: err instanceof Error ? err.message : t('cultivarsDetails.genericRetry'),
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
          <Drawer.Header px={6} py={5} borderBottom="1px solid" borderColor="border">
            <Flex justify="space-between" align="center" gap={4}>
              <Box minW={0} flex={1}>
                <HStack gap={2} mb={0.5}>
                  <Text fontWeight="700" fontSize="md" color="text" truncate>
                    {cultivar?.name ?? "—"}
                  </Text>
                  {editing && (
                    <Badge fontSize="10px" borderRadius="full" px={2} bg={{ _light: "pasture.100", _dark: "pasture.800" }} color={{ _light: "pasture.700", _dark: "pasture.200" }}>
                      {t('cultivarsDetails.editingBadge')}
                    </Badge>
                  )}
                </HStack>
                <Text fontSize="xs" color="muted">{t('cultivarsDetails.subtitle')}</Text>
              </Box>
              <HStack gap={2} flexShrink={0}>
                {!editing && !isDetailsLoading && !error && (
                  <Button
                    size="xs" variant="outline" borderRadius="full" px={3} fontWeight="600"
                    color={{ _light: "pasture.700", _dark: "pasture.300" }} borderColor={{ _light: "pasture.200", _dark: "pasture.700" }} _hover={{ bg: { _light: "pasture.50", _dark: "pasture.900" } }}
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
                <Spinner size="sm" color={{ _light: "pasture.500", _dark: "pasture.400" }} />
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
                <Button size="sm" variant="ghost" color="muted" onClick={handleCancel}>
                  {t('cultivarsDetails.cancelButton')}
                </Button>
                <Button
                  size="sm" bg="primary" color={{ _light: "white", _dark: "gray.900" }} px={6} fontWeight="600"
                  loading={saving} onClick={handleSave}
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
