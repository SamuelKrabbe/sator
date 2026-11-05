import { Box, Button, HStack, Input, Link, Stack, Text } from "@chakra-ui/react";
import { MdOpenInNew } from "react-icons/md";
import { useState } from "react";
import { FormField } from "@/components/common";
import { readPastoCerto, type PastoCertoReadResult } from "@/features/cultivars";
import { type DictKey, useLanguage } from "@/i18n";
import { ApiError } from "@/lib/api";
import { readableUrl } from "@/utils/url";
import { fieldLabel } from "./fields";

const READ_ERRORS: Record<string, DictKey> = {
    pasto_certo_url_invalid: 'pastoCerto.urlInvalidError',
    reader_unavailable: 'pastoCerto.readerUnavailableError',
    pasto_certo_not_loaded: 'pastoCerto.notLoadedError',
    pasto_certo_unreachable: 'pastoCerto.siteUnreachableError',
    pasto_certo_page_unrecognised: 'pastoCerto.pageUnrecognisedError',
};

// A API checa o mesmo; responder aqui poupa a espera por um reader que pode estar dormindo.
const PAGE_LINK = /^https:\/\/www\.pastocerto\.com\/details\/\S+$/;

export function PastoCertoFill({ onRead }: { onRead: (result: PastoCertoReadResult) => void }) {
    const { t } = useLanguage();
    const [link, setLink] = useState("");
    const [reading, setReading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<PastoCertoReadResult | null>(null);

    const read = async () => {
        if (reading) return;
        const url = link.trim();
        if (!PAGE_LINK.test(url)) {
            setError(t('pastoCerto.urlInvalidError'));
            return;
        }
        setError(null);
        setResult(null);
        setReading(true);
        try {
            const answer = await readPastoCerto(url);
            setResult(answer);
            onRead(answer);
        } catch (err) {
            const key = err instanceof ApiError && err.code ? READ_ERRORS[err.code] : undefined;
            setError(t(key ?? 'pastoCerto.genericError'));
        } finally {
            setReading(false);
        }
    };

    const labelOf = (field: string) => {
        const key = fieldLabel(field);
        return key ? t(key) : field;
    };

    return (
        // Contornado, não tonal: a superfície do diálogo é surfaceContainer no modo escuro, o que
        // escondia a caixa e deixava só o padding como um recuo solto.
        <Box as="section" aria-label={t('pastoCerto.fillTitle')} border="1px solid" borderColor="border" borderRadius="surface" p={4}>
            <Stack gap={3}>
                <HStack justify="space-between" align="baseline" gap={3} wrap="wrap">
                    <Text as="h3" textStyle="cardTitle" color="text">{t('pastoCerto.fillTitle')}</Text>
                    <Link href="https://www.pastocerto.com/" target="_blank" rel="noopener noreferrer" color="primary" textStyle="label">
                        {t('pastoCerto.openSite')}
                        <MdOpenInNew aria-hidden="true" />
                    </Link>
                </HStack>
                <FormField label={t('pastoCerto.linkLabel')} helpText={t('pastoCerto.linkHint')} errorText={error ?? undefined}>
                    <HStack gap={2} w="full">
                        <Input
                            type="url"
                            value={link}
                            placeholder="https://www.pastocerto.com/details/…"
                            onChange={(e) => setLink(readableUrl(e.target.value))}
                            // Enter enviaria o formulário de detalhes em volta deste campo.
                            onKeyDown={(e) => {
                                if (e.key !== "Enter") return;
                                e.preventDefault();
                                void read();
                            }}
                        />
                        <Button
                            type="button"
                            variant="outline"
                            borderColor="outline"
                            color="primary"
                            flexShrink={0}
                            loading={reading}
                            onClick={() => void read()}
                        >
                            {t('pastoCerto.fillButton')}
                        </Button>
                    </HStack>
                </FormField>
                <Box role="status" textStyle="bodySm" color="text">
                    {reading && <Text color="muted">{t('pastoCerto.reading')}</Text>}
                    {result && (
                        <Stack gap={1}>
                            <Text>{t('pastoCerto.readDone', { cultivar: result.cultivar })}</Text>
                            {result.missing.length > 0 && (
                                <Text color="muted">
                                    {t('pastoCerto.missing', { fields: result.missing.map(labelOf).join(", ") })}
                                </Text>
                            )}
                            {result.unrecognised.length > 0 && (
                                <Stack gap={0}>
                                    <Text color="muted">{t('pastoCerto.unrecognised')}</Text>
                                    {result.unrecognised.map((u) => (
                                        <Text key={u.field}>{labelOf(u.field)}: “{u.value}”</Text>
                                    ))}
                                </Stack>
                            )}
                        </Stack>
                    )}
                </Box>
            </Stack>
        </Box>
    );
}
