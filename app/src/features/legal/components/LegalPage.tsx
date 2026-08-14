import {
    Box,
    Button,
    Container,
    Heading,
    Stack,
} from "@chakra-ui/react";
import { MdArrowBack } from "react-icons/md";
import { useNavigate, useParams } from "react-router-dom";
import {
    type LegalDocument,
    getDocuments,
} from "@/features/legal";
import { MarkdownViewer } from "./MarkdownViewer";
import { useLanguage } from "@/i18n";
import { ErrorState } from "@/components/common";
import { density } from "@/theme/density";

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
            <MdArrowBack /> {label ?? t('legal.backButton')}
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
            <Container maxW="4xl" px={density.gutter} py={{ base: 6, md: 8 }} marginInline="auto">
                <Stack gap={4}>
                    <ErrorState
                        title={t('legal.notFoundTitle')}
                        message={t('legal.notFoundBody')}
                    />
                    <BackButton />
                </Stack>
            </Container>
        );
    }

    return (
        <Box>
            <Container maxW="4xl" px={{ base: 4, md: 6 }} marginInline="auto">
                <Stack gap={{ base: 4, md: 6 }}>
                    {/* Both stay at every size. This route renders outside
                        the shell, so on compact the back button is the only
                        way out, and the title is the only thing naming the
                        screen once the document's own h1 is dropped. */}
                    <BackButton />
                    <Heading textStyle="pageTitle">{doc.title}</Heading>
                    <Box
                        borderWidth={{ base: "0", md: "1px" }}
                        borderColor="border"
                        bg={{ base: "transparent", md: "bg.panel" }}
                        borderRadius="surface"
                        p={{ base: 0, md: 8 }}
                    >
                        <MarkdownViewer>{doc.markdown}</MarkdownViewer>
                    </Box>
                </Stack>
            </Container>
        </Box>
    );
}
