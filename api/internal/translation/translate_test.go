package translation

import (
	"context"
	"errors"
	"testing"
)

type fakeTranslator struct {
	detected Lang
	out      map[Lang]string
	err      error
	calls    []Lang
}

func (f *fakeTranslator) Translate(ctx context.Context, text string, target Lang) (string, Lang, error) {
	f.calls = append(f.calls, target)
	if f.err != nil {
		return "", "", f.err
	}
	return f.out[target], f.detected, nil
}

func TestLocalizeKeepsPortugueseSourceVerbatim(t *testing.T) {
	f := &fakeTranslator{detected: LangPT, out: map[Lang]string{LangEN: "Bunch grass", LangES: "Pasto en macolla"}}

	got, err := Localize(context.Background(), f, "Touceira")
	if err != nil {
		t.Fatalf("Localize: %v", err)
	}
	if got.PT != "Touceira" {
		t.Errorf("PT = %q, want the input verbatim", got.PT)
	}
	if got.EN != "Bunch grass" || got.ES != "Pasto en macolla" {
		t.Errorf("EN/ES = %q/%q, want the translated values", got.EN, got.ES)
	}
	if got.SourceLang != LangPT {
		t.Errorf("SourceLang = %q, want pt", got.SourceLang)
	}
}

func TestLocalizeKeepsSpanishSourceVerbatim(t *testing.T) {
	f := &fakeTranslator{detected: LangES, out: map[Lang]string{LangPT: "Touceira", LangEN: "Bunch grass"}}

	got, err := Localize(context.Background(), f, "Pasto en macolla")
	if err != nil {
		t.Fatalf("Localize: %v", err)
	}
	if got.ES != "Pasto en macolla" {
		t.Errorf("ES = %q, want the input verbatim", got.ES)
	}
	if got.SourceLang != LangES {
		t.Errorf("SourceLang = %q, want es", got.SourceLang)
	}
}

func TestLocalizeKeepsEnglishSourceVerbatim(t *testing.T) {
	// The fake's LangEN entry is a deliberately different string from the
	// input — Localize's first call is EN->EN when the source is English,
	// and that echoed result must be discarded in favor of the staff
	// member's own words. If the discard guard regressed, got.EN would end
	// up as "Bunch grass (echo)" instead of the verbatim input.
	f := &fakeTranslator{detected: LangEN, out: map[Lang]string{LangEN: "Bunch grass (echo)", LangPT: "Touceira", LangES: "Pasto en macolla"}}

	got, err := Localize(context.Background(), f, "Bunch grass")
	if err != nil {
		t.Fatalf("Localize: %v", err)
	}
	if got.EN != "Bunch grass" {
		t.Errorf("EN = %q, want the input verbatim, not the EN->EN echo", got.EN)
	}
	if got.PT != "Touceira" || got.ES != "Pasto en macolla" {
		t.Errorf("PT/ES = %q/%q, want the translated values", got.PT, got.ES)
	}
	if got.SourceLang != LangEN {
		t.Errorf("SourceLang = %q, want en", got.SourceLang)
	}
}

func TestLocalizeStoresUnsupportedSourceUnderPT(t *testing.T) {
	// DeepL detected a language this app has no column for (e.g. French).
	f := &fakeTranslator{detected: Lang("fr"), out: map[Lang]string{LangPT: "Touceira", LangEN: "Bunch grass", LangES: "Pasto en macolla"}}

	got, err := Localize(context.Background(), f, "Touffe")
	if err != nil {
		t.Fatalf("Localize: %v", err)
	}
	if got.PT != "Touffe" {
		t.Errorf("PT = %q, want the raw input parked in the pt slot", got.PT)
	}
	if got.EN != "Bunch grass" || got.ES != "Pasto en macolla" {
		t.Errorf("EN/ES = %q/%q, want real translations even for an unsupported source", got.EN, got.ES)
	}
	if got.SourceLang != LangPT {
		t.Errorf("SourceLang = %q, want pt by convention", got.SourceLang)
	}
}

func TestLocalizeFailsWhenTranslationFails(t *testing.T) {
	f := &fakeTranslator{err: errors.New("deepl down")}

	if _, err := Localize(context.Background(), f, "Touceira"); err == nil {
		t.Fatal("Localize succeeded, want an error — a failed translation must abort the save")
	}
}

func TestLocalizeSkipsCallsForEmptyText(t *testing.T) {
	f := &fakeTranslator{}

	got, err := Localize(context.Background(), f, "")
	if err != nil {
		t.Fatalf("Localize: %v", err)
	}
	if len(f.calls) != 0 {
		t.Errorf("made %d translate calls for empty text, want 0", len(f.calls))
	}
	if got.PT != "" || got.EN != "" || got.ES != "" {
		t.Errorf("got %+v, want all-empty", got)
	}
}
