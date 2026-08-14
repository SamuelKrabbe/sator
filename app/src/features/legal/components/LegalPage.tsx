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
            color="text"
            _hover={{ bg: "surfaceContainer", color: "text" }}
            size="sm"
            // Flush start: the arrow is the leftmost mark on the screen, so it
            // has to sit on the same edge as the title under it, not inset by
            // the button's own padding.
            ps={0}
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
            {/* Renders outside the shell, so nothing above it reserves the
                status bar — without the inset the back button sits under it. */}
            <Container
                maxW="4xl"
                px={{ base: 4, md: 6 }}
                pt="calc({spacing.safeTop} + {spacing.6})"
                pb={{ base: 6, md: 8 }}
                marginInline="auto"
            >
                <Stack gap={{ base: 4, md: 6 }}>
                    {/* Both stay at every size. This route renders outside
                        the shell, so on compact the back button is the only
                        way out, and the title is the only thing naming the
                        screen once the document's own h1 is dropped. */}
                    <BackButton />
                    <Heading as="h1" textStyle="pageTitle">{doc.title}</Heading>
                    <Box
                        borderWidth={{ base: "0", md: "1px" }}
                        borderColor="border"
                        bg={{ base: "transparent", md: "surface" }}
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
