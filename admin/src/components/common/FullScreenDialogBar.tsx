import { Dialog, Flex, IconButton } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { MdClose } from "react-icons/md";
import { touchTarget } from "@/theme/density";
import { useLanguage } from "@/i18n";

interface FullScreenDialogBarProps {
    title: string;
    onClose: () => void;
    closeDisabled?: boolean;
    /** A linha sob a barra só aparece quando o corpo rola, como na top app bar do M3. */
    isScrolled: boolean;
    /** A ação de texto à direita; um diálogo que salva enquanto edita não tem. */
    action?: ReactNode;
}

/** Barra superior do diálogo full-screen M3: fechar, título e a ação opcional. */
export function FullScreenDialogBar({ title, onClose, closeDisabled, isScrolled, action }: FullScreenDialogBarProps) {
    const { t } = useLanguage();
    return (
        <Flex
            align="center"
            gap={1}
            flexShrink={0}
            h="calc(var(--chakra-sizes-16) + env(safe-area-inset-top))"
            pt="env(safe-area-inset-top)"
            ps="max(var(--chakra-spacing-1), env(safe-area-inset-left))"
            pe="max(var(--chakra-spacing-2), env(safe-area-inset-right))"
            bg="surface"
            borderBottomWidth="1px"
            borderColor={isScrolled ? "border" : "transparent"}
            transition="border-color var(--chakra-durations-quick) var(--chakra-easings-m3Standard)"
        >
            <IconButton
                aria-label={t('common.close')}
                variant="ghost"
                color="text"
                borderRadius="full"
                {...touchTarget("sm")}
                onClick={onClose}
                disabled={closeDisabled}
            >
                <MdClose />
            </IconButton>
            <Dialog.Title flex="1" minW={0} textStyle="cardTitle" color="text" truncate>
                {title}
            </Dialog.Title>
            {action}
        </Flex>
    );
}
