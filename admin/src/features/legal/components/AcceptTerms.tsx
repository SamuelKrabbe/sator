import {
  Box,
  Button,
  Checkbox,
  Flex,
  Icon,
  Stack,
  Text,
} from "@chakra-ui/react";
import { MdChevronRight, MdDescription, MdShield, MdVerifiedUser } from "react-icons/md";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLegalAcceptance } from "@/features/legal";
import { useLanguage } from "@/i18n";
import { AuthCard } from "@/features/auth";
import { density } from "@/theme/density";

declare const __APP_NAME__: string;

interface AcceptTermsProps {
  onAccept?: () => void;
}

interface DocLinkProps {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
}

export function DocLink({ icon, label, onClick }: DocLinkProps) {
  return (
    <Flex
      as="button"
      onClick={onClick}
      px={4}
      py={3}
      align="center"
      w="full"
      textAlign="left"
      borderRadius="control"
      _hover={{ bg: "border", transform: "translateX(2px)" }}
      _active={{ bg: "surfaceContainer.high", transform: "translateX(0)" }}
      transition="all 0.2s cubic-bezier(0.16, 1, 0.3, 1)"
    >
      <Flex
        align="center"
        justify="center"
        w="36px"
        h="36px"
        minW="36px"
        bg="border"
        borderRadius="control"
        color="muted"
        mr={4}
        flexShrink={0}
      >
        <Icon as={icon} boxSize={density.icon} />
      </Flex>

      <Text textStyle="body" color="text" fontWeight="label" flex="1" textAlign="left">
        {label}
      </Text>

      <Icon as={MdChevronRight} boxSize={density.icon} color="muted" flexShrink={0} />
    </Flex>
  );
}

export function AcceptTerms({ onAccept }: AcceptTermsProps) {
  const navigate = useNavigate();
  const { accept } = useLegalAcceptance();
  const [checked, setChecked] = useState(false);
  const { t } = useLanguage();

  function handleContinue() {
    if (!checked) return;

    accept();
    onAccept?.();
  }

  return (
    <AuthCard
      // Mais denso que os formulários: duas linhas de documento, um checkbox e um botão.
      maxW="440px"
      icon={MdVerifiedUser}
      title={t('legal.welcomeTitle', { appName: __APP_NAME__ })}
      subtitle={t('legal.intro')}
    >
      <Stack gap={6}>
        <Box
          bg="bg"
          border="1px solid"
          borderColor="border"
          borderRadius="surface"
          p={1}
        >
          <Stack gap={1}>
            <DocLink
              icon={MdShield}
              label={t('legal.privacyPolicy')}
              onClick={() => navigate("/legal/privacy")}
            />
            <Box borderBottomWidth="1px" borderColor="border/40" mx={3} />
            <DocLink
              icon={MdDescription}
              label={t('legal.termsOfUse')}
              onClick={() => navigate("/legal/terms")}
            />
          </Stack>
        </Box>

        <Checkbox.Root
          checked={checked}
          onCheckedChange={(e) => setChecked(e.checked === true)}
          alignItems="center"
          minH={density.control}
        >
          <Checkbox.HiddenInput />
          <Checkbox.Control
            // outline, não border: a caixa desmarcada precisa passar de 3:1 sobre a superfície.
            borderWidth="2px"
            borderColor="outline"
            _checked={{
              bg: "primary",
              borderColor: "primary",
              color: "onPrimary",
            }}
          />
          <Checkbox.Label
            textStyle="body"
            whiteSpace="normal"
            color="text"
          >
            {t('legal.checkboxLabel')}
          </Checkbox.Label>
        </Checkbox.Root>

        <Button
          onClick={handleContinue}
          disabled={!checked}
          bg={checked ? "primary" : "border"}
          color={checked ? "onPrimary" : "muted"}
          _hover={{ bg: checked ? "primary.hover" : "border" }}
          _active={{ bg: checked ? "primary.active" : "border" }}
          size="md"
          w="full"
          textStyle="label"
          borderRadius="control"
        >
          {t('legal.continueButton')}
        </Button>
      </Stack>
    </AuthCard>
  );
}
