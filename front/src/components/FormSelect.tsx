import {
    Select,
    createListCollection,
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
        <Select.Root
            collection={collection}
            value={value ? [value] : []}
            onValueChange={(e) => onChange(e.value[0])}
        >
            <Select.HiddenSelect />

            <Select.Control>
                <Select.Trigger minH="48px">
                    <Select.ValueText placeholder={label} />
                </Select.Trigger>
                <Select.IndicatorGroup>
                    <Select.Indicator />
                    <Select.ClearTrigger />
                </Select.IndicatorGroup>
            </Select.Control>

            <Select.Positioner>
                <Select.Content>
                    {options.map((item) => (
                        <Select.Item key={item.value} item={item.value}>
                            {item.label}
                        </Select.Item>
                    ))}
                </Select.Content>
            </Select.Positioner>
        </Select.Root>
    );
}
