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

// Same props as admin/'s SearchBar; the clear control is a real button and the
// input meets app/'s 48px touch floor.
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
                // CloseButton is the clear control; Chrome would draw its own beside it.
                css={{ '&::-webkit-search-cancel-button': { display: 'none' } }}
            />
        </InputGroup>
    )
}
