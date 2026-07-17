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

function BackButton({ label = "Voltar" }: { label?: string }) {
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
            <LuArrowLeft /> {label}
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
            <Container maxW="4xl" px={{ base: 4, md: 6 }} py={{ base: 6, md: 10 }}>
                <Stack gap={4}>
                    <Heading size={{ base: "md", md: "lg" }}>Documento não encontrado</Heading>
                    <Text color="fg.muted" fontSize="sm">
                        O documento solicitado não existe.
                    </Text>
                    <BackButton />
                </Stack>
            </Container>
        );
    }

    return (
        <Box>
            <Container maxW="4xl" px={{ base: 4, md: 6 }} >
                <Stack gap={{ base: 4, md: 6 }}>
                    <Box display={{ base: "none", md: "block" }}>
                        <BackButton />
                    </Box>
                    <Heading
                        size={{ base: "xl", md: "2xl" }}
                        letterSpacing="-0.02em"
                        display={{ base: "none", md: "block" }}
                    >
                        {doc.title}
                    </Heading>
                    <Box
                        borderWidth={{ base: "0", md: "1px" }}
                        borderColor="border"
                        bg={{ base: "transparent", md: "bg.panel" }}
                        rounded="lg"
                        p={{ base: 0, md: 8 }}
                    >
                        <MarkdownViewer>{doc.markdown}</MarkdownViewer>
                    </Box>
                </Stack>
            </Container>
        </Box>
    );
}
