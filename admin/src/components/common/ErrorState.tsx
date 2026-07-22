import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { MdOutlineErrorOutline } from "react-icons/md";
import { useLanguage } from "@/i18n";

interface ErrorStateProps {
    message: string;
    onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
    const { t } = useLanguage();
    return (
        <Flex direction="column" align="center" justify="center" gap={3} py={20} px={4} textAlign="center">
            <Box color={{ _light: "red.300", _dark: "red.700" }} fontSize="40px"><MdOutlineErrorOutline /></Box>
            <Text color="muted" fontSize="sm" maxW="360px">{message}</Text>
            {onRetry && (
                <Button
                    size="sm"
                    variant="outline"
                    borderColor="border"
                    color="text"
                    fontWeight="600"
                    onClick={onRetry}
                >
                    {t('common.retry')}
                </Button>
            )}
        </Flex>
    );
}
