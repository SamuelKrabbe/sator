import { useState } from "react";
import { describe, it, expect } from "vitest";
import { render, screen, userEvent } from "@/test/utils";
import { SearchBar } from "./SearchBar";

function Harness() {
    const [value, setValue] = useState("");
    return <SearchBar value={value} onChange={setValue} placeholder="Buscar usuário..." />;
}

describe("SearchBar", () => {
    it("is a searchbox named by its placeholder", () => {
        render(<Harness />);
        expect(screen.getByRole("searchbox", { name: "Buscar usuário..." })).toBeInTheDocument();
    });

    it("clears through a labelled, keyboard-reachable button and refocuses the input", async () => {
        render(<Harness />);
        const input = screen.getByRole("searchbox", { name: "Buscar usuário..." });
        expect(screen.queryByRole("button", { name: "Limpar busca" })).not.toBeInTheDocument();
        await userEvent.type(input, "ana");
        await userEvent.tab();
        const clear = screen.getByRole("button", { name: "Limpar busca" });
        expect(clear).toHaveFocus();
        await userEvent.keyboard("{Enter}");
        expect(input).toHaveValue("");
        expect(input).toHaveFocus();
    });
});
