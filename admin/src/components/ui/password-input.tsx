import { IconButton, Input, InputGroup, useDisclosure, type InputProps } from "@chakra-ui/react"
import * as React from "react"
import { MdVisibility, MdVisibilityOff } from "react-icons/md"
import { useLanguage } from "@/i18n"
import { touchTarget } from "@/theme/density"

export type PasswordInputProps = InputProps

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput(props, ref) {
    const { disabled, ...rest } = props
    const { open, onToggle } = useDisclosure()
    const { t } = useLanguage()

    return (
      <InputGroup
        endElement={
          <IconButton
            aria-label={open ? t('common.hidePassword') : t('common.showPassword')}
            variant="ghost"
            size="xs"
            {...touchTarget("xs")}
            color="muted"
            disabled={disabled}
            onClick={onToggle}
            _hover={{ bg: "transparent" }}
          >
            {open ? <MdVisibilityOff /> : <MdVisibility />}
          </IconButton>
        }
      >
        <Input {...rest} disabled={disabled} ref={ref} type={open ? "text" : "password"} />
      </InputGroup>
    )
  },
)
