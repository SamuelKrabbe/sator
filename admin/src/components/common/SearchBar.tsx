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
                bg="surface" borderRadius="control" textStyle="body" color="text"
                _placeholder={{ color: "muted" }}
                // O CloseButton é o controle de limpar; o Chrome desenharia o seu ao lado.
                css={{ "&::-webkit-search-cancel-button": { display: "none" } }}
            />
        </InputGroup>
    );
}
