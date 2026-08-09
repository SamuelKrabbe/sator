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

// Below `md` the header has no room for a ~200px search field or a ~180px
// filter select next to the app name and page title (Task 12) — collapse the
// control to an icon trigger that expands a full-width panel over the bar.
// "Expanded" is not local state: sibling overlays (BrandsGrid's search and
// partner filter both live in the header at once) share one `openOverlayId`
// via PageHeaderContext, so opening one always closes any other instead of
// both stacking absolute panels on the same row.
export function HeaderActionOverlay({ icon, label, closeLabel, children }: HeaderActionOverlayProps) {
  const id = useId();
  const { openOverlayId, openOverlay, closeOverlay } = useHeaderOverlay();
  const expanded = openOverlayId === id;
  // Another instance's panel is open and covers this trigger — it must not
  // stay in the tab order underneath a panel it's invisible behind.
  const coveredByOther = openOverlayId !== null && !expanded;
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

  // Every instance lives inside a routed page, so it unmounts on navigation
  // without necessarily calling close() first — an open panel navigated
  // away from would otherwise leave openOverlayId pointing at an id nothing
  // will ever present again, permanently inert-ing the rest of the header.
  // closeOverlay(id) is already a no-op if this instance didn't own the
  // open id, so this is safe to run unconditionally on every unmount.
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
        // inert both drops it from the tab order and hides it from the
        // accessibility tree in browsers that implement it; aria-hidden is
        // the explicit fallback for AT that only honors that attribute.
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
            <MdClose />
          </IconButton>
        </Flex>
      )}
    </>
  );
}
