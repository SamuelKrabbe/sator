import { describe, it, expect, vi } from "vitest";
import { render, screen, userEvent } from "@/test/utils";
import { ErrorState } from "./ErrorState";

describe("ErrorState", () => {
    it("renders the message and a retry action", async () => {
        const onRetry = vi.fn();
        render(<ErrorState message="Não foi possível carregar." onRetry={onRetry} />);
        expect(screen.getByText("Não foi possível carregar.")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button"));
        expect(onRetry).toHaveBeenCalledOnce();
    });

    it("renders no action when retry is not possible", () => {
        render(<ErrorState message="Não foi possível carregar." />);
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("carries a default title so the message can stay a next-step line", () => {
        render(<ErrorState message="Tente novamente em instantes." />);
        expect(screen.getByText("Tente novamente em instantes.")).toBeInTheDocument();
        expect(screen.getByText("Algo deu errado")).toBeInTheDocument();
    });

    it("lets the caller replace the default title", () => {
        render(<ErrorState message="Tente novamente em instantes." title="Sem conexão" />);
        expect(screen.getByText("Sem conexão")).toBeInTheDocument();
        expect(screen.queryByText("Algo deu errado")).not.toBeInTheDocument();
    });
});
