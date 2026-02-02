import {
    Select,
    createListCollection,
    Text,
    Box,
} from '@chakra-ui/react';

type Option = {
    label: string;
    value: string;
};

type Props = {
    label: string;
    value: string;
    options: Option[];
    onChange: (value: string) => void;
};

export function FormSelect({ label, value, options, onChange }: Props) {
    const collection = createListCollection({
        items: options,
    });

    return (
        <Box>
            <Text fontSize="xs" fontWeight="medium" color="gray.700" mb={1.5}>
                {label}
            </Text>
            <Select.Root
                collection={collection}
                value={value ? [value] : []}
                onValueChange={(e) => onChange(e.value[0])}
                size="sm"
            >
                <Select.HiddenSelect />
                <Select.Control>
                    <Select.Trigger
                        borderColor="pasture.200"
                        borderRadius="md"
                        px={2}
                        _focus={{
                            borderColor: "pasture.500",
                            boxShadow: "0 0 0 1px var(--chakra-colors-pasture-500)"
                        }}
                        _hover={{ borderColor: "pasture.300" }}
                    >
                        <Select.ValueText
                            placeholder="Selecione uma opção"
                            color="gray.350"
                        />
                    </Select.Trigger>
                    <Select.IndicatorGroup>
                        <Select.Indicator color="pasture.600" />
                    </Select.IndicatorGroup>
                </Select.Control>
                <Select.Positioner>
                    <Select.Content
                        borderRadius="lg"
                        borderColor="pasture.200"
                        boxShadow="lg"
                        bg="white"
                        py={2}
                    >
                        {options.map((item) => (
                            <Select.Item
                                key={item.value}
                                item={item.value}
                                fontSize="md"
                                mx={2}
                                px={2}
                                py={1}
                                _hover={{ bg: "pasture.50" }}
                                _selected={{ bg: "pasture.100", color: "pasture.800" }}
                            >
                                {item.label}
                            </Select.Item>
                        ))}
                    </Select.Content>
                </Select.Positioner>
            </Select.Root>
        </Box>
    );
}
