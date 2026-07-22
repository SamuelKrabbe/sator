import {
  Box,
  Button,
  Card,
  Checkbox,
  Container,
  Flex,
  Heading,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLegalAcceptance } from "@/features/legal";
import { useLanguage } from "@/i18n";

declare const __APP_NAME__: string;

interface AcceptTermsProps {
  onAccept?: () => void;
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
      <Container maxW="lg" px={0}>
        <Card.Root 
          size={{ base: "md", md: "lg" }}
          variant="elevated"
          bg="surface"
          borderColor="border"
        >
          <Card.Body p={{ base: 5, sm: 6, md: 8 }}>
            <Stack gap={{ base: 5, md: 6 }}>
              <Heading
                size={{ base: "md", md: "lg" }}
                color="text"
              >
                {t('legal.welcomeTitle', { appName: __APP_NAME__ })}
              </Heading>

              <Text color="muted" fontSize={{ base: "sm", md: "md" }}>
                {t('legal.intro')}
              </Text>

              <Box>
                <Stack direction={{ base: "column", sm: "row" }} gap={3}>
                  <Button
                    variant="outline"
                    flex="1"
                    size={{ base: "md", md: "sm" }}
                    onClick={() => navigate("/legal/privacy")}
                    color="text"
                    borderColor="border"
                    _hover={{ bg: "border" }}
                  >
                    {t('legal.privacyPolicy')}
                  </Button>

                  <Button
                    variant="outline"
                    flex="1"
                    size={{ base: "md", md: "sm" }}
                    onClick={() => navigate("/legal/terms")}
                    color="text"
                    borderColor="border"
                    _hover={{ bg: "border" }}
                  >
                    {t('legal.termsOfUse')}
                  </Button>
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
                bg={checked ? "primary" : "border"}
                color={checked ? "white" : "muted"}
                _hover={{ bg: checked ? "primaryHover" : "border" }}
                size={{ base: "md", md: "sm" }}
                width="full"
              >
                {t('legal.continueButton')}
              </Button>
            </Stack>
          </Card.Body>
        </Card.Root>
      </Container>
    </Flex>
  );
}
