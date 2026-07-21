import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { MdOutlineErrorOutline } from "react-icons/md";

interface ErrorStateProps {
    message: string;
    onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
    return (
        <Flex direction="column" align="center" justify="center" gap={3} py={20} px={4} textAlign="center">
            <Box color="red.300" fontSize="40px"><MdOutlineErrorOutline /></Box>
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
                    Tentar novamente
                </Button>
            )}
        </Flex>
    );
}
