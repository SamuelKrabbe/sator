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
        <Heading as="h1" size={{ base: "xl", md: "2xl" }} fontWeight="semibold" mt={{ base: 6, md: 8 }} mb={{ base: 3, md: 4 }} letterSpacing="-0.02em">
            {children}
        </Heading>
    ),
    h2: ({ children }) => (
        <Heading as="h2" size={{ base: "lg", md: "xl" }} fontWeight="semibold" mt={{ base: 5, md: 7 }} mb={{ base: 2, md: 3 }} letterSpacing="-0.02em">
            {children}
        </Heading>
    ),
    h3: ({ children }) => (
        <Heading as="h3" size={{ base: "md", md: "lg" }} fontWeight="semibold" mt={{ base: 4, md: 6 }} mb={{ base: 2, md: 3 }}>
            {children}
        </Heading>
    ),
    h4: ({ children }) => (
        <Heading as="h4" size={{ base: "sm", md: "md" }} fontWeight="semibold" mt={{ base: 3, md: 5 }} mb={2}>
            {children}
        </Heading>
    ),
    p: ({ children }) => (
        <Text mb={4} lineHeight="1.7" fontSize={{ base: "sm", md: "md" }}>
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
        <List.Item lineHeight="1.7" fontSize={{ base: "sm", md: "md" }}>{children}</List.Item>
    ),
    blockquote: ({ children }) => (
        <Blockquote.Root mb={4} borderInlineStartWidth="3px" borderColor="border.emphasized" pl={4} color="fg.muted" fontSize={{ base: "sm", md: "md" }}>
            {children}
        </Blockquote.Root>
    ),
    hr: () => <Separator my={6} />,
    table: ({ children }) => (
        <Table.ScrollArea mb={4} borderWidth="1px" rounded="md">
            <Table.Root size="sm" variant="outline" fontSize={{ base: "xs", md: "sm" }}>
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
                        left={{ base: 3, md: 4 }}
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
                    p={{ base: 3, md: 4 }}
                    pt={language ? { base: 7, md: 8 } : { base: 3, md: 4 }}
                    rounded="md"
                    overflowX="auto"
                    borderWidth="1px"
                    borderColor="border.subtle"
                >
                    <Code
                        bg="transparent"
                        whiteSpace="pre"
                        fontSize={{ base: "0.8em", md: "0.875em" }}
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
        <Box maxW="100%" overflowX="hidden" fontSize={{ base: "sm", md: "md" }}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
                {children}
            </ReactMarkdown>
        </Box>
    );
});
