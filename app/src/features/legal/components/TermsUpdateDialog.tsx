import { Box, Button, Dialog, Portal, Stack, Text } from "@chakra-ui/react";
import { MdDescription, MdShield } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "@/i18n";
import { DocLink } from "./AcceptTerms";

// Google's "we updated our terms": one agree button, no close. Agreeing is the act that
// records consent, so the dialog cannot be dismissed into using the app without it.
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
