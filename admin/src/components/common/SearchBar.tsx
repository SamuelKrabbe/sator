import { useRef } from "react";
import { CloseButton, Icon, Input, InputGroup } from "@chakra-ui/react";
import { MdSearch } from "react-icons/md";
import { useLanguage } from "@/i18n";
import { density } from "@/theme/density";

interface SearchBarProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
}

export function SearchBar({ value, onChange, placeholder }: SearchBarProps) {
    const { t } = useLanguage();
    const inputRef = useRef<HTMLInputElement | null>(null);
    const resolvedPlaceholder = placeholder ?? t('searchBar.placeholder');

    return (
        <InputGroup
            w="auto"
            maxW="350px"
            startElement={<Icon as={MdSearch} boxSize={density.icon} color="muted" />}
            endElement={value ? (
                <CloseButton
                    size="xs"
                    color="muted"
                    aria-label={t('searchBar.clear')}
                    onClick={() => { onChange(""); inputRef.current?.focus(); }}
                />
            ) : undefined}
        >
            <Input
                ref={inputRef}
                type="search"
                enterKeyHint="search"
                aria-label={resolvedPlaceholder}
                placeholder={resolvedPlaceholder}
                value={value}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
                bg="surface" border="1px solid" borderColor="border"
                borderRadius="control" textStyle="body" color="text"
                _placeholder={{ color: "muted" }}
                _focus={{
                    borderColor: "primary",
                    boxShadow: "0 0 0 1px {colors.primary}",
                }}
                // CloseButton is the clear control; Chrome would draw its own beside it.
                css={{ "&::-webkit-search-cancel-button": { display: "none" } }}
            />
        </InputGroup>
    );
}
