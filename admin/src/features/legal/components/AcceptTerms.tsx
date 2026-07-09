import {
  Box,
  Button,
  Card,
  Checkbox,
  Container,
  Heading,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

interface AcceptTermsProps {
  onAccept: () => void;
}

export function AcceptTerms({ onAccept }: AcceptTermsProps) {
  const navigate = useNavigate();
  const [accepted, setAccepted] = useState(false);

  function handleContinue() {
    if (!accepted) return;

    localStorage.setItem("legalAccepted", "true");
    onAccept();
  }

  return (
    <Container maxW="lg" py={12}>
      <Card.Root>
        <Card.Body>
          <Stack gap={6}>
            <Heading size="lg">Bem-vindo ao Sator</Heading>

            <Text color="fg.muted">
              Antes de continuar, leia e aceite nossa Política de
              Privacidade e nossos Termos de Uso.
            </Text>

            <Box>
              <Stack gap={2}>
                <Button
                    variant="outline"
                    onClick={() => navigate("/legal/privacy")}
                >
                    Política de Privacidade
                </Button>

                <Button
                    variant="outline"
                    onClick={() => navigate("/legal/terms")}
                >
                    Termos de Uso
                </Button>
              </Stack>
            </Box>

            <Checkbox.Root
              checked={accepted}
              onCheckedChange={(e) => setAccepted(e.checked === true)}
            >
              <Checkbox.HiddenInput />
              <Checkbox.Control />
              <Checkbox.Label>
                Li e concordo com os documentos acima.
              </Checkbox.Label>
            </Checkbox.Root>

            <Button
              onClick={handleContinue}
              disabled={!accepted}
              colorPalette="green"
            >
              Continuar
            </Button>
          </Stack>
        </Card.Body>
      </Card.Root>
    </Container>
  );
}
