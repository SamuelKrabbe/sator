package helpers

import (
	"net/url"
	"testing"
)

func TestClearableFormValue(t *testing.T) {
	form := url.Values{"website_url": {""}, "description": {"Sementes"}}

	if got := ClearableFormValue(form, "website_url"); got == nil || *got != "" {
		t.Fatalf("an empty field must come back as a clear, got %v", got)
	}
	if got := ClearableFormValue(form, "description"); got == nil || *got != "Sementes" {
		t.Fatalf("expected the sent value, got %v", got)
	}
	if got := ClearableFormValue(form, "metadata"); got != nil {
		t.Fatalf("an absent field must leave the column alone, got %q", *got)
	}
}
