import { useRef, type ReactNode } from "react";
import { Button, HStack, IconButton, Menu, Portal, Separator } from "@chakra-ui/react";
import { MdMoreVert } from "react-icons/md";
import { useLanguage } from "@/i18n";
import { touchTarget } from "@/theme/density";

export interface CardAction {
    key: string;
    label: string;
    icon: ReactNode;
    onSelect: () => void;
    /** Usa o papel de perigo e fica abaixo de um separador. */
    destructive?: boolean;
    disabled?: boolean;
}

interface CardActionsProps {
    /** A ação que merece alvo permanente; todo o resto fica no menu. */
    primary?: CardAction;
    actions: CardAction[];
    /** Nome acessível do trigger; "More actions" quando o menu não é de uma linha. */
    triggerLabel?: string;
    /** Sem padding próprio, para uma toolbar que já espaça os controles. */
    flush?: boolean;
}

function ShortcutButton({ action }: { action: CardAction }) {
    return (
        <Button
            size="xs"
            {...touchTarget("xs")}
            variant="ghost"
            color="muted"
            borderRadius="control"
            textStyle="label"
            flex="1"
            justifyContent="flex-start"
            _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
            onClick={action.onSelect}
        >
            {action.icon}
            {action.label}
        </Button>
    );
}

/** Cinco ícones sem rótulo punham excluir ao lado da ação mais usada. Um alvo primário mais um
    menu de ações nomeadas é o formato M3 e cabe num card de 320px. */
export function CardActions({ primary, actions, triggerLabel, flush = false }: CardActionsProps) {
    const { t } = useLanguage();
    const routine = actions.filter((a) => !a.destructive);
    const destructive = actions.filter((a) => a.destructive);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const pending = useRef<(() => void) | null>(null);

    // Um menu fechando larga o foco no <body>, e um diálogo aberto por um item devolveria o foco a
    // lugar nenhum: a ação roda após a saída, com o trigger focado.
    const runPending = () => {
        const run = pending.current;
        pending.current = null;
        if (!run) return;
        triggerRef.current?.focus({ preventScroll: true });
        run();
    };

    return (
        <HStack px={flush ? 0 : { base: 2, sm: 3 }} py={flush ? 0 : { base: 0, sm: 2 }} gap={2}>
            {primary && <ShortcutButton action={primary} />}

            <Menu.Root
                positioning={{ placement: "bottom-end" }}
                // Reabrir cancela a saída, então uma escolha anterior não pode rodar no próximo fechamento.
                onOpenChange={({ open }) => { if (open) pending.current = null; }}
                onExitComplete={runPending}
            >
                <Menu.Trigger asChild>
                    <IconButton
                        ref={triggerRef}
                        size="xs"
                        {...touchTarget("xs")}
                        variant="ghost"
                        color="muted"
                        borderRadius="control"
                        aria-label={triggerLabel ?? t('common.moreActions')}
                        _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
                    >
                        <MdMoreVert />
                    </IconButton>
                </Menu.Trigger>

                <Portal>
                    <Menu.Positioner>
                        <Menu.Content borderRadius="control" bg="surfaceContainer.low" minW="180px">
                            {routine.map((action) => (
                                <Menu.Item
                                    key={action.key}
                                    value={action.key}
                                    disabled={action.disabled}
                                    onSelect={() => { pending.current = action.onSelect; }}
                                    textStyle="body"
                                    color="text"
                                    gap={3}
                                >
                                    {action.icon}
                                    {action.label}
                                </Menu.Item>
                            ))}

                            {destructive.length > 0 && routine.length > 0 && (
                                <Separator borderColor="border" my={1} />
                            )}

                            {destructive.map((action) => (
                                <Menu.Item
                                    key={action.key}
                                    value={action.key}
                                    disabled={action.disabled}
                                    onSelect={() => { pending.current = action.onSelect; }}
                                    textStyle="body"
                                    color="danger"
                                    gap={3}
                                    _hover={{ bg: "dangerContainer", color: "onDangerContainer" }}
                                >
                                    {action.icon}
                                    {action.label}
                                </Menu.Item>
                            ))}
                        </Menu.Content>
                    </Menu.Positioner>
                </Portal>
            </Menu.Root>
        </HStack>
    );
}
