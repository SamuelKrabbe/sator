import { Box, Flex, IconButton, useBreakpointValue } from "@chakra-ui/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LuX } from "react-icons/lu";

export interface HeaderActionOverlayProps {
  icon: ReactNode;
  label: string;
  closeLabel: string;
  children: ReactNode;
}

// Below `md` the header has no room for a ~200px search field or a ~180px
// filter select next to the app name and page title (Task 12) — collapse the
// control to an icon trigger that expands a full-width panel over the bar.
export function HeaderActionOverlay({ icon, label, closeLabel, children }: HeaderActionOverlayProps) {
  const [expanded, setExpanded] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Header.tsx already uses this exact form for isSidebarVisible — a
  // CSS-only display toggle would leave both the inline and overlay copies
  // mounted and reactive at once.
  const isWide = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;

  useEffect(() => {
    if (!expanded) return;
    const focusable = panelRef.current?.querySelector<HTMLElement>(
      'input, select, textarea, button, [tabindex]',
    );
    focusable?.focus();
  }, [expanded]);

  if (isWide) return <>{children}</>;

  const close = () => {
    setExpanded(false);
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
        onClick={() => setExpanded(true)}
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
            if (e.key === "Escape") close();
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
            <LuX />
          </IconButton>
        </Flex>
      )}
    </>
  );
}
