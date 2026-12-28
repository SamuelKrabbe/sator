import { describe, it, expect, afterEach } from "vitest";
import { IconButton } from "@chakra-ui/react";
import { render, screen } from "@/test/utils";
import { BottomSheet } from "./BottomSheet";

const open = (props: Partial<React.ComponentProps<typeof BottomSheet>> = {}) =>
    render(
        <BottomSheet open onOpenChange={() => {}} title="Como calculamos" {...props}>
            <p>conteúdo</p>
        </BottomSheet>,
    );

const phoneMatchMedia = window.matchMedia;

// O Chakra lê a variante do matchMedia, então uma janela desktop é só um stub.
function stubWideWindow() {
    window.matchMedia = ((query: string) => ({
        matches: /min-width/.test(query),
        media: query,
        onchange: null,
        addListener: () => { },
        removeListener: () => { },
        addEventListener: () => { },
        removeEventListener: () => { },
        dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
}

describe("BottomSheet", () => {
    afterEach(() => {
        window.matchMedia = phoneMatchMedia;
    });

    it("gives back its own history entry unless the caller keeps the sheet in the URL", () => {
        const sheetKey = () => (window.history.state as { sheetKey?: string } | null)?.sheetKey;
        const { unmount } = open();
        expect(sheetKey()).toBeDefined();
        unmount();
        window.history.replaceState(null, "");

        open({ historyEntry: false });
        expect(sheetKey()).toBeUndefined();
    });

    it("carries no close button — the drag, the backdrop and Escape are the ways out", () => {
        open({ actions: <IconButton aria-label="Exportar imagem">i</IconButton> });

        expect(screen.queryByRole("button", { name: "Fechar" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Exportar imagem" })).toBeInTheDocument();
    });

    // Backdrop e Escape são a dismissable layer do Ark, que o jsdom não aciona; os dois
    // são verificados no Chromium.

    it("renders the subtitle only when one is given", () => {
        const { unmount } = open({ subtitle: "Conta por conta" });
        expect(screen.getByText("Conta por conta")).toBeInTheDocument();
        unmount();

        open();
        expect(screen.queryByText("Conta por conta")).not.toBeInTheDocument();
    });

    // Conteúdo e footer aplicavam o inset, e um sheet com footer subia a barra de ações
    // duas vezes a altura do home indicator.
    it("pads the bottom safe-area inset once: on the footer when there is one, else on the content", () => {
        // O jsdom descarta valores env() do estilo computado, então lê as regras emitidas.
        const rulesOf = (el: HTMLElement) => {
            const css = [...document.querySelectorAll("style")].map((s) => s.textContent).join("");
            return el.className.split(" ").map((c) => css.match(new RegExp(`\\.${c}\\{[^}]*\\}`))?.[0] ?? "").join("");
        };
        const bottomInset = /padding-bottom:[^;]*env\(safe-area-inset-bottom\)/;
        const { unmount } = open({ footer: <button>Calcular</button> });
        expect(rulesOf(screen.getByText("Calcular").parentElement as HTMLElement)).toMatch(bottomInset);
        expect(rulesOf(screen.getByRole("dialog"))).not.toMatch(bottomInset);
        unmount();

        open();
        expect(rulesOf(screen.getByRole("dialog"))).toMatch(bottomInset);
    });

    it("renders no footer band when the sheet has no footer action", () => {
        open();
        expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    });

    it("keeps a hidden title as the sheet's name for screen readers", () => {
        open({ titleHidden: true, fitContent: true });

        expect(screen.getByRole("dialog", { name: "Como calculamos" })).toBeInTheDocument();
        expect(screen.getByText("Como calculamos")).toHaveStyle({ position: "absolute" });
    });

    it("becomes a dialog with a close button on a wide window", () => {
        stubWideWindow();
        open();

        expect(screen.getByRole("button", { name: /fechar|close/i })).toBeInTheDocument();
    });

    // Com o diálogo mais largo que a coluna, título e fechar flutuavam longe das bordas.
    it("is as wide as its content column on a wide window, so the header reaches both edges", () => {
        stubWideWindow();
        open({ contentMaxW: "640px" });

        const css = [...document.querySelectorAll("style")].map((s) => s.textContent).join("");
        const rules = screen.getByRole("dialog").className.split(" ")
            .map((c) => css.match(new RegExp(`\\.${c}\\{[^}]*\\}`))?.[0] ?? "").join("");
        expect(rules).toContain("min(640px, 92vw)");
    });
});
