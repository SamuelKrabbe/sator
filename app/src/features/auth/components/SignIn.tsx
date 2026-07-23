import {
    Box,
    Field,
    Flex,
    Heading,
    PinInput,
    Separator,
    Text,
    VStack,
} from "@chakra-ui/react";
import { MdOutlineAdminPanelSettings } from "react-icons/md";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toaster } from "@/components/ui";
import { login, useAuth } from "@/features/auth";
import { useLanguage } from "@/i18n";

declare const __APP_NAME__: string;

export function SignIn() {
    const navigate = useNavigate();
    const [code, setCode] = useState("");
    const [loading, setLoading] = useState(false);

    const { setBrand } = useAuth();
    const { t } = useLanguage();

    async function triggerLogin(fullCode: string) {
        const cleanCode = fullCode.trim().toUpperCase();
        if (cleanCode.length < 4 || loading) return;

        setLoading(true);
        try {
            const partnerBrand = await login({ code });
            setBrand(partnerBrand);
            
            toaster.create({
                type: "success",
                title: t('auth.welcomeTitle', { appName: __APP_NAME__ }),
                description: t('auth.accessGranted'),
                duration: 3000,
                closable: true,
            });

            navigate("/");
        } catch (err) {
            console.error(err);
            toaster.create({
                type: "error",
                title: t('auth.loginFailedTitle'),
                description: t('auth.loginFailedDescription'),
                duration: 4000,
                closable: true,
            });
            // Resets the inputs cleanly if the API check fails
            setCode("");
        } finally {
            setLoading(false);
        }
    }

    return (
        <Flex minH="100vh" bg="bg" align="center" justify="center" px={4}>
            {/* Subtle background pattern */}
            <Box
                position="fixed"
                inset={0}
                zIndex={0}
                bgGradient="to-br"
                gradientFrom={{ _light: "pasture.50", _dark: "pasture.900" }}
                gradientTo="bg"
                opacity={0.6}
                pointerEvents="none"
            />

            <Box
                position="relative"
                zIndex={1}
                w="full"
                maxW="340px"
                bg="surface"
                borderRadius="2xl"
                border="1px solid"
                borderColor="border"
                boxShadow={{ _light: "0 8px 40px -8px rgba(0,0,0,0.12)", _dark: "0 8px 40px -8px rgba(0,0,0,0.5)" }}
                overflow="hidden"
            >
                <Box h="4px" bg="pasture.600" />

                <VStack gap={8} p={8} align="stretch">
                    {/* Header */}
                    <VStack gap={3} align="center">
                        <Flex
                            align="center"
                            justify="center"
                            w={12}
                            h={12}
                            borderRadius="xl"
                            bg="pasture.600"
                            color="white"
                        >
                            <MdOutlineAdminPanelSettings size={24} />
                        </Flex>
                        <VStack gap={0.5} align="center">
                            <Heading
                                fontSize="xl"
                                fontWeight="700"
                                color="text"
                                letterSpacing="-0.02em"
                            >
                                {__APP_NAME__}
                            </Heading>
                            <Text fontSize="sm" color="muted" textAlign="center">
                                {t('auth.accessCodePrompt')}
                            </Text>
                        </VStack>
                    </VStack>

                    <Separator />

                    {/* Pin Input Section */}
                    <VStack gap={6} align="stretch">
                        <Field.Root required>
                            <Field.Label 
                                fontSize="sm" 
                                fontWeight="500" 
                                color="text" 
                                mb={3}
                                textAlign="center"
                                w="full"
                            >
                                {t('auth.brandCode')}
                            </Field.Label>
                            
                            <Flex justify="center" w="full">
                                <PinInput.Root
                                    autoFocus
                                    count={4}
                                    disabled={loading}
                                    // Guaranteed to ALWAYS pass an array of exactly 4 strings (never undefined!)
                                    value={[code[0] || "", code[1] || "", code[2] || "", code[3] || ""]}
                                    onValueChange={(details) => setCode(details.valueAsString.toUpperCase())}
                                    onValueComplete={(details) => triggerLogin(details.valueAsString)}
                                >
                                    <PinInput.HiddenInput />
                                    <PinInput.Control gap={3}>
                                        {[0, 1, 2, 3].map((index) => (
                                            <PinInput.Input
                                                key={index}
                                                index={index}
                                                w="60px"
                                                h="60px"
                                                fontSize="xl"
                                                fontWeight="bold"
                                                textAlign="center"
                                                borderRadius="xl"
                                                borderColor="border"
                                                bg="bg"
                                                _focus={{ 
                                                    borderColor: "pasture.500", 
                                                    boxShadow: "0 0 0 2px var(--chakra-colors-pasture-500)",
                                                    bg: "surface"
                                                }}
                                            />
                                        ))}
                                    </PinInput.Control>
                                </PinInput.Root>
                            </Flex>
                        </Field.Root>
                    </VStack>
                </VStack>
            </Box>
        </Flex>
    );
}
