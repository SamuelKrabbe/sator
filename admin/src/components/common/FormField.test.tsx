import { describe, it, expect } from "vitest";
import { Input } from "@chakra-ui/react";
import { render, screen } from "@/test/utils";
import { FormField } from "./FormField";

describe("FormField", () => {
    it("associates the label with the control", () => {
        render(
            <FormField label="Peso">
                <Input />
            </FormField>,
        );
        expect(screen.getByLabelText("Peso")).toBeInTheDocument();
    });

    it("describes the control with its help text", () => {
        render(
            <FormField label="Peso" helpText="Em quilogramas">
                <Input />
            </FormField>,
        );
        const input = screen.getByLabelText("Peso");
        const describedBy = input.getAttribute("aria-describedby");
        expect(describedBy).toBeTruthy();
        expect(document.getElementById(describedBy!)).toHaveTextContent("Em quilogramas");
    });

    it("marks the control invalid and points at the error", () => {
        render(
            <FormField label="Peso" errorText="Campo obrigatório.">
                <Input />
            </FormField>,
        );
        const input = screen.getByLabelText("Peso");
        expect(input).toHaveAttribute("aria-invalid", "true");
        const describedBy = input.getAttribute("aria-describedby");
        expect(describedBy).toBeTruthy();
        expect(document.getElementById(describedBy!)).toHaveTextContent("Campo obrigatório.");
    });

    it("hides the help text once there is an error, so the control has one description", () => {
        render(
            <FormField label="Peso" helpText="Em quilogramas" errorText="Campo obrigatório.">
                <Input />
            </FormField>,
        );
        expect(screen.queryByText("Em quilogramas")).not.toBeInTheDocument();
        expect(screen.getByText("Campo obrigatório.")).toBeInTheDocument();
    });

    it("marks the control required", () => {
        render(
            <FormField label="Peso" required>
                <Input />
            </FormField>,
        );
        expect(screen.getByLabelText(/Peso/)).toBeRequired();
    });
});
