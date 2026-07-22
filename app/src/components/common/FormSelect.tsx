import {
    Select,
    createListCollection,
    Text,
    Box,
} from '@chakra-ui/react';
import { useLanguage } from '@/i18n';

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
    const { t } = useLanguage();
    const collection = createListCollection({
        items: options,
    });

    return (
        <Box>
            <Text fontSize="xs" fontWeight="medium" color="text" mb={1.5}>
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
                        borderColor="border"
                        borderRadius="md"
                        px={2}
                        _focus={{
                            borderColor: { _light: "pasture.500", _dark: "pasture.400" },
                            boxShadow: { _light: "0 0 0 1px var(--chakra-colors-pasture-500)", _dark: "0 0 0 1px var(--chakra-colors-pasture-400)" },
                        }}
                        _hover={{ borderColor: { _light: "pasture.300", _dark: "pasture.600" } }}
                    >
                        <Select.ValueText
                            placeholder={t('common.selectOption')}
                            color="muted"
                        />
                    </Select.Trigger>
                    <Select.IndicatorGroup>
                        <Select.Indicator color={{ _light: "pasture.600", _dark: "pasture.400" }} />
                    </Select.IndicatorGroup>
                </Select.Control>
                <Select.Positioner>
                    <Select.Content
                        borderRadius="lg"
                        borderColor="border"
                        boxShadow="lg"
                        bg="surface"
                        py={2}
                    >
                        {options.map((item) => (
                            <Select.Item
                                key={item.value}
                                item={item.value}
                                fontSize="md"
                                px={2}
                                py={1}
                                color="text"
                                _hover={{ bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                _selected={{ bg: { _light: "pasture.100", _dark: "pasture.800" }, color: { _light: "pasture.800", _dark: "pasture.200" } }}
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
