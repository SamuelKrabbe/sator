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
import { LuCheck, LuCopy } from "react-icons/lu";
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
            {copied ? <LuCheck /> : <LuCopy />}
        </IconButton>
    );
}

const components: Components = {
    h1: ({ children }) => (
        <Heading as="h1" size="2xl" fontWeight="semibold" mt={8} mb={4} letterSpacing="-0.02em">
            {children}
        </Heading>
    ),
    h2: ({ children }) => (
        <Heading as="h2" size="xl" fontWeight="semibold" mt={7} mb={3} letterSpacing="-0.02em">
            {children}
        </Heading>
    ),
    h3: ({ children }) => (
        <Heading as="h3" size="lg" fontWeight="semibold" mt={6} mb={3}>
            {children}
        </Heading>
    ),
    h4: ({ children }) => (
        <Heading as="h4" size="md" fontWeight="semibold" mt={5} mb={2}>
            {children}
        </Heading>
    ),
    p: ({ children }) => (
        <Text mb={4} lineHeight="1.7">
            {children}
        </Text>
    ),
    a: ({ children, href }) => (
        <Link
            href={href}
            color="blue.600"
            target="_blank"
            rel="noopener noreferrer"
        >
            {children}
        </Link>
    ),
    ul: ({ children }) => (
        <List.Root as="ul" mb={4} pl={5} gap={1}>
            {children}
        </List.Root>
    ),
    ol: ({ children }) => (
        <List.Root as="ol" mb={4} pl={5} gap={1}>
            {children}
        </List.Root>
    ),
    li: ({ children }) => (
        <List.Item lineHeight="1.7">{children}</List.Item>
    ),
    blockquote: ({ children }) => (
        <Blockquote.Root mb={4} borderInlineStartWidth="3px" borderColor="border.emphasized" pl={4} color="fg.muted">
            {children}
        </Blockquote.Root>
    ),
    hr: () => <Separator my={6} />,
    table: ({ children }) => (
        <Table.ScrollArea mb={4} borderWidth="1px" rounded="md">
            <Table.Root size="sm" variant="outline">
                {children}
            </Table.Root>
        </Table.ScrollArea>
    ),
    thead: ({ children }) => <Table.Header>{children}</Table.Header>,
    tbody: ({ children }) => <Table.Body>{children}</Table.Body>,
    tr: ({ children }) => <Table.Row>{children}</Table.Row>,
    th: ({ children }) => (
        <Table.ColumnHeader fontWeight="semibold" bg="bg.subtle">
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
                    px="1.5"
                    py="0.5"
                    rounded="sm"
                    fontSize="0.875em"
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
                        left={4}
                        fontSize="xs"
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
                    p={4}
                    pt={language ? 8 : 4}
                    rounded="md"
                    overflowX="auto"
                    borderWidth="1px"
                    borderColor="border.subtle"
                >
                    <Code
                        bg="transparent"
                        whiteSpace="pre"
                        fontSize="0.875em"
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

export const MarkdownViewer = memo(function MarkdownViewer({
    children,
}: MarkdownViewerProps) {
    return (
        <Box maxW="100%" overflowX="auto" fontSize="md">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
                {children}
            </ReactMarkdown>
        </Box>
    );
});
