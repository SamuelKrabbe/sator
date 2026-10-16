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
  MdPerson,
  MdGroup,
  MdCallToAction,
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
  tone?: 'default' | 'danger'
}

function Row({ label, value, icon, onClick, tone = 'default' }: RowProps) {
  const color = tone === 'danger' ? 'danger' : 'text'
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
      color={color}
      borderRadius="control"
      _hover={{ bg: 'surfaceContainer', cursor: 'pointer' }}
    >
      {icon ? <Icon as={icon} boxSize="20px" color={tone === 'danger' ? 'danger' : 'muted'} flexShrink={0} /> : null}
      <Text textStyle="body" flex="1">
        {label}
      </Text>
      {value ? (
        <Text textStyle="bodySm" color="muted">
          {value}
        </Text>
      ) : null}
      {tone === 'default' ? <Icon as={MdChevronRight} boxSize="16px" color="muted" flexShrink={0} /> : null}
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
          _hover={{ bg: 'surfaceContainer', cursor: 'pointer' }}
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
              _hover={{ bg: 'surfaceContainer', cursor: 'pointer' }}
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
      _hover={{ bg: 'surfaceContainer', cursor: 'pointer' }}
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

function UserIdentity() {
  const { user } = useAuth()
  const { url: avatarUrl } = useImageURL(user?.avatar_image_id)

  return (
    <VStack gap={1} px={4} pt={6} pb={4}>
      <Flex
        align="center"
        justify="center"
        boxSize="72px"
        borderRadius="surface"
        bg="surfaceContainer"
        border="1px solid"
        borderColor="border"
        overflow="hidden"
      >
        {avatarUrl ? (
          <Image src={avatarUrl} alt={user?.name ?? user?.email ?? ''} w="full" h="full" objectFit="cover" />
        ) : user?.name ? (
          <Text textStyle="cardTitle" color="muted">
            {user.name.split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase()}
          </Text>
        ) : (
          <Icon as={MdAccountCircle} boxSize="32px" color="muted" />
        )}
      </Flex>
      <Text textStyle="cardTitle" textAlign="center">
        {user?.name ?? user?.email}
      </Text>
      <Text textStyle="bodySm" color="muted">
        {user?.email}
      </Text>
    </VStack>
  )
}

export function AccountPanel({ pane, onPaneChange, onClose }: AccountPanelProps) {
  const { t, language, setLanguage } = useLanguage()
  const { handleLogout } = useAuth()
  const { themePreference, setThemePreference } = useThemePreference()
  // Below lg the bottom bar drops users and footer entries to stay at five; the sidebar carries them from lg up.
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
    <Box>
      <UserIdentity />
      <Separator borderColor="border" />
      <Box p={2}>
        <Row label={t('account.theme')} value={activeThemeLabel} icon={MdBrightness6} onClick={() => onPaneChange('theme')} />
        <Row label={t('account.language')} value={activeLanguageLabel} icon={MdTranslate} onClick={() => onPaneChange('language')} />
      </Box>
      <Separator borderColor="border" />
      <Box p={2}>
        <LinkRow to="/profile" label={t('account.profile')} icon={MdPerson} onClick={onClose} />
        {showOffBarRows && <LinkRow to="/users" label={t('nav.users')} icon={MdGroup} onClick={onClose} />}
        {showOffBarRows && <LinkRow to="/footer" label={t('nav.footer')} icon={MdCallToAction} onClick={onClose} />}
      </Box>
      <Separator borderColor="border" />
      <Box p={2}>
        <Row label={t('sidebar.signOut')} icon={MdLogout} tone="danger" onClick={handleLogout} />
      </Box>
      <Separator borderColor="border" />
      <VStack gap={1} px={4} py={3}>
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
