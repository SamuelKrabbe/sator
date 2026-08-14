import { Box, Flex, Heading, Separator, Text, VStack } from "@chakra-ui/react";
import type { ReactElement, ReactNode } from "react";
import { density } from "@/theme/density";

export interface AuthCardProps {
    icon: React.ElementType;
    title: string;
    subtitle?: string;
    children: ReactNode;
    /** Rendered under the card, outside its surface — the "already have an account?" line. */
    footer?: ReactNode;
    /** Widen the column for a screen whose content is denser than a form. */
    maxW?: string;
}

export function AuthCard({ icon: IconComponent, title, subtitle, children, footer, maxW = "400px" }: AuthCardProps): ReactElement {
    return (
        // Every consumer renders full-screen outside the shell, so nothing
        // above it reserves the notch or the home-indicator bar.
        <Flex
            data-testid="auth-card-shell"
            minH="100vh"
            bg="bg"
            align="center"
            justify="center"
            px={{ base: 4, md: 6 }}
            pt="calc({spacing.safeTop} + {spacing.8})"
            pb="calc({spacing.safeBottom} + {spacing.8})"
        >
            <Box
                position="fixed"
                inset={0}
                zIndex={0}
                bgGradient="to-br"
                // primaryContainer's light step is pasture.100, one step
                // darker than the pasture.50 this replaces — a token gap,
                // not a screen decision (see task-6-report.md).
                gradientFrom="primaryContainer"
                gradientTo="bg"
                opacity={0.6}
                pointerEvents="none"
            />

            <VStack data-testid="auth-card-column" position="relative" zIndex={1} w="full" maxW={maxW} gap={4} align="stretch">
                <Box
                    bg="surface"
                    borderRadius="surface"
                    border="1px solid"
                    borderColor="border"
                    boxShadow={{ _light: "0 8px 40px -8px rgba(0,0,0,0.12)", _dark: "0 8px 40px -8px rgba(0,0,0,0.5)" }}
                    overflow="hidden"
                >
                    <Box h="4px" bg="primary" />

                    <VStack gap={8} p={8} align="stretch">
                        <VStack gap={3} align="center">
                            <Flex
                                align="center"
                                justify="center"
                                boxSize={density.touch}
                                borderRadius="control"
                                bg="primary"
                                color="onPrimary"
                            >
                                <IconComponent size={24} />
                            </Flex>
                            <VStack gap={1} align="center">
                                {/* The stack centres the block, not the text
                                    inside it — without this a title that wraps
                                    sits left-aligned under a centred subtitle. */}
                                <Heading as="h1" textStyle="pageTitle" color="text" textAlign="center">
                                    {title}
                                </Heading>
                                {subtitle && (
                                    <Text textStyle="body" color="muted" textAlign="center">
                                        {subtitle}
                                    </Text>
                                )}
                            </VStack>
                        </VStack>

                        <Separator />

                        {children}
                    </VStack>
                </Box>

                {footer}
            </VStack>
        </Flex>
    );
}
