import { Box, Flex, IconButton, useBreakpointValue } from "@chakra-ui/react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { MdClose } from "react-icons/md";
import { useHeaderOverlay } from "@/components/layout/PageHeaderContext";

export interface HeaderActionOverlayProps {
  icon: ReactNode;
  label: string;
  closeLabel: string;
  children: ReactNode;
  /** Where the control goes inline. A page with more actions than the row holds at
      md collapses them until a wider breakpoint. */
  inlineFrom?: "md" | "lg" | "xl";
}

// Below md the header cannot hold these controls, so they collapse to an icon over
// a full-width panel. One shared openOverlayId keeps two panels off one row.
export function HeaderActionOverlay({ icon, label, closeLabel, children, inlineFrom = "md" }: HeaderActionOverlayProps) {
  const id = useId();
  const { openOverlayId, openOverlay, closeOverlay } = useHeaderOverlay();
  const expanded = openOverlayId === id;
  // Another instance's panel is open and covers this trigger — it must not
  // stay in the tab order underneath a panel it's invisible behind.
  const coveredByOther = openOverlayId !== null && !expanded;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Branch in JS: a CSS toggle would leave the inline and overlay copies both
  // mounted and reactive.
  const isWide = useBreakpointValue({ base: false, [inlineFrom]: true }, { ssr: false }) ?? false;

  useEffect(() => {
    if (!expanded) return;
    const focusable = panelRef.current?.querySelector<HTMLElement>(
      'input, select, textarea, button, [tabindex]',
    );
    focusable?.focus();
  }, [expanded]);

  // Navigating away without close() would strand openOverlayId on an id nothing can
  // present again, inerting the rest of the header. Clearing is a safe no-op.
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
        // inert removes it from the tab order and the a11y tree; aria-hidden is the
        // fallback for AT that only honours that attribute.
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
            // React bubbles keys out of portals: an open select's Escape is its own, not the panel's.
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
