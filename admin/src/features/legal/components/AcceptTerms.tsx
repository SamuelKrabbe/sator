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

declare const __APP_NAME__: string;

interface AcceptTermsProps {
  onAccept?: () => void;
}

export function AcceptTerms({ onAccept }: AcceptTermsProps) {
  const navigate = useNavigate();
  const { accept } = useLegalAcceptance();
  const [checked, setChecked] = useState(false);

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
      bg="gray.50"
      py={{ base: 8, md: 12 }}
      px={{ base: 4, md: 6 }}
      pt="max(env(safe-area-inset-top), 2rem)"
      pb="max(env(safe-area-inset-bottom), 2rem)"
    >
      <Container maxW="lg" px={0}>
        <Card.Root 
          size={{ base: "md", md: "lg" }} 
          variant="elevated"
          bg="white" // Explicitly white card background
          borderColor="gray.200"
        >
          <Card.Body p={{ base: 5, sm: 6, md: 8 }}>
            <Stack gap={{ base: 5, md: 6 }}>
              <Heading 
                size={{ base: "md", md: "lg" }}
                color="gray.900" // Forced high-contrast dark text
              >
                Bem-vindo ao {__APP_NAME__}
              </Heading>

              <Text color="gray.600" fontSize={{ base: "sm", md: "md" }}>
                Antes de continuar, leia e aceite nossa Política de
                Privacidade e nossos Termos de Uso.
              </Text>

              <Box>
                <Stack direction={{ base: "column", sm: "row" }} gap={3}>
                  <Button
                    variant="outline"
                    flex="1"
                    size={{ base: "md", md: "sm" }}
                    onClick={() => navigate("/legal/privacy")}
                    color="gray.700" // Clear visible button text
                    borderColor="gray.300" // Visible button border
                    _hover={{ bg: "gray.50" }}
                  >
                    Política de Privacidade
                  </Button>

                  <Button
                    variant="outline"
                    flex="1"
                    size={{ base: "md", md: "sm" }}
                    onClick={() => navigate("/legal/terms")}
                    color="gray.700"
                    borderColor="gray.300"
                    _hover={{ bg: "gray.50" }}
                  >
                    Termos de Uso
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
                  borderColor="gray.400" // Make the checkbox border visible
                />
                <Checkbox.Label 
                  fontSize="sm" 
                  lineHeight="1.5" 
                  whiteSpace="normal"
                  color="gray.800" // Forced dark text for the label
                >
                  Li e concordo com os documentos acima.
                </Checkbox.Label>
              </Checkbox.Root>

              <Button
                onClick={handleContinue}
                disabled={!checked}
                bg={checked ? "green.600" : "gray.200"} // Solid colors for guaranteed contrast
                color={checked ? "white" : "gray.400"}
                _hover={{ bg: checked ? "green.700" : "gray.200" }}
                size={{ base: "md", md: "sm" }}
                width="full"
              >
                Continuar
              </Button>
            </Stack>
          </Card.Body>
        </Card.Root>
      </Container>
    </Flex>
  );
}
