package emailtext

import "testing"

func TestInvite_DefaultsToPortugueseOnUnknownLang(t *testing.T) {
	for _, lang := range []string{"", "fr", "xx"} {
		got := Invite(lang)
		want := Invite("pt")
		if got != want {
			t.Fatalf("Invite(%q): expected pt fallback %+v, got %+v", lang, want, got)
		}
	}
}

func TestInvite_AllThreeLanguagesAreDistinctAndNonEmpty(t *testing.T) {
	seen := map[string]bool{}
	for _, lang := range []string{"pt", "en", "es"} {
		text := Invite(lang)
		if text.Subject == "" || text.Heading == "" || text.Body == "" || text.ButtonLabel == "" || text.Footer == "" {
			t.Fatalf("Invite(%q): expected all fields non-empty, got %+v", lang, text)
		}
		if seen[text.Heading] {
			t.Fatalf("Invite(%q): heading %q duplicates another language's heading", lang, text.Heading)
		}
		seen[text.Heading] = true
	}
}

func TestPasswordReset_DefaultsToPortugueseOnUnknownLang(t *testing.T) {
	for _, lang := range []string{"", "fr", "xx"} {
		got := PasswordReset(lang)
		want := PasswordReset("pt")
		if got != want {
			t.Fatalf("PasswordReset(%q): expected pt fallback %+v, got %+v", lang, want, got)
		}
	}
}

func TestPasswordReset_AllThreeLanguagesAreDistinctAndNonEmpty(t *testing.T) {
	seen := map[string]bool{}
	for _, lang := range []string{"pt", "en", "es"} {
		text := PasswordReset(lang)
		if text.Subject == "" || text.Heading == "" || text.Body == "" || text.ButtonLabel == "" || text.Footer == "" {
			t.Fatalf("PasswordReset(%q): expected all fields non-empty, got %+v", lang, text)
		}
		if seen[text.Heading] {
			t.Fatalf("PasswordReset(%q): heading %q duplicates another language's heading", lang, text.Heading)
		}
		seen[text.Heading] = true
	}
}
