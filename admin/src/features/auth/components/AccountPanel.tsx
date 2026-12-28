import { Box, Flex, HStack, Icon, Image, Separator, Text, VStack, useBreakpointValue } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import {
  MdArrowBack,
  MdCheck,
  MdChevronRight,
  MdAccountCircle,
  MdTranslate,
  MdLogout,
  MdBrightness6,
  MdGroup,
  MdCallToAction,
  MdRequestQuote,
  MdInsights,
} from 'react-icons/md'
import type { IconType } from 'react-icons'
import { useAuth } from '@/features/auth/context/AuthContext'
import { useImageURL } from '@/features/images'
import { useThemePreference, type ThemePreference } from '@/components/ui'
import { useLanguage, type Language, type DictKey } from '@/i18n'

declare const __APP_VERSION__: string
declare const __BUILD_ID__: string

export type AccountPane = 'root' | 'theme' | 'language'

export interface AccountPanelProps {
  pane: AccountPane
  onPaneChange: (pane: AccountPane) => void
  onClose: () => void
}

const THEME_OPTIONS: { value: ThemePreference; labelKey: DictKey }[] = [
  { value: 'light', labelKey: 'account.themeLight' },
  { value: 'dark', labelKey: 'account.themeDark' },
  { value: 'system', labelKey: 'account.themeSystem' },
]

const LANGUAGE_OPTIONS: { value: Language; label: string }[] = [
  { value: 'pt', label: 'Português' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
]

interface RowProps {
  label: string
  value?: string
  icon?: React.ElementType
  onClick: () => void
  /** O chevron promete outro painel ou página; uma ação que só acontece não tem. */
  trailing?: boolean
}

function Row({ label, value, icon, onClick, trailing = true }: RowProps) {
  return (
    <Flex
      as="button"
      onClick={onClick}
      align="center"
      gap={3}
      w="full"
      minH="48px"
      px={4}
      textAlign="left"
      color="text"
      borderRadius="control"
      _hover={{ bg: 'surfaceContainer.high', cursor: 'pointer' }}
    >
      {icon ? <Icon as={icon} boxSize="20px" color="muted" flexShrink={0} /> : null}
      <Text textStyle="body" flex="1">
        {label}
      </Text>
      {value ? (
        <Text textStyle="bodySm" color="muted">
          {value}
        </Text>
      ) : null}
      {trailing ? <Icon as={MdChevronRight} boxSize="16px" color="muted" flexShrink={0} /> : null}
    </Flex>
  )
}

interface RadioPaneProps<T extends string> {
  title: string
  options: { value: T; label: string }[]
  active: T
  onSelect: (value: T) => void
  onBack: () => void
  backLabel: string
}

function RadioPane<T extends string>({ title, options, active, onSelect, onBack, backLabel }: RadioPaneProps<T>) {
  return (
    <Box>
      <HStack gap={2} px={2} py={2}>
        <Flex
          as="button"
          aria-label={backLabel}
          onClick={onBack}
          align="center"
          justify="center"
          boxSize="44px"
          borderRadius="full"
          color="muted"
          _hover={{ bg: 'surfaceContainer.high', cursor: 'pointer' }}
        >
          <Icon as={MdArrowBack} boxSize="20px" />
        </Flex>
        <Text textStyle="cardTitle">{title}</Text>
      </HStack>
      <Box role="radiogroup" aria-label={title} px={2} pb={2}>
        {options.map((option) => {
          const isActive = option.value === active
          return (
            <Flex
              key={option.value}
              as="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => onSelect(option.value)}
              align="center"
              gap={3}
              w="full"
              minH="48px"
              px={4}
              borderRadius="control"
              color="text"
              _hover={{ bg: 'surfaceContainer.high', cursor: 'pointer' }}
            >
              <Text textStyle="body" flex="1" textAlign="left">
                {option.label}
              </Text>
              {isActive ? <Icon as={MdCheck} boxSize="18px" color="primary" /> : null}
            </Flex>
          )
        })}
      </Box>
    </Box>
  )
}

function LinkRow({ to, label, icon, onClick }: { to: string; label: string; icon: IconType; onClick: () => void }) {
  return (
    <Flex
      asChild
      align="center"
      gap={3}
      w="full"
      minH="48px"
      px={4}
      textAlign="left"
      color="text"
      borderRadius="control"
      _hover={{ bg: 'surfaceContainer.high', cursor: 'pointer' }}
    >
      <RouterLink to={to} onClick={onClick}>
        <Icon as={icon} boxSize="20px" color="muted" flexShrink={0} />
        <Text as="span" textStyle="body" flex="1">
          {label}
        </Text>
        <Icon as={MdChevronRight} boxSize="16px" color="muted" flexShrink={0} />
      </RouterLink>
    </Flex>
  )
}

// Um card tonal para quem está logado, como a folha de conta do Google, com o perfil atrás da
// pílula onde o Google põe "Gerenciar sua conta".
function UserIdentity({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const { t } = useLanguage()
  const { url: avatarUrl } = useImageURL(user?.avatar_image_id)
  return (
    <VStack align="stretch" gap={4} mx={3} mt={2} p={4} borderRadius="surface" bg="surfaceContainer.low">
      <HStack gap={3} align="center">
        <Flex
          align="center"
          justify="center"
          boxSize="56px"
          flexShrink={0}
          borderRadius="full"
          bg="surfaceContainer.high"
          overflow="hidden"
        >
          {avatarUrl ? (
            <Image src={avatarUrl} alt={user?.name ?? user?.email ?? ''} w="full" h="full" objectFit="cover" />
          ) : user?.name ? (
            <Text textStyle="cardTitle" color="muted">
              {user.name.split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase()}
            </Text>
          ) : (
            <Icon as={MdAccountCircle} boxSize="28px" color="muted" />
          )}
        </Flex>
        <Box minW={0}>
          <Text textStyle="cardTitle" color="text" truncate>
            {user?.name ?? user?.email}
          </Text>
          <Text textStyle="bodySm" color="muted" truncate>
            {user?.email}
          </Text>
        </Box>
      </HStack>
      <Flex
        asChild
        align="center"
        justify="center"
        minH="44px"
        px={4}
        borderRadius="full"
        border="1px solid"
        borderColor="outline"
        color="text"
        _hover={{ bg: 'surfaceContainer.high', cursor: 'pointer' }}
      >
        <RouterLink to="/profile" onClick={onClose}>
          <Text as="span" textStyle="body">
            {t('account.manageProfile')}
          </Text>
        </RouterLink>
      </Flex>
    </VStack>
  )
}

export function AccountPanel({ pane, onPaneChange, onClose }: AccountPanelProps) {
  const { t, language, setLanguage } = useLanguage()
  const { handleLogout } = useAuth()
  const { themePreference, setThemePreference } = useThemePreference()
  // Abaixo de lg a barra inferior deixa de fora usuários e rodapé para ficar em cinco; a sidebar os mostra a partir de lg.
  const showOffBarRows = useBreakpointValue({ base: true, lg: false }, { ssr: false }) ?? false

  if (pane === 'theme') {
    return (
      <RadioPane
        title={t('account.theme')}
        backLabel={t('account.back')}
        onBack={() => onPaneChange('root')}
        active={themePreference}
        options={THEME_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) }))}
        onSelect={(value) => {
          setThemePreference(value)
          onPaneChange('root')
        }}
      />
    )
  }

  if (pane === 'language') {
    return (
      <RadioPane
        title={t('account.language')}
        backLabel={t('account.back')}
        onBack={() => onPaneChange('root')}
        active={language}
        options={LANGUAGE_OPTIONS}
        onSelect={(value) => {
          setLanguage(value)
          onPaneChange('root')
        }}
      />
    )
  }

  const activeThemeLabel = t(
    THEME_OPTIONS.find((option) => option.value === themePreference)?.labelKey ?? 'account.themeSystem',
  )
  const activeLanguageLabel = LANGUAGE_OPTIONS.find((option) => option.value === language)?.label ?? ''

  return (
    <Box pb={2}>
      <UserIdentity onClose={onClose} />
      <Box px={2} pt={2}>
        <Row label={t('account.theme')} value={activeThemeLabel} icon={MdBrightness6} onClick={() => onPaneChange('theme')} />
        <Row label={t('account.language')} value={activeLanguageLabel} icon={MdTranslate} onClick={() => onPaneChange('language')} />
        {showOffBarRows && <LinkRow to="/users" label={t('nav.users')} icon={MdGroup} onClick={onClose} />}
        {showOffBarRows && <LinkRow to="/footer" label={t('nav.footer')} icon={MdCallToAction} onClick={onClose} />}
        {showOffBarRows && <LinkRow to="/reports/negotiations" label={t('nav.negotiations')} icon={MdRequestQuote} onClick={onClose} />}
        {showOffBarRows && <LinkRow to="/reports/usage" label={t('nav.usage')} icon={MdInsights} onClick={onClose} />}
      </Box>
      <Separator borderColor="border" my={2} />
      <Box px={2}>
        {/* Neutro, como o do Google: sair não perde nada, então não é perigo. */}
        <Row label={t('sidebar.signOut')} icon={MdLogout} trailing={false} onClick={handleLogout} />
      </Box>
      <VStack gap={1} px={4} pt={3}>
        <HStack justify="center" gap={2}>
          <Text asChild textStyle="bodySm" color="muted">
            <RouterLink to="/legal/privacy" onClick={onClose}>
              {t('legal.privacyPolicy')}
            </RouterLink>
          </Text>
          <Text textStyle="bodySm" color="muted" aria-hidden="true">
            ·
          </Text>
          <Text asChild textStyle="bodySm" color="muted">
            <RouterLink to="/legal/terms" onClick={onClose}>
              {t('legal.termsOfUse')}
            </RouterLink>
          </Text>
        </HStack>
        <Text textStyle="bodySm" color="muted">
          {t('account.version')} {__APP_VERSION__} · {__BUILD_ID__}
        </Text>
      </VStack>
    </Box>
  )
}
