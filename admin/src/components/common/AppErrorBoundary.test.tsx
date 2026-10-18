import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, userEvent } from "@/test/utils";
import { AppErrorBoundary } from "./AppErrorBoundary";

function Broken(): never {
    throw new Error("Failed to fetch dynamically imported module");
}

describe("AppErrorBoundary", () => {
    let reload: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        reload = vi.fn();
        Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, reload } });
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("shows a way back instead of a blank screen when the tree throws", async () => {
        render(<AppErrorBoundary><Broken /></AppErrorBoundary>);

        expect(screen.getByText("Algo deu errado")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
        expect(reload).toHaveBeenCalledOnce();
    });

    it("renders its children untouched when nothing throws", () => {
        render(<AppErrorBoundary><p>Calculadora</p></AppErrorBoundary>);

        expect(screen.getByText("Calculadora")).toBeInTheDocument();
    });
});
