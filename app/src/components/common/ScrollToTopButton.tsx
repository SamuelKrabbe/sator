import { IconButton, Box } from "@chakra-ui/react";
import { useState, useEffect, useRef } from "react";
import { MdArrowUpward } from "react-icons/md";

export function ScrollToTopButton() {
    const [isVisible, setIsVisible] = useState(false);
    const sentinelRef = useRef(null);

    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                setIsVisible(!entry.isIntersecting);
            },
            { threshold: 0 }
        );

        if (sentinelRef.current) {
            observer.observe(sentinelRef.current);
        }

        return () => observer.disconnect();
    }, []);

    const scrollToTop = () => {
        document.body.scrollTo({ top: 0, behavior: "smooth" });
    };

    return (
        <>
            <Box ref={sentinelRef} position="absolute" top="100px" />
            {isVisible && (
                <IconButton
                    onClick={scrollToTop}
                    position="fixed"
                    bottom="calc(1.5rem + env(safe-area-inset-bottom))"
                    right="calc(1.875rem + env(safe-area-inset-right))"
                    aria-label="Scroll to top"
                    zIndex={1000}
                    size="lg"
                    bg="pasture.400"
                    color="bg"
                    variant="solid"
                    borderRadius="full"
                    transition="all 0.3s cubic-bezier(0.4, 0, 0.2, 1)"
                    _hover={{
                        transform: "translateY(-4px)",
                        boxShadow: "xl",
                    }}
                    _active={{
                        transform: "translateY(-2px)",
                    }}
                    css={{
                        animation: "slideInUp 0.4s cubic-bezier(0.4, 0, 0.2, 1)",
                        "@keyframes slideInUp": {
                            from: {
                                opacity: 0,
                                transform: "translateY(20px)",
                            },
                            to: {
                                opacity: 1,
                                transform: "translateY(0)",
                            },
                        },
                    }}
                >
                    <MdArrowUpward />
                </IconButton>
            )}
        </>
    );
}
