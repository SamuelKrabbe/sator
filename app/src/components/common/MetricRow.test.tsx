import { describe, it, expect } from "vitest";
import { render, screen } from "@/test/utils";
import { MetricRow } from "./MetricRow";

describe("MetricRow", () => {
    it("renders the key and the value", () => {
        render(<MetricRow label="Sementes puras viáveis" value="82,5" unit="%" />);
        expect(screen.getByText("Sementes puras viáveis")).toBeInTheDocument();
        expect(screen.getByText(/82,5/)).toBeInTheDocument();
        expect(screen.getByText(/%/)).toBeInTheDocument();
    });

    it("renders digits in tabular figures so columns do not shift", () => {
        render(<MetricRow label="SPV" value="82,5" />);
        expect(screen.getByText(/82,5/)).toHaveStyle({ fontVariantNumeric: "tabular-nums" });
    });

    it("marks the emphasised row without relying on colour alone", () => {
        render(<MetricRow label="SPV" value="82,5" emphasis />);
        const value = screen.getByText(/82,5/);
        expect(value).toHaveAttribute("data-emphasis", "true");
    });

    it("leaves an unemphasised row unmarked", () => {
        render(<MetricRow label="SPV" value="82,5" />);
        expect(screen.getByText(/82,5/)).not.toHaveAttribute("data-emphasis");
    });
});
