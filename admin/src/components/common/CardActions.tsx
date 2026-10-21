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
    /** Renders in the danger role and sits below a separator. */
    destructive?: boolean;
    disabled?: boolean;
}

interface CardActionsProps {
    /** The action worth a permanent target; everything else lives in the menu. */
    primary?: CardAction;
    actions: CardAction[];
    /** The trigger's accessible name; "More actions" when the menu is not one of a row's. */
    triggerLabel?: string;
    /** No padding of its own, for a toolbar that already spaces its controls. */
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

// Five unlabelled icons put delete beside the most-pressed action. One primary target
// plus a menu of named actions is the M3 shape, and it survives a 320px card.
export function CardActions({ primary, actions, triggerLabel, flush = false }: CardActionsProps) {
    const { t } = useLanguage();
    const routine = actions.filter((a) => !a.destructive);
    const destructive = actions.filter((a) => a.destructive);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const pending = useRef<(() => void) | null>(null);

    // A closing menu drops focus on <body>, so a dialog opened from an item would return focus
    // nowhere: run the action after the exit, with the trigger focused.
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
                // Reopening cancels the exit, so an earlier pick must not run on the next close.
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
