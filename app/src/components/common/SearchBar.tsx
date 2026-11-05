import { useRef } from 'react'
import { CloseButton, Icon, Input, InputGroup } from '@chakra-ui/react'
import { MdSearch } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { density } from '@/theme/density'

interface SearchBarProps {
    value: string
    onChange: (value: string) => void
    placeholder?: string
}

// Mesmas props do SearchBar de admin/; o controle de limpar é um botão de verdade e o
// input respeita o mínimo de toque de 48px do app/.
export function SearchBar({ value, onChange, placeholder }: SearchBarProps) {
    const { t } = useLanguage()
    const inputRef = useRef<HTMLInputElement | null>(null)
    const resolvedPlaceholder = placeholder ?? t('searchBar.placeholder')

    return (
        <InputGroup
            startElement={<Icon as={MdSearch} boxSize={density.icon} color="muted" />}
            endElement={value ? (
                <CloseButton
                    size="sm"
                    aria-label={t('searchBar.clear')}
                    onClick={() => { onChange(''); inputRef.current?.focus() }}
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
                onChange={(e) => onChange(e.target.value)}
                h={12}
                textStyle="body"
                borderRadius="control"
                borderColor="border"
                bg="surface"
                color="text"
                // O CloseButton é o controle de limpar; o Chrome desenharia o seu ao lado.
                css={{ '&::-webkit-search-cancel-button': { display: 'none' } }}
            />
        </InputGroup>
    )
}
