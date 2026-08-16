import { describe, expect, it } from "vitest";
import { sourceLanguageText, viewerLanguageText, type LocalizedText } from "./cultivars";

const text: LocalizedText = {
  pt: "Cespitoso",
  en: "Clump-forming",
  es: "Cespitoso",
  source_lang: "pt",
};

describe("viewerLanguageText", () => {
  it("renders the language the staff member picked, not a fixed locale", () => {
    expect(viewerLanguageText(text, "en")).toBe("Clump-forming");
    expect(viewerLanguageText(text, "es")).toBe("Cespitoso");
  });

  it("falls back to the source language when that locale is still empty", () => {
    expect(viewerLanguageText({ ...text, en: "" }, "en")).toBe("Cespitoso");
  });

  it("passes a pre-i18n bare string through", () => {
    expect(viewerLanguageText("Touceira", "en")).toBe("Touceira");
  });

  it("returns null for an absent value", () => {
    expect(viewerLanguageText(null, "pt")).toBeNull();
    expect(viewerLanguageText(undefined, "pt")).toBeNull();
  });
});

describe("sourceLanguageText", () => {
  it("keeps the edit form in the words that were typed", () => {
    expect(sourceLanguageText({ ...text, source_lang: "en" })).toBe("Clump-forming");
  });
});
