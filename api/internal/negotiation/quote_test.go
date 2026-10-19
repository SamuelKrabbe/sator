package negotiation

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"
)

var quoteSeller = uuid.MustParse("11111111-1111-1111-1111-111111111111")

func quoteReq(area *float64, form string) CreateNegotiationRequest {
	return CreateNegotiationRequest{
		ID: uuid.New(), Kind: kindCalculation, Delivery: deliveryCopied, Format: formatSummary,
		Currency: "BRL",
		Items: []CreateItemRequest{{
			Position: 0, CultivarName: "Braquiária", AreaHa: area,
			Calculation: json.RawMessage(`{"form":` + form + `,"result":{"spv":81.2}}`),
		}},
	}
}

func mustKey(t *testing.T, seller uuid.UUID, req CreateNegotiationRequest) string {
	t.Helper()
	k, err := quoteKey(seller, req)
	if err != nil {
		t.Fatalf("quoteKey: %v", err)
	}
	if len(k) != 64 {
		t.Fatalf("quoteKey = %q, want a hex sha256", k)
	}
	return k
}

func ptr(v float64) *float64 { return &v }

const baseForm = `{"purity":98,"germination":85}`

func TestQuoteKey_SummaryAndPDFOfTheSameQuoteMatch(t *testing.T) {
	summary := quoteReq(ptr(10), baseForm)
	pdf := quoteReq(ptr(10), baseForm)
	pdf.Format, pdf.Delivery = formatPDF, deliveryShared
	pdf.ClientName, pdf.FarmName = "João", "Boa Vista"
	pdf.Items[0].Calculation = json.RawMessage(`{"result":{"spv":81.2},"form":` + baseForm + `}`)
	if mustKey(t, quoteSeller, summary) != mustKey(t, quoteSeller, pdf) {
		t.Fatal("a summary and a PDF of the same quote got different keys")
	}
}

func TestQuoteKey_IgnoresKeyOrderInsideTheForm(t *testing.T) {
	a := mustKey(t, quoteSeller, quoteReq(nil, `{"purity":98,"germination":85}`))
	b := mustKey(t, quoteSeller, quoteReq(nil, `{ "germination": 85, "purity": 98 }`))
	if a != b {
		t.Fatal("key order inside the form changed the key")
	}
}

func TestQuoteKey_FallsBackToTheWholeCalculation(t *testing.T) {
	a := quoteReq(nil, baseForm)
	a.Items[0].Calculation = json.RawMessage(`{"x":1}`)
	b := quoteReq(nil, baseForm)
	b.Items[0].Calculation = json.RawMessage(`{"x":2}`)
	if mustKey(t, quoteSeller, a) == mustKey(t, quoteSeller, b) {
		t.Fatal("a calculation without form must key on its whole content")
	}
}

func TestQuoteKey_DiffersWhenTheQuoteDiffers(t *testing.T) {
	base := mustKey(t, quoteSeller, quoteReq(ptr(10), baseForm))
	cases := map[string]func() (uuid.UUID, CreateNegotiationRequest){
		"area":    func() (uuid.UUID, CreateNegotiationRequest) { return quoteSeller, quoteReq(ptr(12), baseForm) },
		"no area": func() (uuid.UUID, CreateNegotiationRequest) { return quoteSeller, quoteReq(nil, baseForm) },
		"form field": func() (uuid.UUID, CreateNegotiationRequest) {
			return quoteSeller, quoteReq(ptr(10), `{"purity":97,"germination":85}`)
		},
		"kind": func() (uuid.UUID, CreateNegotiationRequest) {
			r := quoteReq(ptr(10), baseForm)
			r.Kind = kindComparison
			return quoteSeller, r
		},
		"currency": func() (uuid.UUID, CreateNegotiationRequest) {
			r := quoteReq(ptr(10), baseForm)
			r.Currency = "USD"
			return quoteSeller, r
		},
		"partner brand": func() (uuid.UUID, CreateNegotiationRequest) {
			return uuid.MustParse("22222222-2222-2222-2222-222222222222"), quoteReq(ptr(10), baseForm)
		},
	}
	for name, mk := range cases {
		seller, req := mk()
		if mustKey(t, seller, req) == base {
			t.Errorf("changing %s kept the same key", name)
		}
	}
}
