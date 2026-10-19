package negotiation

import (
	"bytes"
	"strings"
	"testing"
)

func TestWriteCSV_BOMSemicolonAndCRLF(t *testing.T) {
	var buf bytes.Buffer
	if err := writeCSV(&buf, []string{"a", "b"}, [][]string{{"1", "2"}}); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got, want := buf.String(), "\xEF\xBB\xBFa;b\r\n1;2\r\n"; got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func TestWriteCSV_QuotesSeparatorsQuotesAndNewlines(t *testing.T) {
	var buf bytes.Buffer
	err := writeCSV(&buf, []string{"x"}, [][]string{{"a;b"}, {`say "hi"`}, {"two\nlines"}})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	out := strings.TrimPrefix(buf.String(), "\xEF\xBB\xBF")
	for _, want := range []string{"\"a;b\"\r\n", "\"say \"\"hi\"\"\"\r\n", "\"two\r\nlines\"\r\n"} {
		if !strings.Contains(out, want) {
			t.Fatalf("output %q is missing %q", out, want)
		}
	}
}

func TestCSVText_DefusesFormulas(t *testing.T) {
	for in, want := range map[string]string{
		"=1+1":          "'=1+1",
		"+SUM(A1)":      "'+SUM(A1)",
		"-2+3":          "'-2+3",
		"@cmd":          "'@cmd",
		"\tTabbed":      "'\tTabbed",
		"\rReturn":      "'\rReturn",
		"Fulano":        "Fulano",
		"a=b":           "a=b",
		"":              "",
		"João da Silva": "João da Silva",
	} {
		if got := csvText(in); got != want {
			t.Errorf("csvText(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestCSVNumber_UsesADecimalComma(t *testing.T) {
	for in, want := range map[float64]string{
		3750:    "3750",
		12.5:    "12,5",
		9000.55: "9000,55",
		0:       "0",
	} {
		if got := csvNumber(in); got != want {
			t.Errorf("csvNumber(%v) = %q, want %q", in, got, want)
		}
	}
}
