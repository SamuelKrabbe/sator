import type { ReactNode } from "react";
import { Button, HStack, IconButton, Menu, Portal, Separator } from "@chakra-ui/react";
import { MdMoreVert } from "react-icons/md";
import { useLanguage } from "@/i18n";

export interface CardAction {
    key: string;
    label: string;
    icon: ReactNode;
    onSelect: () => void;
    /** Renders in the danger role and sits below a separator. */
    destructive?: boolean;
    disabled?: boolean;
}

interface CardActionsProps {
    /** The action worth a permanent target; everything else lives in the menu. */
    primary?: CardAction;
    /** A second shortcut, for a card whose two destinations are both routine. */
    secondary?: CardAction;
    actions: CardAction[];
}

function ShortcutButton({ action, grow }: { action: CardAction; grow?: boolean }) {
    return (
        <Button
            size="xs"
            variant="ghost"
            color="muted"
            borderRadius="control"
            textStyle="label"
            flex={grow ? "1" : undefined}
            justifyContent="flex-start"
            _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
            onClick={action.onSelect}
        >
            {action.icon}
            {action.label}
        </Button>
    );
}

// Five unlabelled icons in a row asked the reader to recognise five glyphs and
// put delete next to the action they press most. One primary target plus a menu
// of named actions is the M3 shape, and it survives a 320px card.
export function CardActions({ primary, secondary, actions }: CardActionsProps) {
    const { t } = useLanguage();
    const routine = actions.filter((a) => !a.destructive);
    const destructive = actions.filter((a) => a.destructive);

    return (
        <HStack px={{ base: 2, sm: 3 }} py={{ base: 1, sm: 2 }} gap={2}>
            {primary && <ShortcutButton action={primary} grow />}
            {secondary && <ShortcutButton action={secondary} grow={!primary} />}

            <Menu.Root positioning={{ placement: "bottom-end" }}>
                <Menu.Trigger asChild>
                    <IconButton
                        size="xs"
                        variant="ghost"
                        color="muted"
                        borderRadius="control"
                        aria-label={t('common.moreActions')}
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
                                    onSelect={action.onSelect}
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
                                    onSelect={action.onSelect}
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
