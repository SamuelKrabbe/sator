package negotiation

import (
	"bytes"
	"strings"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func TestExportRecords_TranslatesCodesAndAlignsWithTheHeader(t *testing.T) {
	row := sqlc.ListNegotiationExportRowsRow{
		DeliveredAt: time.Date(2026, 10, 19, 15, 0, 0, 0, time.UTC),
		Kind:        "comparison", Delivery: "copied", Format: "summary", Currency: "BRL",
	}
	rec := exportRecords([]sqlc.ListNegotiationExportRowsRow{row})[0]
	if len(rec) != len(exportHeader) {
		t.Fatalf("a record has %d cells, the header %d", len(rec), len(exportHeader))
	}
	col := func(name string) string {
		for i, h := range exportHeader {
			if h == name {
				return rec[i]
			}
		}
		t.Fatalf("header %q missing", name)
		return ""
	}
	for name, want := range map[string]string{"Tipo": "Comparação", "Entrega": "Copiado", "Formato": "Resumo"} {
		if got := col(name); got != want {
			t.Errorf("%s = %q, want %q", name, got, want)
		}
	}
	if exportHeader[3] != "Formato" || exportHeader[2] != "Entrega" {
		t.Errorf("Formato must follow Entrega, header starts %v", exportHeader[:4])
	}
}

func TestLabelPT(t *testing.T) {
	for in, want := range map[string]string{
		"calculation": "Cálculo", "comparison": "Comparação",
		"shared": "Compartilhado", "downloaded": "Baixado", "copied": "Copiado",
		"pdf": "PDF", "summary": "Resumo",
		"other": "other", "": "",
	} {
		if got := labelPT(in); got != want {
			t.Errorf("labelPT(%q) = %q, want %q", in, got, want)
		}
	}
}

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
