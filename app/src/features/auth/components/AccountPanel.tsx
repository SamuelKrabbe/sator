import { useEffect, useRef, useState } from 'react'
import { Box, Flex, HStack, Icon, Image, Separator, Text, VStack } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import {
  MdArrowBack,
  MdCheck,
  MdChevronRight,
  MdAccountCircle,
  MdContentCopy,
  MdTranslate,
  MdSupportAgent,
  MdLogout,
  MdBrightness6,
} from 'react-icons/md'
import { useAuth } from '@/features/auth/context/AuthContext'
import { useImageURL } from '@/features/images'
import { logoPlateBg } from '@/utils'
import { toaster, useThemePreference, type ThemePreference } from '@/components/ui'
import { WebsiteLink } from '@/components/common'
import { useLanguage, type Language, type DictKey } from '@/i18n'

declare const __APP_VERSION__: string
declare const __BUILD_ID__: string

export type AccountPane = 'root' | 'theme' | 'language'

export interface AccountPanelProps {
  pane: AccountPane
  onPaneChange: (pane: AccountPane) => void
  onClose: () => void
  onOpenSupport: () => void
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

function BrandIdentity() {
  const { brand, partner } = useAuth()
  const { t } = useLanguage()
  const { url: brandLogoUrl } = useImageURL(brand?.logo_image_id)
  const { url: partnerLogoUrl } = useImageURL(partner?.logo_image_id)
  const [copied, setCopied] = useState(false)

  const timeoutRef = useRef<number | undefined>(undefined)

  // A rejected clipboard write used to still report success, and the reset
  // timer outlived the component.
  useEffect(() => () => window.clearTimeout(timeoutRef.current), [])

  const handleCopyCode = async () => {
    if (!brand?.code) return
    try {
      await navigator.clipboard.writeText(brand.code)
    } catch {
      toaster.create({ title: t('auth.codeCopyFailedToast'), type: 'error', duration: 4000, closable: true })
      return
    }
    setCopied(true)
    toaster.create({ title: t('auth.codeCopiedToast'), type: 'success', duration: 3000, closable: true })
    timeoutRef.current = window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <VStack gap={1} px={4} pt={6} pb={4}>
      <Flex
        data-testid="brand-logo-tile"
        align="center"
        justify="center"
        boxSize="72px"
        borderRadius="surface"
        // Which plate is the brand's own choice, measured in admin/. The fallback
        // icon has no such constraint.
        bg={brandLogoUrl ? logoPlateBg(brand?.logo_plate) : 'surfaceContainer'}
        border="1px solid"
        borderColor="border"
        overflow="hidden"
        p={2}
      >
        {brandLogoUrl ? (
          <Image src={brandLogoUrl} alt={brand?.name ?? ''} maxW="100%" maxH="100%" objectFit="contain" />
        ) : (
          <Icon as={MdAccountCircle} boxSize="32px" color="muted" />
        )}
      </Flex>
      <Text textStyle="cardTitle" textAlign="center">
        {brand?.name ?? t('auth.myBrand')}
      </Text>
      {partner ? (
        <Text textStyle="label" color="muted" textTransform="uppercase">
          {t('auth.authorizedPartner')} {partner.name}
        </Text>
      ) : null}
      {/* The footer credits only Basso and MHM, so the seller's own logo lives here. */}
      {partner && partnerLogoUrl ? (
        <WebsiteLink url={partner.website_url}>
          <Flex
            data-testid="partner-logo-tile"
            align="center"
            justify="center"
            h="48px"
            maxW="160px"
            mt={2}
            px={3}
            py={1}
            borderRadius="control"
            bg={logoPlateBg(partner.logo_plate)}
            border="1px solid"
            borderColor="border"
          >
            <Image src={partnerLogoUrl} alt={partner.name} maxW="100%" maxH="100%" objectFit="contain" />
          </Flex>
        </WebsiteLink>
      ) : null}
      {/* The chip is four opaque characters on its own — it needs saying
          what they are before it means anything to a first-time reader. */}
      <Text textStyle="bodySm" color="muted" mt={2}>
        {t('auth.brandCodeLabel')}
      </Text>
      <Flex
        as="button"
        onClick={handleCopyCode}
        aria-label={`${t('auth.brandCodeLabel')}: ${brand?.code ?? ''}`}
        align="center"
        gap={2}
        px={3}
        minH="44px"
        borderRadius="control"
        bg="surfaceContainer"
        _hover={{ bg: 'border', cursor: 'pointer' }}
      >
        <Text textStyle="body" fontFamily="mono">
          {brand?.code ?? '—'}
        </Text>
        <Icon as={copied ? MdCheck : MdContentCopy} boxSize="16px" color={copied ? 'primary' : 'muted'} />
      </Flex>
    </VStack>
  )
}

export function AccountPanel({ pane, onPaneChange, onClose, onOpenSupport }: AccountPanelProps) {
  const { t, language, setLanguage } = useLanguage()
  const { handleLogout } = useAuth()
  const { themePreference, setThemePreference } = useThemePreference()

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
      <BrandIdentity />
      <Separator borderColor="border" />
      <Box p={2}>
        <Row label={t('account.theme')} value={activeThemeLabel} icon={MdBrightness6} onClick={() => onPaneChange('theme')} />
        <Row label={t('account.language')} value={activeLanguageLabel} icon={MdTranslate} onClick={() => onPaneChange('language')} />
      </Box>
      <Separator borderColor="border" />
      <Box p={2}>
        <Row label={t('account.support')} icon={MdSupportAgent} onClick={onOpenSupport} />
      </Box>
      <Separator borderColor="border" />
      <Box p={2}>
        <Row label={t('auth.signOut')} icon={MdLogout} tone="danger" onClick={handleLogout} />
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
