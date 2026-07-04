import { useState, useEffect } from 'react';
import {
    Button,
    Dialog,
    IconButton,
    Text,
    VStack,
    Portal,
    useBreakpointValue
} from "@chakra-ui/react";
import { toaster } from '@/components/ui/toaster';
import { FaHeadset } from "react-icons/fa6";
import { FaCommentDots } from "react-icons/fa";

export default function SupportDialog() {
    const email = import.meta.env.VITE_SUPPORT_EMAIL;

    if (!email) {
        throw new Error('VITE_SUPPORT_EMAIL environment variable is not defined');
    }

    const subject = encodeURIComponent("Suporte & Feedback - Calculadora SPV");
    const body = encodeURIComponent("Olá,\n\nGostaria de enviar meu feedback sobre o aplicativo.\n\n");

    const mailtoLink = `mailto:${email}?subject=${subject}&body=${body}`;

    const [isOpen, setIsOpen] = useState(false);
    const isMobile = useBreakpointValue({ base: true, md: false })

    const handleSendFeedback = () => {
        window.location.href = mailtoLink
        setIsOpen(false)
        sessionStorage.setItem('feedbackPending', 'true')
    }

    useEffect(() => {
        const handleVisibilityChange = () => {
            if (
                document.visibilityState === 'visible' &&
                sessionStorage.getItem('feedbackPending') === 'true'
            ) {
                sessionStorage.removeItem('feedbackPending')

                toaster.create({
                    title: "Feedback enviado.",
                    description: "Obrigado pela colaboração.",
                    type: "success",
                    duration: 3000,
                    closable: true,
                })
            }
        }

        document.addEventListener('visibilitychange', handleVisibilityChange)

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange)
        }
    }, [])

    return (
        <>
            {isMobile ? (
                <IconButton
                    aria-label="Gerar PDF"
                    size="md"
                    variant="ghost"
                    color="pasture.700"
                    _hover={{ bgColor: "pasture.50" }}
                    onClick={() => setIsOpen(true)
                    }
                >
                    <FaHeadset />
                </IconButton >
            ) : (
                <Button
                    size="md"
                    variant="solid"
                    color="pasture.700"
                    _hover={{ bgColor: "pasture.50" }}
                    onClick={() => setIsOpen(true)}
                >
                    <FaHeadset />
                    Suporte
                </Button>
            )}
            <Dialog.Root open={isOpen} onOpenChange={(e) => setIsOpen(e.open)}>
                <Portal>
                    <Dialog.Backdrop />
                    <Dialog.Positioner>
                        <Dialog.Content>
                            <Dialog.Header display="flex" alignItems="center" gap={2}>
                                <FaCommentDots />
                                Suporte & Feedback
                            </Dialog.Header>

                            <Dialog.Body>
                                <VStack align="start" gap={4}>
                                    <Text>
                                        Este aplicativo foi desenvolvido para atender às necessidades do campo.
                                    </Text>
                                    <Text>
                                        Se houver algum problema ou sugestão de melhoria, clique em <b>Enviar Feedback</b> abaixo. Isso abrirá o aplicativo de e-mail padrão do seu dispositivo.
                                    </Text>
                                    <Text>
                                        No e-mail, é recomendável anexar imagens ou fotos que mostrem a situação observada, pois ajudam na análise e aprimoramento do aplicativo. Depois, basta enviar o e-mail, que ele será recebido diretamente pela equipe responsável.
                                    </Text>
                                    <Text>
                                        Agradecemos a colaboração na melhoria contínua do aplicativo.
                                    </Text>
                                </VStack>
                            </Dialog.Body>

                            <Dialog.Footer>
                                <Button variant="ghost" color="danger" mr={3} onClick={() => setIsOpen(false)}>
                                    Cancelar
                                </Button>
                                <Button
                                    variant="ghost"
                                    color="primary"
                                    mr={3}
                                    onClick={handleSendFeedback}
                                >
                                    Enviar Feedback
                                </Button>
                            </Dialog.Footer>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root>
        </>
    );
}
