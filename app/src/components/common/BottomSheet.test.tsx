import { describe, it, expect, vi } from "vitest";
import { IconButton } from "@chakra-ui/react";
import { render, screen, userEvent } from "@/test/utils";
import { BottomSheet } from "./BottomSheet";

const open = (props: Partial<React.ComponentProps<typeof BottomSheet>> = {}) =>
    render(
        <BottomSheet open onOpenChange={() => {}} title="Como calculamos" {...props}>
            <p>conteúdo</p>
        </BottomSheet>,
    );

describe("BottomSheet", () => {
    it("gives every sheet a close button, so the drag gesture is never the only way out", async () => {
        const onOpenChange = vi.fn();
        open({ onOpenChange });

        await userEvent.click(screen.getByRole("button", { name: "Fechar" }));

        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("puts the sheet's own actions before the close button, in that order", () => {
        open({
            actions: <IconButton aria-label="Exportar imagem">i</IconButton>,
        });

        const labels = screen
            .getAllByRole("button")
            .map((button) => button.getAttribute("aria-label"));

        expect(labels.indexOf("Exportar imagem")).toBeLessThan(labels.indexOf("Fechar"));
    });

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
