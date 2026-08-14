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

function CopyButton({ text }: { text: string }) {
    const [copied, setCopied] = useState(false);

    return (
        <IconButton
            aria-label={copied ? "Copiado" : "Copiar"}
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

// Sator's four-role budget for this screen: pageTitle, sectionTitle,
// cardTitle, body. h3/h4 collapse onto cardTitle, and bodySm is dropped
// entirely — table cells, code text and the code-language caption all read
// as body instead, so the whole viewer never introduces a fifth role.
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
        <Text mb={4} lineHeight="1.7" textStyle="body">
            {children}
        </Text>
    ),
    a: ({ children, href }) => (
        <Link
            href={href}
            color="primary"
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
        <List.Item lineHeight="1.7" textStyle="body">{children}</List.Item>
    ),
    blockquote: ({ children }) => (
        <Blockquote.Root mb={4} borderInlineStartWidth="3px" borderColor="border.emphasized" pl={4} color="fg.muted" textStyle="body">
            {children}
        </Blockquote.Root>
    ),
    hr: () => <Separator my={6} />,
    table: ({ children }) => (
        <Table.ScrollArea mb={4} borderWidth="1px" borderRadius="control">
            <Table.Root size="sm" variant="outline" textStyle="body">
                {children}
            </Table.Root>
        </Table.ScrollArea>
    ),
    thead: ({ children }) => <Table.Header>{children}</Table.Header>,
    tbody: ({ children }) => <Table.Body>{children}</Table.Body>,
    tr: ({ children }) => <Table.Row>{children}</Table.Row>,
    th: ({ children }) => (
        <Table.ColumnHeader bg="bg.subtle">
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
                    py="0"
                    borderRadius="control"
                    textStyle="body"
                    bg="bg.muted"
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
                        textStyle="body"
                        color="fg.subtle"
                        fontFamily="mono"
                        userSelect="none"
                    >
                        {language}
                    </Text>
                )}
                <CopyButton text={codeText} />
                <Box
                    as="pre"
                    bg="bg.muted"
                    p={{ base: 3, md: 4 }}
                    pt={language ? { base: 6, md: 8 } : { base: 3, md: 4 }}
                    borderRadius="control"
                    overflowX="auto"
                    borderWidth="1px"
                    borderColor="border.subtle"
                >
                    <Code
                        bg="transparent"
                        whiteSpace="pre"
                        textStyle="body"
                        lineHeight="1.6"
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
        <Box maxW="100%" overflowX="hidden">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
                {body}
            </ReactMarkdown>
        </Box>
    );
});
