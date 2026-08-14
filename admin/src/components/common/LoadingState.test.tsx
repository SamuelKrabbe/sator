import { describe, it, expect } from "vitest";
import { render, screen } from "@/test/utils";
import { LoadingState } from "./LoadingState";
import { density } from "@/theme/density";

describe("LoadingState", () => {
    it("renders one skeleton row per expected result", () => {
        const { container } = render(<LoadingState rows={4} />);
        expect(container.querySelectorAll('[data-testid="skeleton-row"]')).toHaveLength(4);
    });

    it("matches the app density row height by default", () => {
        const { container } = render(<LoadingState rows={1} />);
        const row = container.querySelector('[data-testid="skeleton-row"]') as HTMLElement;
        expect(row).toHaveStyle({ height: density.row });
    });

    it("renders one column block per requested width", () => {
        const { container } = render(<LoadingState rows={1} columns={["40%", "30%", "30%"]} />);
        const row = container.querySelector('[data-testid="skeleton-row"]') as HTMLElement;
        expect(row.children).toHaveLength(3);
    });

    it("lets a fr column actually take the free space", () => {
        // The row is a Flex, where a `1fr` width is meaningless CSS — the
        // column collapsed and the skeleton stopped matching the real row.
        const { container } = render(<LoadingState rows={1} columns={["36px", "1fr", "100px"]} />);
        const row = container.querySelector('[data-testid="skeleton-row"]') as HTMLElement;
        const [fixed, fluid] = Array.from(row.children) as HTMLElement[];
        expect(getComputedStyle(fixed).flexGrow).toBe("");
        expect(getComputedStyle(fluid).flexGrow).toBe("1");
        expect(getComputedStyle(fluid).width).not.toBe("1fr");
    });

    it("announces itself as busy", () => {
        render(<LoadingState rows={2} />);
        expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    });
});
