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
    getDocuments,
} from "@/features/legal";
import { MarkdownViewer } from "./MarkdownViewer";
import { useLanguage } from "@/i18n";

function BackButton({ label }: { label?: string }) {
    const navigate = useNavigate();
    const { t } = useLanguage();
    return (
        <Button
            w="fit-content"
            variant="ghost"
            color="fg"
            _hover={{ bg: "bg.muted", color: "fg" }}
            size="sm"
            onClick={() => navigate(-1)}
        >
            <LuArrowLeft /> {label ?? t('legal.backButton')}
        </Button>
    );
}

export function LegalPage() {
    const { document } = useParams();
    const { language, t } = useLanguage();
    const documents = getDocuments(language);
    const doc = document && document in documents
        ? documents[document as LegalDocument]
        : undefined;

    if (!doc) {
        return (
            <Container maxW="4xl" px={{ base: 4, md: 6 }} py={{ base: 6, md: 10 }} marginInline="auto">
                <Stack gap={4}>
                    <Heading size={{ base: "md", md: "lg" }}>{t('legal.notFoundTitle')}</Heading>
                    <Text color="fg.muted" fontSize="sm">
                        {t('legal.notFoundBody')}
                    </Text>
                    <BackButton />
                </Stack>
            </Container>
        );
    }

    return (
        <Box>
            <Container maxW="4xl" px={{ base: 4, md: 6 }} marginInline="auto">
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
