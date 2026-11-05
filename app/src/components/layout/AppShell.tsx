import { Box, Flex, Heading } from '@chakra-ui/react'
import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { dismissUndoToastOutside } from '@/components/ui'
import { NAV_ITEMS } from '@/constants/navigation'
import { useLanguage } from '@/i18n'
import { InstallStepsSheet } from '@/features/install'
import { Header } from './Header'
import { Footer } from './Footer'
import { Navigation, useNavigationVariant } from './Navigation'

export function AppShell({ children }: { children: ReactNode }) {
  const variant = useNavigationVariant()
  const { pathname } = useLocation()
  const { t } = useLanguage()
  const destination = NAV_ITEMS.find((item) => item.path === pathname)

  // Effects dos filhos rodam antes, então um toast que uma página dispara ao consumir uma
  // navegação já leva o path novo e sobrevive.
  useEffect(() => dismissUndoToastOutside(pathname), [pathname])

  return (
    <Flex direction="column" minH="100dvh">
      <Header />

      <Flex flex="1" minH={0}>
        <Navigation />

        <Flex
          direction="column"
          flex="1"
          // Sem minW, uma tabela larga ou uma string longa sem quebra empurra este item flex
          // para fora da viewport em vez de rolar dentro dele.
          minW={0}
          // O espaço da variante barra fica no Footer para o fundo dele alcançar a barra;
          // rail e drawer mantêm o espaçamento aqui.
          pb={variant === 'bar' ? undefined : 7}
        >
          {/* Senão o conteúdo termina colado na borda de cima do rodapé, que vira um
            hairline sob o último card. */}
          <Box as="main" flex="1" pb={{ base: 6, md: 8 }}>
            {/* O cabeçalho mostra a marca e a navegação mostra o lugar; o outline ainda precisa de um topo. */}
            {destination && <Heading as="h1" srOnly>{t(destination.labelKey)}</Heading>}
            {children}
          </Box>
          <Footer />
        </Flex>
      </Flex>
      <InstallStepsSheet />
    </Flex>
  )
}
