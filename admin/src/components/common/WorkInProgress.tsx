import { Box, Flex, HStack, Text } from "@chakra-ui/react";
import { MdOutlineConstruction } from "react-icons/md";
import { useEffect, useRef, useState } from "react";

const PROGRESS = 22;

export function WorkInProgress() {
    const [pct, setPct] = useState(0);
    const rafRef = useRef<number | null>(null);

    useEffect(() => {
        const duration = 1800;
        const startTime = performance.now();

        const tick = (now: number) => {
            const t = Math.min((now - startTime) / duration, 1);
            const ease = 1 - Math.pow(1 - t, 4);
            setPct(Math.round(ease * PROGRESS));
            if (t < 1) rafRef.current = requestAnimationFrame(tick);
        };

        const timeout = setTimeout(() => {
            rafRef.current = requestAnimationFrame(tick);
        }, 300);

        return () => {
            clearTimeout(timeout);
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
        };
    }, []);

    return (
        <Flex
            flex={1}
            align="center"
            justify="center"
            minH="100%"
            bg="bg"
            p={8}
        >
            <Box
                bg="surface"
                border="1px solid"
                borderColor="border"
                borderRadius="2xl"
                p={10}
                maxW="420px"
                w="full"
                textAlign="center"
                boxShadow={{ _light: "0 4px 24px rgba(0,0,0,0.06), 0 1px 4px rgba(0,0,0,0.04)", _dark: "0 4px 24px rgba(0,0,0,0.4), 0 1px 4px rgba(0,0,0,0.3)" }}
                position="relative"
                overflow="hidden"
            >
                {/* Top stripe accent */}
                <Box
                    position="absolute"
                    top={0}
                    left={0}
                    right={0}
                    h="3px"
                    bgGradient="linear(to-r, green.400, green.600)"
                    borderTopRadius="2xl"
                />

                {/* Icon */}
                <Flex
                    align="center"
                    justify="center"
                    w={14}
                    h={14}
                    borderRadius="xl"
                    bg={{ _light: "green.50", _dark: "green.900" }}
                    border="1px solid"
                    borderColor={{ _light: "green.100", _dark: "green.700" }}
                    color={{ _light: "green.600", _dark: "green.400" }}
                    mx="auto"
                    mb={5}
                >
                    <MdOutlineConstruction size={26} />
                </Flex>

                {/* Heading */}
                <Text
                    fontFamily="'Syne', sans-serif"
                    fontWeight="800"
                    fontSize="xl"
                    color="text"
                    letterSpacing="-0.03em"
                    mb={2}
                >
                    Em construção
                </Text>

                <Text fontSize="sm" color="muted" lineHeight="1.7" mb={7}>
                    Esta seção está sendo desenvolvida.
                    <br />
                    Em breve estará disponível.
                </Text>

                {/* Progress */}
                <Box mb={6}>
                    <HStack justify="space-between" mb={2}>
                        <Text fontSize="xs" fontWeight="600" color="muted" letterSpacing="0.02em">
                            Progresso
                        </Text>
                        <Text
                            fontSize="xs"
                            fontWeight="700"
                            color={{ _light: "green.600", _dark: "green.400" }}
                            fontFamily="monospace"
                        >
                            {pct}%
                        </Text>
                    </HStack>

                    <Box
                        h="5px"
                        bg="border"
                        borderRadius="full"
                        overflow="hidden"
                    >
                        <Box
                            h="full"
                            w={`${pct}%`}
                            bg="green.500"
                            borderRadius="full"
                            transition="width 0.05s linear"
                            position="relative"
                            _after={{
                                content: '""',
                                position: "absolute",
                                right: 0,
                                top: "50%",
                                transform: "translateY(-50%)",
                                w: "9px",
                                h: "9px",
                                borderRadius: "full",
                                bg: "green.500",
                                boxShadow: "0 0 8px var(--chakra-colors-green-400)",
                            }}
                        />
                    </Box>
                </Box>

                {/* Status tags */}
                <HStack justify="center" gap={2} flexWrap="wrap">
                    {[
                        { label: "Em desenvolvimento", color: "green" },
                        { label: "Em breve", color: "orange" },
                    ].map(({ label, color }) => (
                        <HStack
                            key={label}
                            gap={1.5}
                            px={3}
                            py={1.5}
                            borderRadius="full"
                            border="1px solid"
                            borderColor="border"
                            bg="border"
                        >
                            <Box
                                w="6px"
                                h="6px"
                                borderRadius="full"
                                bg={`${color}.400`}
                                flexShrink={0}
                            />
                            <Text fontSize="11px" fontWeight="500" color="muted" whiteSpace="nowrap">
                                {label}
                            </Text>
                        </HStack>
                    ))}
                </HStack>
            </Box>
        </Flex>
    );
}
