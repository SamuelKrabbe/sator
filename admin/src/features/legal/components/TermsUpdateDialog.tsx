import { Box, Button, Dialog, Portal, Stack, Text } from "@chakra-ui/react";
import { MdDescription, MdShield } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "@/i18n";
import { DocLink } from "./AcceptTerms";

/** O "atualizamos nossos termos" do Google: um botão de concordar, sem fechar. Concordar é o ato
    que registra o consentimento, então o diálogo não pode ser dispensado para usar o app sem ele. */
export function TermsUpdateDialog({ onAccept }: { onAccept: () => void }) {
  const navigate = useNavigate();
  const { t } = useLanguage();

  return (
    <Dialog.Root role="alertdialog" open closeOnEscape={false} closeOnInteractOutside={false}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content maxW="sm" w="full">
            <Dialog.Header>
              <Dialog.Title textStyle="cardTitle">{t("legal.updateTitle")}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap={4}>
                <Text textStyle="body" color="text">{t("legal.updateBody")}</Text>
                <Box border="1px solid" borderColor="border" borderRadius="surface" p={1}>
                  <Stack gap={1}>
                    <DocLink icon={MdShield} label={t("legal.privacyPolicy")} onClick={() => navigate("/legal/privacy")} />
                    <DocLink icon={MdDescription} label={t("legal.termsOfUse")} onClick={() => navigate("/legal/terms")} />
                  </Stack>
                </Box>
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button bg="primary" color="onPrimary" _hover={{ bg: "primary.hover" }} textStyle="label" onClick={onAccept}>
                {t("legal.agreeButton")}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
