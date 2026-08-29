import { Flex, Spinner } from "@chakra-ui/react";

export function LoadingSpinner() {
    return (
        <Flex align="center" justify="center" w="full" minH="100vh">
            <Spinner size="lg" />
        </Flex>
    );
}
