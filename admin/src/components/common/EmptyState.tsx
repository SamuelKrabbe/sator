import { Button, Flex, Icon, Text } from "@chakra-ui/react";
import { type IconType } from "react-icons";
import { density } from "@/theme/density";

export interface EmptyStateProps {
    icon: IconType;
    title: string;
    /** O que fazer em seguida, nunca o que deu errado. */
    description?: string;
    action?: { label: string; onClick: () => void };
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
    return (
        <Flex
            direction="column"
            align="center"
            justify="center"
            textAlign="center"
            gap={3}
            py={8}
            px={density.gutter}
        >
            <Icon as={icon} boxSize="32px" color="muted" aria-hidden="true" />
            <Text textStyle="cardTitle" color="text">{title}</Text>
            {description && (
                <Text textStyle="bodySm" color="muted" maxW="44ch">{description}</Text>
            )}
            {action && (
                <Button
                    size="sm"
                    minH={density.control}
                    variant="outline"
                    borderColor="border"
                    borderRadius="control"
                    color="text"
                    onClick={action.onClick}
                    mt={1}
                >
                    {action.label}
                </Button>
            )}
        </Flex>
    );
}
