import {
    Box,
    Button,
    Container,
    Heading,
    Stack,
    Text,
} from "@chakra-ui/react";
import { LuArrowLeft } from "react-icons/lu";
import { useNavigate, useParams } from "react-router-dom";
import {
    type LegalDocument,
    documents,
    MarkdownViewer,
} from "@/features/legal";

function BackButton() {
    const navigate = useNavigate();
    return (
        <Button
            w="fit-content"
            variant="ghost"
            color="gray.700"
            _hover={{ bg: "gray.100", color: "gray.600" }}
            size="sm"
            onClick={() => navigate(-1)}
        >
            <LuArrowLeft /> Voltar
        </Button>
    );
}

export function LegalPage() {
    const { document } = useParams();
    const doc = document && document in documents
        ? documents[document as LegalDocument]
        : undefined;

    if (!doc) {
        return (
            <Container maxW="4xl" py={10}>
                <Stack gap={4}>
                    <Heading size="lg">Documento não encontrado</Heading>
                    <Text color="fg.muted">
                        O documento solicitado não existe.
                    </Text>
                    <BackButton />
                </Stack>
            </Container>
        );
    }

    return (
        <Container maxW="4xl" py={10}>
            <Stack gap={6}>
                <BackButton />
                <Heading size="2xl" letterSpacing="-0.02em">
                    {doc.title}
                </Heading>
                <Box
                    borderWidth="1px"
                    borderColor="border"
                    bg="bg.panel"
                    rounded="lg"
                    p={{ base: 5, md: 8 }}
                >
                    <MarkdownViewer>{doc.markdown}</MarkdownViewer>
                </Box>
            </Stack>
        </Container>
    );
}
