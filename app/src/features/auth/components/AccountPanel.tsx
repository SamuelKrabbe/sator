import { useEffect, useRef, useState } from 'react'
import { Box, Flex, HStack, Icon, Image, Separator, Text, VStack } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import {
  MdArrowBack,
  MdCheck,
  MdChevronRight,
  MdStorefront,
  MdEco,
  MdContentCopy,
  MdTranslate,
  MdSupportAgent,
  MdLogout,
  MdBrightness6,
  MdInstallMobile,
  MdNewReleases,
} from 'react-icons/md'
import { useAuth } from '@/features/auth/context/AuthContext'
import { useImageURL } from '@/features/images'
import { useInstall } from '@/features/install'
import { logoPlateBg, type LogoPlate } from '@/utils'
import { toaster, useThemePreference, type ThemePreference } from '@/components/ui'
import { WebsiteLink } from '@/components/common'
import { UnseenDot, WhatsNewPane, useWhatsNew } from '@/features/whatsNew'
import { useLanguage, type Language, type DictKey } from '@/i18n'

declare const __APP_VERSION__: string
declare const __BUILD_ID__: string

export type AccountPane = 'root' | 'theme' | 'language' | 'whatsNew'

export interface AccountPanelProps {
  pane: AccountPane
  onPaneChange: (pane: AccountPane) => void
  onClose: () => void
  onOpenSupport: () => void
  onInstall: () => void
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
  /** A seta promete outro painel ou diálogo; uma ação que só acontece não tem. */
  trailing?: boolean
  /** Ponto para algo não visto atrás da linha; o significado vem do rótulo. */
  unseen?: boolean
}

function Row({ label, value, icon, onClick, trailing = true, unseen = false }: RowProps) {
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
      {unseen ? <UnseenDot /> : null}
      {trailing ? <Icon as={MdChevronRight} boxSize="16px" color="muted" flexShrink={0} /> : null}
    </Flex>
  )
}

function PaneHeader({ title, onBack, backLabel }: { title: string; onBack: () => void; backLabel: string }) {
  return (
    <HStack gap={2} px={2} py={2}>
      <Flex
        as="button"
        aria-label={backLabel}
        onClick={onBack}
        align="center"
        justify="center"
        boxSize="48px"
        borderRadius="full"
        color="muted"
        _hover={{ bg: 'surfaceContainer.high', cursor: 'pointer' }}
      >
        <Icon as={MdArrowBack} boxSize="20px" />
      </Flex>
      <Text textStyle="cardTitle">{title}</Text>
    </HStack>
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
      <PaneHeader title={title} onBack={onBack} backLabel={backLabel} />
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

// Um só tamanho de bloco para os dois logos: tamanhos diferentes sugerem hierarquia.
const LOGO_TILE = { w: '88px', h: '56px' }

interface IdentityRowProps {
  role: string
  name: string
  logoUrl: string | null | undefined
  logoPlate: LogoPlate | undefined
  fallbackIcon: React.ElementType
  websiteUrl?: string | null
  testId: string
}

function IdentityRow({ role, name, logoUrl, logoPlate, fallbackIcon, websiteUrl, testId }: IdentityRowProps) {
  const tile = (
    <Flex
      data-testid={testId}
      align="center"
      justify="center"
      w={LOGO_TILE.w}
      h={LOGO_TILE.h}
      flexShrink={0}
      borderRadius="control"
      // A placa é escolha da própria entidade, medida no admin/. O ícone de fallback
      // não tem essa restrição.
      bg={logoUrl ? logoPlateBg(logoPlate) : 'surfaceContainer.high'}
      border="1px solid"
      borderColor="border"
      overflow="hidden"
      p={1}
    >
      {logoUrl ? (
        <Image src={logoUrl} alt={name} maxW="100%" maxH="100%" objectFit="contain" />
      ) : (
        <Icon as={fallbackIcon} boxSize="28px" color="muted" />
      )}
    </Flex>
  )

  return (
    <HStack gap={3} align="center">
      {logoUrl && websiteUrl ? <WebsiteLink url={websiteUrl}>{tile}</WebsiteLink> : tile}
      <Box minW={0}>
        <Text textStyle="label" color="muted">
          {role}
        </Text>
        <Text textStyle="cardTitle" color="text" lineClamp={2}>
          {name}
        </Text>
      </Box>
    </HStack>
  )
}

// Um cartão tonal para quem está logado, como a folha de conta do Google. O vendedor
// é quem entrou, então vem primeiro; a marca é o que ele vende.
function BrandIdentity() {
  const { brand, partner } = useAuth()
  const { t } = useLanguage()
  const { url: brandLogoUrl } = useImageURL(brand?.logo_image_id)
  const { url: partnerLogoUrl } = useImageURL(partner?.logo_image_id)
  const [copied, setCopied] = useState(false)

  const timeoutRef = useRef<number | undefined>(undefined)

  // Uma escrita rejeitada no clipboard ainda reportava sucesso, e o timer de reset
  // sobrevivia ao componente.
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
    window.clearTimeout(timeoutRef.current)
    timeoutRef.current = window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <VStack align="stretch" gap={4} mx={3} mt={2} p={4} borderRadius="surface" bg="surfaceContainer.low">
      {partner ? (
        <IdentityRow
          testId="partner-logo-tile"
          role={t('auth.authorizedPartner')}
          name={partner.name}
          logoUrl={partnerLogoUrl}
          logoPlate={partner.logo_plate}
          fallbackIcon={MdStorefront}
          websiteUrl={partner.website_url}
        />
      ) : null}
      <IdentityRow
        testId="brand-logo-tile"
        role={t('auth.brandRole')}
        name={brand?.name ?? t('auth.myBrand')}
        logoUrl={brandLogoUrl}
        logoPlate={brand?.logo_plate}
        fallbackIcon={MdEco}
      />

      <Separator borderColor="border" />

      {/* A pílula ocupa o lugar do "Gerenciar sua conta" do Google. O código são quatro
          caracteres opacos, então o rótulo vai dentro do botão. */}
      <Flex
        as="button"
        onClick={handleCopyCode}
        aria-label={`${t('auth.accessCodeLabel')}: ${brand?.code ?? ''}`}
        align="center"
        gap={2}
        px={4}
        minH="48px"
        borderRadius="full"
        border="1px solid"
        borderColor="outline"
        color="text"
        _hover={{ bg: 'surfaceContainer.high', cursor: 'pointer' }}
      >
        <Text textStyle="body" color="muted" flex="1" textAlign="left">
          {t('auth.accessCodeLabel')}
        </Text>
        <Text textStyle="body" fontFamily="mono">
          {brand?.code ?? '—'}
        </Text>
        <Icon as={copied ? MdCheck : MdContentCopy} boxSize="16px" color={copied ? 'primary' : 'muted'} />
      </Flex>
    </VStack>
  )
}

export function AccountPanel({ pane, onPaneChange, onClose, onOpenSupport, onInstall }: AccountPanelProps) {
  const { t, language, setLanguage } = useLanguage()
  const { handleLogout } = useAuth()
  const { availability } = useInstall()
  const { themePreference, setThemePreference } = useThemePreference()
  const { hasUnseen } = useWhatsNew()

  if (pane === 'whatsNew') {
    return (
      <Box>
        <PaneHeader title={t('account.whatsNew')} backLabel={t('account.back')} onBack={() => onPaneChange('root')} />
        <WhatsNewPane />
      </Box>
    )
  }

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
      <BrandIdentity />
      <Box px={2} pt={2}>
        <Row label={t('account.theme')} value={activeThemeLabel} icon={MdBrightness6} onClick={() => onPaneChange('theme')} />
        <Row label={t('account.language')} value={activeLanguageLabel} icon={MdTranslate} onClick={() => onPaneChange('language')} />
        <Row label={t('account.whatsNew')} icon={MdNewReleases} unseen={hasUnseen} onClick={() => onPaneChange('whatsNew')} />
        <Row label={t('account.support')} icon={MdSupportAgent} onClick={onOpenSupport} />
        {availability ? (
          <Row label={t('install.row')} icon={MdInstallMobile} trailing={false} onClick={onInstall} />
        ) : null}
      </Box>
      <Separator borderColor="border" my={2} />
      <Box px={2}>
        {/* Neutro, como o do Google: sair não perde nada, então não é perigo. */}
        <Row label={t('auth.signOut')} icon={MdLogout} trailing={false} onClick={handleLogout} />
      </Box>
      <VStack gap={1} px={4} pt={3}>
        <HStack justify="center" gap={2}>
          {/* A margem negativa mantém o ritmo da linha enquanto a âncora cresce até 48px de toque. */}
          <Text asChild textStyle="bodySm" color="muted" display="inline-flex" alignItems="center" minH="48px" my={-3}>
            <RouterLink to="/legal/privacy" onClick={onClose}>
              {t('legal.privacyPolicy')}
            </RouterLink>
          </Text>
          <Text textStyle="bodySm" color="muted" aria-hidden="true">
            ·
          </Text>
          <Text asChild textStyle="bodySm" color="muted" display="inline-flex" alignItems="center" minH="48px" my={-3}>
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
