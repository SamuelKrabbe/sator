import {
  Box,
  Button,
  Checkbox,
  Flex,
  Heading,
  Icon,
  Separator,
  Stack,
  Text,
  VStack,
} from "@chakra-ui/react";
import { MdChevronRight, MdDescription, MdShield, MdVerifiedUser } from "react-icons/md";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLegalAcceptance } from "@/features/legal";
import { useLanguage } from "@/i18n";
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
        boxSize={density.touch}
        bg="border"
        borderRadius="control"
        color="muted"
        mr={4}
        flexShrink={0}
      >
        <Icon as={icon} boxSize={density.icon} />
      </Flex>

      <Text textStyle="body" color="text" flex="1" textAlign="left">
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
    <Flex
      as="main"
      minH="100vh"
      align="center"
      justify="center"
      bg="bg"
      py={{ base: 8, md: 12 }}
      px={{ base: 4, md: 6 }}
      pt="max(env(safe-area-inset-top), 2rem)"
      pb="max(env(safe-area-inset-bottom), 2rem)"
    >
      {/* Subtle background pattern — matches SignIn */}
      <Box
        position="fixed"
        inset={0}
        zIndex={0}
        bgGradient="to-br"
        gradientFrom="surfaceContainer"
        gradientTo="bg"
        opacity={0.6}
        pointerEvents="none"
      />

      <Box
        position="relative"
        zIndex={1}
        w="full"
        maxW="440px"
        bg="surface"
        borderRadius="surface"
        border="1px solid"
        borderColor="border"
        boxShadow={{ _light: "0 8px 40px -8px rgba(0,0,0,0.12)", _dark: "0 8px 40px -8px rgba(0,0,0,0.5)" }}
        overflow="hidden"
      >
        {/* Top accent bar */}
        <Box h="4px" bg="primary" />

        <VStack gap={6} p={{ base: 6, md: 8 }} align="stretch">
          <VStack gap={3} align="center">
            <Flex
              align="center"
              justify="center"
              w={12}
              h={12}
              borderRadius="control"
              bg="primary"
              color="onPrimary"
            >
              <MdVerifiedUser size={24} />
            </Flex>
            <VStack gap={1} align="center">
              <Heading
                as="h1"
                textStyle="pageTitle"
                color="text"
                textAlign="center"
              >
                {t('legal.welcomeTitle', { appName: __APP_NAME__ })}
              </Heading>
              <Text textStyle="bodySm" color="muted" textAlign="center">
                {t('legal.intro')}
              </Text>
            </VStack>
          </VStack>

          <Separator />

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
              // outline, not border: the unchecked box must clear 3:1 on the surface.
              borderWidth="2px"
              borderColor="outline"
              _checked={{
                bg: "primary",
                borderColor: "primary",
                color: "onPrimary",
              }}
            />
            <Checkbox.Label
              textStyle="bodySm"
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
            minH={12}
            w="full"
            textStyle="label"
            borderRadius="control"
          >
            {t('legal.continueButton')}
          </Button>
        </VStack>
      </Box>
    </Flex>
  );
}
