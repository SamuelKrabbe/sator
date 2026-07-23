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
import { LuChevronRight, LuFileText, LuShield, LuShieldCheck } from "react-icons/lu";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLegalAcceptance } from "@/features/legal";
import { useLanguage } from "@/i18n";

declare const __APP_NAME__: string;

interface AcceptTermsProps {
  onAccept?: () => void;
}

interface DocLinkProps {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
}

function DocLink({ icon, label, onClick }: DocLinkProps) {
  return (
    <Flex
      as="button"
      type="button"
      onClick={onClick}
      px={3.5}
      py={3}
      align="center"
      w="full"
      textAlign="left"
      borderRadius="xl"
      _hover={{ bg: "border", transform: "translateX(2px)" }}
      _active={{ bg: { _light: "gray.100", _dark: "gray.600" }, transform: "translateX(0)" }}
      transition="all 0.2s cubic-bezier(0.16, 1, 0.3, 1)"
    >
      <Flex
        align="center"
        justify="center"
        w="36px"
        h="36px"
        minW="36px"
        bg="border"
        borderRadius="lg"
        color="muted"
        mr={3.5}
        flexShrink={0}
      >
        <Icon as={icon} fontSize="md" />
      </Flex>

      <Text fontSize="sm" color="text" fontWeight="500" flex="1" textAlign="left">
        {label}
      </Text>

      <Icon as={LuChevronRight} fontSize="md" color="muted" flexShrink={0} />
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
        gradientFrom={{ _light: "pasture.50", _dark: "pasture.900" }}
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
        borderRadius="2xl"
        border="1px solid"
        borderColor="border"
        boxShadow={{ _light: "0 8px 40px -8px rgba(0,0,0,0.12)", _dark: "0 8px 40px -8px rgba(0,0,0,0.5)" }}
        overflow="hidden"
      >
        {/* Top accent bar */}
        <Box h="4px" bg={{ _light: "pasture.600", _dark: "pasture.400" }} />

        <VStack gap={6} p={{ base: 6, md: 8 }} align="stretch">
          <VStack gap={3} align="center">
            <Flex
              align="center"
              justify="center"
              w={12}
              h={12}
              borderRadius="xl"
              bg={{ _light: "pasture.600", _dark: "pasture.400" }}
              color={{ _light: "white", _dark: "gray.900" }}
            >
              <LuShieldCheck size={24} />
            </Flex>
            <VStack gap={0.5} align="center">
              <Heading
                fontSize="xl"
                fontWeight="700"
                color="text"
                letterSpacing="-0.02em"
                textAlign="center"
              >
                {t('legal.welcomeTitle', { appName: __APP_NAME__ })}
              </Heading>
              <Text fontSize="sm" color="muted" textAlign="center">
                {t('legal.intro')}
              </Text>
            </VStack>
          </VStack>

          <Separator />

          <Box
            bg="bg"
            border="1px solid"
            borderColor="border"
            borderRadius="2xl"
            p={1.5}
          >
            <Stack gap={1}>
              <DocLink
                icon={LuShield}
                label={t('legal.privacyPolicy')}
                onClick={() => navigate("/legal/privacy")}
              />
              <Box borderBottomWidth="1px" borderColor="border/40" mx={3} />
              <DocLink
                icon={LuFileText}
                label={t('legal.termsOfUse')}
                onClick={() => navigate("/legal/terms")}
              />
            </Stack>
          </Box>

          <Checkbox.Root
            checked={checked}
            onCheckedChange={(e) => setChecked(e.checked === true)}
            alignItems="flex-start"
          >
            <Checkbox.HiddenInput />
            <Checkbox.Control
              mt={0.5}
              borderColor="border"
              _checked={{
                bg: { _light: "pasture.600", _dark: "pasture.400" },
                borderColor: { _light: "pasture.600", _dark: "pasture.400" },
                color: { _light: "white", _dark: "gray.900" },
              }}
            />
            <Checkbox.Label
              fontSize="sm"
              lineHeight="1.5"
              whiteSpace="normal"
              color="text"
            >
              {t('legal.checkboxLabel')}
            </Checkbox.Label>
          </Checkbox.Root>

          <Button
            onClick={handleContinue}
            disabled={!checked}
            bg={checked ? { _light: "pasture.600", _dark: "pasture.400" } : "border"}
            color={checked ? { _light: "white", _dark: "gray.900" } : "muted"}
            _hover={{ bg: checked ? { _light: "pasture.700", _dark: "pasture.300" } : "border" }}
            _active={{ bg: checked ? { _light: "pasture.800", _dark: "pasture.500" } : "border" }}
            size="md"
            w="full"
            fontWeight="600"
            fontSize="sm"
            borderRadius="lg"
          >
            {t('legal.continueButton')}
          </Button>
        </VStack>
      </Box>
    </Flex>
  );
}
