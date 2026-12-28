import {
    Box,
    Button,
    Container,
    Flex,
    Heading,
    IconButton,
    Stack,
} from "@chakra-ui/react";
import { MdArrowBack } from "react-icons/md";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
    type LegalDocument,
    getDocuments,
} from "../documents";
import { MarkdownViewer } from "./MarkdownViewer";
import { useLanguage } from "@/i18n";
import { HEADER_HEIGHT } from "@/constants/layout";
import { ErrorState } from "@/components/common";
import { density } from "@/theme/density";

// Um cold load (link compartilhado) não tem entrada do app atrás, então Up vai para a home
// em vez de sair do app.
function useBack() {
    const navigate = useNavigate();
    const location = useLocation();
    return () => (location.key === "default" ? navigate("/", { replace: true }) : navigate(-1));
}

function BackButton({ label }: { label?: string }) {
    const back = useBack();
    const { t } = useLanguage();
    return (
        <Button
            w="fit-content"
            variant="ghost"
            color="text"
            _hover={{ bg: "surfaceContainer.high", color: "text" }}
            size="sm"
            // A seta é a marca mais à esquerda da tela, então fica na borda do título em vez de
            // recuada pelo próprio padding.
            ps={0}
            onClick={back}
        >
            <MdArrowBack /> {label ?? t('legal.backButton')}
        </Button>
    );
}

export function LegalPage() {
    const back = useBack();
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
            {/* Uma top app bar do M3, fixa: uma política é longa, e a saída precisa ficar ao alcance.
                Fora do shell, então ela mesma reserva a status bar. */}
            <Flex
                as="header"
                position="sticky"
                top={0}
                zIndex="sticky"
                bg="surface"
                borderBottom="1px solid"
                borderColor="border"
                pt="env(safe-area-inset-top)"
                h={HEADER_HEIGHT}
                boxSizing="content-box"
                align="center"
                gap={1}
                px={{ base: 1, md: 3 }}
            >
                <IconButton
                    aria-label={t('legal.backButton')}
                    variant="ghost"
                    color="text"
                    _hover={{ bg: "surfaceContainer.high", color: "text" }}
                    borderRadius="full"
                    onClick={back}
                >
                    <MdArrowBack />
                </IconButton>
                <Heading as="h1" textStyle="sectionTitle" truncate>{doc.title}</Heading>
            </Flex>
            <Container
                maxW="4xl"
                px={{ base: 4, md: 6 }}
                py={{ base: 6, md: 8 }}
                marginInline="auto"
            >
                <Box
                    borderWidth={{ base: "0", md: "1px" }}
                    borderColor="border"
                    bg={{ base: "transparent", md: "surface" }}
                    borderRadius="surface"
                    p={{ base: 0, md: 8 }}
                >
                    <MarkdownViewer>{doc.markdown}</MarkdownViewer>
                </Box>
            </Container>
        </Box>
    );
}
