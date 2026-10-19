import { Button, Flex, Icon, Text } from "@chakra-ui/react";
import { MdErrorOutline } from "react-icons/md";
import { useLanguage } from "@/i18n";
import { density } from "@/theme/density";

export interface ErrorStateProps {
    /** What to do next. Never a raw server string — callers pick copy from the
        error's machine-readable `code`, never by matching its message text. */
    message: string;
    title?: string;
    onRetry?: () => void;
}

export function ErrorState({ message, title, onRetry }: ErrorStateProps) {
    const { t } = useLanguage();
    return (
        <Flex
            direction="column"
            align="center"
            justify="center"
            textAlign="center"
            gap={3}
            py={8}
            px={density.gutter}
        >
            {/* Muted, not red: the title already says it failed, and colour
                stays reserved for meaning. */}
            <Icon as={MdErrorOutline} boxSize="32px" color="muted" aria-hidden="true" />
            <Text textStyle="cardTitle" color="text">{title ?? t("common.errorTitle")}</Text>
            <Text textStyle="bodySm" color="muted" maxW="44ch">{message}</Text>
            {onRetry && (
                <Button
                    size="sm"
                    minH={density.control}
                    variant="outline"
                    borderColor="border"
                    borderRadius="control"
                    color="text"
                    onClick={onRetry}
                    mt={1}
                >
                    {t("common.retry")}
                </Button>
            )}
        </Flex>
    );
}
