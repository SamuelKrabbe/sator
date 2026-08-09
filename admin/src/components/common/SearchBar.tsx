import { useRef } from "react";
import { Box, Input } from "@chakra-ui/react";
import { MdSearch, MdClose } from "react-icons/md";
import { useLanguage } from "@/i18n";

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
        <Box position="relative" w="auto" maxW="350px">
            <Box
                position="absolute" left={3} top="50%"
                transform="translateY(-50%)" color="muted" zIndex={1} pointerEvents="none"
            >
                <MdSearch size={14} />
            </Box>
            <Input
                ref={inputRef}
                pl={9}
                pr={value ? 9 : 4}
                placeholder={resolvedPlaceholder}
                value={value}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
                bg="surface" border="1px solid" borderColor="border"
                borderRadius="lg" fontSize="sm" color="text"
                _placeholder={{ color: "muted" }}
                _focus={{
                    borderColor: { _light: "pasture.500", _dark: "pasture.400" },
                    boxShadow: { _light: "0 0 0 1px {colors.pasture.600}", _dark: "0 0 0 1px {colors.pasture.400}" },
                }}
            />
            {value && (
                <Box
                    position="absolute" right={3} top="50%"
                    transform="translateY(-50%)" zIndex={1}
                    cursor="pointer" color="muted"
                    onClick={() => { onChange(""); inputRef.current?.focus(); }}
                    _hover={{ color: "text" }}
                >
                    <MdClose size={14} />
                </Box>
            )}
        </Box>
    );
}
