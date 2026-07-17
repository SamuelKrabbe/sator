import { Box, Flex, Text, Button, Stack, Image } from "@chakra-ui/react";
import { FiLogOut, FiShield, FiFileText, FiChevronRight } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth";

function LegalLink({
    icon,
    label,
    onClick,
}: {
    icon: React.ReactNode;
    label: string;
    onClick: () => void;
}) {
    return (
        <Flex
            as="button"
            onClick={onClick}
            px={5}
            py={3.5}
            justify="space-between"
            align="center"
            w="full"
            _hover={{ bg: "gray.50" }}
            transition="background 0.15s"
        >
            <Flex align="center" gap={3}>
                <Box color="muted">{icon}</Box>
                <Text fontSize="sm" color="text" fontWeight="500">
                    {label}
                </Text>
            </Flex>
            <Box color="muted">
                <FiChevronRight size={16} />
            </Box>
        </Flex>
    );
}

export function ProfilePage() {
    const { brand, handleLogout } = useAuth();
    const navigate = useNavigate();

    return (
        <Box flex="1" minH="100vh" bg="bg">
            {/* Page header */}
            <Box
                px={{ base: 1, md: 10 }}
                py={{ base: 1, md: 6 }}
                borderBottom="1px solid"
                borderColor="border"
                bg="surface"
            >
                <Text fontSize="lg" fontWeight="700" color="text" letterSpacing="-0.02em">
                    Meu perfil
                </Text>
                <Text fontSize="sm" color="muted" mt={0.5}>
                    Informações da marca
                </Text>
            </Box>

            <Box px={{ base: 4, md: 10 }} py={{ base: 6, md: 8 }}>
                <Box maxW="md">
                    <Box
                        bg="surface"
                        borderRadius="2xl"
                        border="1px solid"
                        borderColor="border"
                        overflow="hidden"
                    >
                        <Flex
                            direction="column"
                            align="center"
                            gap={3}
                            px={{ base: 4, md: 6 }}
                            py={8}
                            bg="pasture.600"
                        >
                            <Flex
                                align="center"
                                justify="center"
                                w="72px"
                                h="72px"
                                borderRadius="full"
                                bg="white"
                                p={2}
                                flexShrink={0}
                            >
                                <Image
                                    src={brand?.logo_url}
                                    alt={brand?.name}
                                    maxW="100%"
                                    maxH="100%"
                                    objectFit="contain"
                                    borderRadius="full"
                                    onError={(e) => {
                                        e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(brand?.name || "?")}&size=72&background=random`;
                                    }}
                                />
                            </Flex>
                            <Text fontWeight="700" fontSize="md" color="white" letterSpacing="-0.01em" textAlign="center">
                                {brand?.name || "—"}
                            </Text>
                        </Flex>

                        <Stack gap={0} divideY="1px" divideColor="border">
                            <Flex px={5} py={3.5} justify="space-between" align="center">
                                <Text
                                    fontSize="xs"
                                    fontWeight="600"
                                    color="muted"
                                    textTransform="uppercase"
                                    letterSpacing="0.06em"
                                >
                                    Código da Marca
                                </Text>
                                <Text fontSize="sm" color="text" fontWeight="500">
                                    {brand?.code || "—"}
                                </Text>
                            </Flex>
                        </Stack>
                    </Box>

                    <Box
                        mt={4}
                        bg="surface"
                        borderRadius="2xl"
                        border="1px solid"
                        borderColor="border"
                        overflow="hidden"
                    >
                        <Text
                            fontSize="xs"
                            fontWeight="600"
                            color="muted"
                            textTransform="uppercase"
                            letterSpacing="0.06em"
                            px={5}
                            pt={4}
                            pb={2}
                        >
                            Legal
                        </Text>
                        <Stack gap={0} divideY="1px" divideColor="border">
                            <LegalLink
                                icon={<FiShield size={16} />}
                                label="Política de Privacidade"
                                onClick={() => navigate("/legal/privacy")}
                            />
                            <LegalLink
                                icon={<FiFileText size={16} />}
                                label="Termos de Uso"
                                onClick={() => navigate("/legal/terms")}
                            />
                        </Stack>
                    </Box>

                    <Button
                        mt={4}
                        variant="ghost"
                        color="gray.600"
                        border="1px solid"
                        borderColor="border"
                        bg="surface"
                        _hover={{ bg: "gray.50" }}
                        onClick={handleLogout}
                        w="full"
                        justifyContent="flex-start"
                        gap={2}
                        fontWeight="500"
                        fontSize="sm"
                    >
                        <FiLogOut />
                        Sair da conta
                    </Button>
                </Box>
            </Box>
        </Box>
    );
}
