// Papéis do M3, subconjunto em uso. Idêntico byte a byte nos dois apps e guardado no CI:
// copie, nunca edite os dois à mão. Todo par on* foi medido contra WCAG 2.2 AA.

export const semanticTokens = {
  colors: {
    bg: {
      DEFAULT: { value: { _light: "{colors.white}", _dark: "{colors.gray.900}" } },
    },
    surface: { value: { _light: "{colors.white}", _dark: "{colors.gray.800}" } },

    // Elevação tonal: dá profundidade estrutural sem sombras, que quase não aparecem no
    // modo escuro.
    surfaceContainer: {
      lowest: { value: { _light: "{colors.white}", _dark: "{colors.black}" } },
      low: { value: { _light: "{colors.gray.50}", _dark: "{colors.gray.900}" } },
      DEFAULT: { value: { _light: "{colors.gray.100}", _dark: "{colors.gray.800}" } },
      high: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.700}" } },
      highest: { value: { _light: "{colors.gray.300}", _dark: "{colors.gray.600}" } },
    },

    // Arte de logo enviada (parceiro ou marca) é tinta escura fixa que não se recolore,
    // então o modo escuro precisa de placa clara e o claro não precisa de nenhuma.
    logoPlate: { value: { _light: "transparent", _dark: "{colors.gray.200}" } },
    // Escolhida por entidade para tinta clara (1,7:1 na placa clara, 10,3:1 aqui).
    // Fixa nos dois modos: a placa segue o logo, não quem vê.
    logoPlateDark: { value: "{colors.gray.900}" },
    // Hairlines e texto sobre essa placa, que é clara nos dois modos.
    onLogoPlate: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.400}" } },

    text: { value: { _light: "{colors.gray.800}", _dark: "{colors.gray.100}" } },
    // gray.500 passa AA no bg mas não nos níveis tonais (3,81:1, 3,27:1), e o app/ é lido
    // ao ar livre. O escuro tinha o mesmo defeito um nível abaixo. gray.300 dá 5,21:1.
    muted: { value: { _light: "{colors.gray.600}", _dark: "{colors.gray.300}" } },

    // Divisores decorativos. Não precisam passar de 3:1.
    border: {
      DEFAULT: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.700}" } },
    },
    // Bordas com significado (bordas de input, controles sem preenchimento) precisam passar
    // de 3:1, por isso outline é mais escuro que border.
    outline: { value: { _light: "{colors.gray.500}", _dark: "{colors.gray.400}" } },
    outlineVariant: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.700}" } },

    // O primary claro é pasture.700, não .600: .600 mede 3,88:1 no branco e reprova AA como
    // texto, de que depende o estado de navegação com color="primary".
    primary: {
      DEFAULT: { value: { _light: "{colors.pasture.700}", _dark: "{colors.pasture.400}" } },
      hover: { value: { _light: "{colors.pasture.800}", _dark: "{colors.pasture.300}" } },
      active: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.200}" } },
    },
    onPrimary: { value: { _light: "{colors.white}", _dark: "{colors.pasture.900}" } },
    primaryContainer: { value: { _light: "{colors.pasture.100}", _dark: "{colors.pasture.800}" } },
    onPrimaryContainer: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.100}" } },

    // Igual a primaryContainer de propósito (um só matiz de marca), mas separado para
    // qualquer um poder mudar sozinho.
    secondaryContainer: { value: { _light: "{colors.pasture.100}", _dark: "{colors.pasture.800}" } },
    onSecondaryContainer: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.100}" } },

    // Igual a primary de propósito: a cor da marca é verde, então sucesso e marca se leem
    // iguais. Papéis separados para qualquer um poder mudar sozinho.
    success: {
      DEFAULT: { value: { _light: "{colors.pasture.700}", _dark: "{colors.pasture.400}" } },
      hover: { value: { _light: "{colors.pasture.800}", _dark: "{colors.pasture.300}" } },
      active: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.200}" } },
    },
    onSuccess: { value: { _light: "{colors.white}", _dark: "{colors.pasture.900}" } },
    successContainer: { value: { _light: "{colors.pasture.100}", _dark: "{colors.pasture.800}" } },
    onSuccessContainer: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.100}" } },

    danger: {
      DEFAULT: { value: { _light: "{colors.danger.600}", _dark: "{colors.danger.400}" } },
      hover: { value: { _light: "{colors.danger.700}", _dark: "{colors.danger.300}" } },
      active: { value: { _light: "{colors.danger.800}", _dark: "{colors.danger.200}" } },
    },
    onDanger: { value: { _light: "{colors.white}", _dark: "{colors.gray.900}" } },
    dangerContainer: { value: { _light: "{colors.danger.100}", _dark: "{colors.danger.800}" } },
    onDangerContainer: { value: { _light: "{colors.danger.900}", _dark: "{colors.danger.100}" } },

    // Papel de preenchimento: só .800 e .900 passam de 4,5:1, e os dois parecem ferrugem.
    // Texto de aviso vai sobre warningContainer.
    warning: {
      DEFAULT: { value: { _light: "{colors.warning.500}", _dark: "{colors.warning.400}" } },
      hover: { value: { _light: "{colors.warning.600}", _dark: "{colors.warning.300}" } },
      active: { value: { _light: "{colors.warning.700}", _dark: "{colors.warning.200}" } },
    },
    onWarning: { value: { _light: "{colors.black}", _dark: "{colors.black}" } },
    warningContainer: { value: { _light: "{colors.warning.100}", _dark: "{colors.warning.800}" } },
    onWarningContainer: { value: { _light: "{colors.warning.900}", _dark: "{colors.warning.100}" } },

    info: {
      DEFAULT: { value: { _light: "{colors.blue.600}", _dark: "{colors.blue.400}" } },
      hover: { value: { _light: "{colors.blue.700}", _dark: "{colors.blue.300}" } },
      active: { value: { _light: "{colors.blue.800}", _dark: "{colors.blue.200}" } },
    },
    onInfo: { value: { _light: "{colors.white}", _dark: "{colors.gray.900}" } },
    infoContainer: { value: { _light: "{colors.blue.100}", _dark: "{colors.blue.800}" } },
    onInfoContainer: { value: { _light: "{colors.blue.900}", _dark: "{colors.blue.100}" } },

    // Aliases planos apontam para os mesmos passos dos tokens aninhados acima, para os call
    // sites antigos não precisarem de edição até migrarem para os caminhos completos.
    primaryHover: { value: { _light: "{colors.pasture.800}", _dark: "{colors.pasture.300}" } },
    dangerHover: { value: { _light: "{colors.danger.700}", _dark: "{colors.danger.300}" } },
  },

  // Só superfícies flutuantes: cards usam elevação tonal, overlays translucidez.
  shadows: {
    popover: {
      value: {
        _light: "0 4px 6px -2px rgba(0,0,0,0.05), 0 10px 15px -3px rgba(0,0,0,0.10)",
        _dark: "0 10px 15px -3px rgba(0,0,0,0.50)",
      },
    },
    dialog: {
      value: {
        _light: "0 10px 15px -3px rgba(0,0,0,0.10), 0 25px 50px -12px rgba(0,0,0,0.25)",
        _dark: "0 25px 50px -12px rgba(0,0,0,0.60)",
      },
    },
    drawer: {
      value: {
        _light: "0 20px 25px -5px rgba(0,0,0,0.10), 0 8px 10px -6px rgba(0,0,0,0.10)",
        _dark: "0 20px 25px -5px rgba(0,0,0,0.55)",
      },
    },
  },
}
