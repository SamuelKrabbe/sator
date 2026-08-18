import { describe, it, expect } from "vitest";
import { IconButton } from "@chakra-ui/react";
import { render, screen } from "@/test/utils";
import { BottomSheet } from "./BottomSheet";

const open = (props: Partial<React.ComponentProps<typeof BottomSheet>> = {}) =>
    render(
        <BottomSheet open onOpenChange={() => {}} title="Como calculamos" {...props}>
            <p>conteúdo</p>
        </BottomSheet>,
    );

describe("BottomSheet", () => {
    it("carries no close button — the drag, the backdrop and Escape are the ways out", () => {
        open({ actions: <IconButton aria-label="Exportar imagem">i</IconButton> });

        expect(screen.queryByRole("button", { name: "Fechar" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Exportar imagem" })).toBeInTheDocument();
    });

    // The two remaining ways out — backdrop tap and Escape — are Ark's dismissable
    // layer, which jsdom does not drive. Both are asserted in Chromium instead.

    it("renders the subtitle only when one is given", () => {
        const { unmount } = open({ subtitle: "Conta por conta" });
        expect(screen.getByText("Conta por conta")).toBeInTheDocument();
        unmount();

        open();
        expect(screen.queryByText("Conta por conta")).not.toBeInTheDocument();
    });

    it("renders no footer band when the sheet has no footer action", () => {
        open();
        expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    });
});
