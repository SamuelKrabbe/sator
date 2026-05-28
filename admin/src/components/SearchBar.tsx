import { useRef } from "react";
import { Box, Input } from "@chakra-ui/react";
import { LuSearch, LuX } from "react-icons/lu";

interface SearchBarProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
}

export function SearchBar({ value, onChange, placeholder = "Buscar..." }: SearchBarProps) {
    const inputRef = useRef<HTMLInputElement | null>(null);

    return (
        <Box position="relative" w="auto" maxW="350px">
            <Box
                position="absolute" left={3} top="50%"
                transform="translateY(-50%)" color="muted" zIndex={1} pointerEvents="none"
            >
                <LuSearch size={14} />
            </Box>
            <Input
                ref={inputRef}
                pl={9}
                pr={value ? 9 : 4}
                placeholder={placeholder}
                value={value}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
                bg="surface" border="1px solid" borderColor="border"
                borderRadius="lg" fontSize="sm" color="text"
                _placeholder={{ color: "muted" }}
                _focus={{ borderColor: "pasture.500", boxShadow: "0 0 0 1px {colors.pasture.600}" }}
            />
            {value && (
                <Box
                    position="absolute" right={3} top="50%"
                    transform="translateY(-50%)" zIndex={1}
                    cursor="pointer" color="muted"
                    onClick={() => { onChange(""); inputRef.current?.focus(); }}
                    _hover={{ color: "text" }}
                >
                    <LuX size={14} />
                </Box>
            )}
        </Box>
    );
}
