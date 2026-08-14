import { memo, useState } from "react";
import {
    Box,
    Code,
    Heading,
    Text,
    Link,
    List,
    Table,
    Blockquote,
    Separator,
    IconButton,
} from "@chakra-ui/react";
import { MdCheck, MdContentCopy } from "react-icons/md";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useLanguage } from "@/i18n";

function CopyButton({ text }: { text: string }) {
    const [copied, setCopied] = useState(false);
    const { t } = useLanguage();

    return (
        <IconButton
            aria-label={copied ? t('markdown.copied') : t('markdown.copy')}
            size="xs"
            variant="ghost"
            position="absolute"
            top={2}
            right={2}
            onClick={async () => {
                await navigator.clipboard.writeText(text);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
            }}
        >
            {copied ? <MdCheck /> : <MdContentCopy />}
        </IconButton>
    );
}

const components: Components = {
    h1: ({ children }) => (
        <Heading as="h1" textStyle="pageTitle" mt={{ base: 6, md: 8 }} mb={{ base: 3, md: 4 }}>
            {children}
        </Heading>
    ),
    h2: ({ children }) => (
        <Heading as="h2" textStyle="sectionTitle" mt={{ base: 4, md: 6 }} mb={{ base: 2, md: 3 }}>
            {children}
        </Heading>
    ),
    h3: ({ children }) => (
        <Heading as="h3" textStyle="cardTitle" mt={{ base: 4, md: 6 }} mb={{ base: 2, md: 3 }}>
            {children}
        </Heading>
    ),
    h4: ({ children }) => (
        <Heading as="h4" textStyle="cardTitle" mt={{ base: 3, md: 4 }} mb={2}>
            {children}
        </Heading>
    ),
    p: ({ children }) => (
        <Text mb={4} textStyle="body">
            {children}
        </Text>
    ),
    a: ({ children, href }) => (
        <Link
            href={href}
            color={{ _light: "blue.600", _dark: "blue.300" }}
            target="_blank"
            rel="noopener noreferrer"
        >
            {children}
        </Link>
    ),
    ul: ({ children }) => (
        <List.Root as="ul" mb={4} pl={4} gap={1}>
            {children}
        </List.Root>
    ),
    ol: ({ children }) => (
        <List.Root as="ol" mb={4} pl={4} gap={1}>
            {children}
        </List.Root>
    ),
    li: ({ children }) => (
        <List.Item textStyle="body">{children}</List.Item>
    ),
    blockquote: ({ children }) => (
        <Blockquote.Root mb={4} borderInlineStartWidth="3px" borderColor="border" pl={4} color="muted" textStyle="body">
            {children}
        </Blockquote.Root>
    ),
    hr: () => <Separator my={6} />,
    table: ({ children }) => (
        <Table.ScrollArea mb={4} borderWidth="1px" borderRadius="surface">
            <Table.Root size="sm" variant="outline" textStyle="body">
                {children}
            </Table.Root>
        </Table.ScrollArea>
    ),
    thead: ({ children }) => <Table.Header>{children}</Table.Header>,
    tbody: ({ children }) => <Table.Body>{children}</Table.Body>,
    tr: ({ children }) => <Table.Row>{children}</Table.Row>,
    th: ({ children }) => (
        <Table.ColumnHeader bg="surfaceContainer">
            {children}
        </Table.ColumnHeader>
    ),
    td: ({ children }) => <Table.Cell>{children}</Table.Cell>,
    code({ children, className, ...props }) {
        const inline = !className;
        const language = className?.replace("language-", "");
        const codeText = String(children).replace(/\n$/, "");

        if (inline) {
            return (
                <Code
                    px="2"
                    py="1"
                    borderRadius="control"
                    bg="surfaceContainer"
                    colorPalette="gray"
                    {...props}
                >
                    {children}
                </Code>
            );
        }

        return (
            <Box position="relative" mb={4} role="group">
                {language && (
                    <Text
                        position="absolute"
                        top={2}
                        left={{ base: 3, md: 4 }}
                        color="muted"
                        fontFamily="mono"
                        userSelect="none"
                    >
                        {language}
                    </Text>
                )}
                <CopyButton text={codeText} />
                <Box
                    as="pre"
                    bg="surfaceContainer"
                    p={{ base: 3, md: 4 }}
                    pt={language ? 8 : { base: 3, md: 4 }}
                    borderRadius="surface"
                    overflowX="auto"
                    borderWidth="1px"
                    borderColor="border"
                >
                    <Code
                        bg="transparent"
                        whiteSpace="pre"
                        textStyle="body"
                        {...props}
                    >
                        {children}
                    </Code>
                </Box>
            </Box>
        );
    },
};

interface MarkdownViewerProps {
    children: string;
}

// The screen owns its title — LegalPage renders it as the page heading, in the
// app's own language, in the same place every other screen puts one. The .md
// keeps its h1 because those files are also read standalone, so it is dropped
// here rather than deleted from the source.
const LEADING_TITLE = /^#[^\S\n]+[^\n]*\n+/;

export const MarkdownViewer = memo(function MarkdownViewer({
    children,
}: MarkdownViewerProps) {
    const body = children.trimStart().replace(LEADING_TITLE, "");
    return (
        <Box maxW="100%" overflowX="hidden" textStyle="body">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
                {body}
            </ReactMarkdown>
        </Box>
    );
});
