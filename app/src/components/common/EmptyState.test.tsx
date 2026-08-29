import { describe, it, expect, vi } from "vitest";
import { MdOutlineInbox } from "react-icons/md";
import { render, screen, userEvent } from "@/test/utils";
import { EmptyState } from "./EmptyState";

describe("EmptyState", () => {
    it("renders the title and the next-step line", () => {
        render(
            <EmptyState
                icon={MdOutlineInbox}
                title="Nada aqui"
                description="Adicione o primeiro registro."
            />,
        );
        expect(screen.getByText("Nada aqui")).toBeInTheDocument();
        expect(screen.getByText("Adicione o primeiro registro.")).toBeInTheDocument();
    });

    it("renders no button when there is no action", () => {
        render(<EmptyState icon={MdOutlineInbox} title="Nada aqui" />);
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("renders exactly one action and calls it", async () => {
        const onClick = vi.fn();
        render(
            <EmptyState
                icon={MdOutlineInbox}
                title="Nada aqui"
                action={{ label: "Adicionar", onClick }}
            />,
        );
        const buttons = screen.getAllByRole("button");
        expect(buttons).toHaveLength(1);
        await userEvent.click(buttons[0]);
        expect(onClick).toHaveBeenCalledOnce();
    });

    it("hides the icon from assistive tech", () => {
        const { container } = render(<EmptyState icon={MdOutlineInbox} title="Nada aqui" />);
        expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    });
});
