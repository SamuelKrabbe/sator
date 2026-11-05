import { Box, Flex, IconButton, useBreakpointValue } from "@chakra-ui/react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { MdClose } from "react-icons/md";
import { useHeaderOverlay } from "@/components/layout/PageHeaderContext";

export interface HeaderActionOverlayProps {
  icon: ReactNode;
  label: string;
  closeLabel: string;
  children: ReactNode;
}

/** Abaixo de md os controles viram um ícone sobre um painel de largura total; a partir de md a
    toolbar tem espaço. Um openOverlayId compartilhado impede dois painéis na mesma linha. */
export function HeaderActionOverlay({ icon, label, closeLabel, children }: HeaderActionOverlayProps) {
  const id = useId();
  const { openOverlayId, openOverlay, closeOverlay } = useHeaderOverlay();
  const expanded = openOverlayId === id;
  // O painel de outra instância está aberto e cobre este trigger: ele não pode ficar na ordem de
  // Tab por baixo de um painel atrás do qual está invisível.
  const coveredByOther = openOverlayId !== null && !expanded;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Ramifica em JS: um toggle de CSS deixaria a cópia inline e a do overlay montadas e reativas.
  const isWide = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;

  useEffect(() => {
    if (!expanded) return;
    const focusable = panelRef.current?.querySelector<HTMLElement>(
      'input, select, textarea, button, [tabindex]',
    );
    focusable?.focus();
  }, [expanded]);

  // Sair da página sem close() deixaria openOverlayId preso num id que nada mostra de novo,
  // pondo inert no resto do header. Limpar é um no-op seguro.
  useEffect(() => {
    return () => closeOverlay(id);
  }, [id, closeOverlay]);

  if (isWide) return <>{children}</>;

  const close = () => {
    closeOverlay(id);
    triggerRef.current?.focus();
  };

  return (
    <>
      <IconButton
        ref={triggerRef}
        aria-label={label}
        aria-expanded={expanded}
        variant="ghost"
        color="muted"
        boxSize="44px"
        minW="44px"
        // inert tira da ordem de Tab e da árvore de acessibilidade; aria-hidden é o fallback para a
        // tecnologia assistiva que só respeita esse atributo.
        inert={coveredByOther}
        aria-hidden={coveredByOther || undefined}
        onClick={() => openOverlay(id)}
      >
        {icon}
      </IconButton>
      {expanded && (
        <Flex
          ref={panelRef}
          position="absolute"
          insetInline={0}
          top={0}
          h="52px"
          align="center"
          gap={2}
          bg="surface"
          px={4}
          zIndex="1"
          onKeyDown={(e) => {
            // O React propaga teclas para fora dos portais: o Escape de um select aberto é dele, não do painel.
            if (e.key === "Escape" && panelRef.current?.contains(e.target as Node)) close();
          }}
        >
          <Box flex="1" minW={0}>
            {children}
          </Box>
          <IconButton
            aria-label={closeLabel}
            variant="ghost"
            color="muted"
            boxSize="44px"
            minW="44px"
            flexShrink={0}
            onClick={close}
          >
            <MdClose />
          </IconButton>
        </Flex>
      )}
    </>
  );
}
