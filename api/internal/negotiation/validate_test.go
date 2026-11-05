package negotiation

import (
	"encoding/json"
	"errors"
	"math"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

var testNow = time.Date(2026, 10, 19, 15, 0, 0, 0, time.UTC)

func f64(v float64) *float64 { return &v }

func validItem(position int16) CreateItemRequest {
	return CreateItemRequest{
		Position:         position,
		CultivarName:     "Piatã",
		StandardRef:      "other",
		StandardName:     "Padrão",
		PlantationMethod: "throw",
		QuantityMode:     "area",
		AreaHa:           f64(12.5),
		VolumeKg:         3750,
		Value:            9000,
		Calculation:      json.RawMessage(`{"form":{},"result":{}}`),
	}
}

func validRequest() CreateNegotiationRequest {
	return CreateNegotiationRequest{
		ID:          uuid.New(),
		Kind:        "calculation",
		Delivery:    "shared",
		Format:      "pdf",
		Currency:    "BRL",
		ClientName:  "Fulano",
		FarmName:    "Fazenda Boa",
		DeliveredAt: testNow.Add(-time.Hour),
		Items:       []CreateItemRequest{validItem(0)},
	}
}

func validComparison() CreateNegotiationRequest {
	r := validRequest()
	r.Kind = "comparison"
	r.Items = []CreateItemRequest{validItem(0), validItem(1)}
	return r
}

func requireInvalid(t *testing.T, req CreateNegotiationRequest) {
	t.Helper()
	_, err := validateCreate(req, testNow)
	if !errors.Is(err, myerrors.ErrInvalidNegotiation) {
		t.Fatalf("expected ErrInvalidNegotiation, got %v", err)
	}
}

func TestValidateCreate_AcceptsValidRequests(t *testing.T) {
	for name, req := range map[string]CreateNegotiationRequest{
		"calculation": validRequest(),
		"comparison":  validComparison(),
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := validateCreate(req, testNow); err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
		})
	}
}

func TestValidateCreate_RejectsEnumsOutsideTheirSets(t *testing.T) {
	cases := map[string]func(*CreateNegotiationRequest){
		"kind":      func(r *CreateNegotiationRequest) { r.Kind = "sale" },
		"delivery":  func(r *CreateNegotiationRequest) { r.Delivery = "printed" },
		"format":    func(r *CreateNegotiationRequest) { r.Format = "image" },
		"no format": func(r *CreateNegotiationRequest) { r.Format = "" },
		"currency":  func(r *CreateNegotiationRequest) { r.Currency = "EUR" },
		"empty":     func(r *CreateNegotiationRequest) { r.Currency = "" },
	}
	for name, mutate := range cases {
		t.Run(name, func(t *testing.T) {
			r := validRequest()
			mutate(&r)
			requireInvalid(t, r)
		})
	}
}

func TestValidateCreate_DeliveryMustFitTheFormat(t *testing.T) {
	for _, tc := range []struct {
		format, delivery string
		ok               bool
	}{
		{"pdf", "shared", true},
		{"pdf", "downloaded", true},
		{"pdf", "copied", false},
		{"summary", "shared", true},
		{"summary", "copied", true},
		{"summary", "downloaded", false},
	} {
		t.Run(tc.format+"/"+tc.delivery, func(t *testing.T) {
			r := validRequest()
			r.Format, r.Delivery = tc.format, tc.delivery
			_, err := validateCreate(r, testNow)
			if tc.ok && err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if !tc.ok && !errors.Is(err, myerrors.ErrInvalidNegotiation) {
				t.Fatalf("expected ErrInvalidNegotiation, got %v", err)
			}
		})
	}
}

func TestValidateCreate_RequiresAnID(t *testing.T) {
	r := validRequest()
	r.ID = uuid.Nil
	requireInvalid(t, r)
}

func TestValidateCreate_ItemCountAndPositionsFollowTheKind(t *testing.T) {
	calcTwo := validRequest()
	calcTwo.Items = []CreateItemRequest{validItem(0), validItem(1)}

	calcNone := validRequest()
	calcNone.Items = nil

	calcPosOne := validRequest()
	calcPosOne.Items = []CreateItemRequest{validItem(1)}

	cmpOne := validComparison()
	cmpOne.Items = cmpOne.Items[:1]

	cmpDup := validComparison()
	cmpDup.Items = []CreateItemRequest{validItem(0), validItem(0)}

	cmpThree := validComparison()
	cmpThree.Items = append(cmpThree.Items, validItem(2))

	for name, r := range map[string]CreateNegotiationRequest{
		"calculation with two items":     calcTwo,
		"calculation with none":          calcNone,
		"calculation at position one":    calcPosOne,
		"comparison with one item":       cmpOne,
		"comparison with duplicate slot": cmpDup,
		"comparison with three items":    cmpThree,
	} {
		t.Run(name, func(t *testing.T) { requireInvalid(t, r) })
	}
}

func TestValidateCreate_ComparisonItemsComeBackInPositionOrder(t *testing.T) {
	r := validComparison()
	r.Items[0].Position, r.Items[1].Position = 1, 0
	r.Items[0].CultivarName, r.Items[1].CultivarName = "B", "A"

	got, err := validateCreate(r, testNow)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Items[0].CultivarName != "A" || got.Items[1].CultivarName != "B" {
		t.Fatalf("expected position order A then B, got %q then %q", got.Items[0].CultivarName, got.Items[1].CultivarName)
	}
}

func TestValidateCreate_NumbersMustBeFiniteNonNegativeAndBounded(t *testing.T) {
	cases := map[string]func(*CreateItemRequest){
		"negative area":   func(i *CreateItemRequest) { i.AreaHa = f64(-1) },
		"NaN area":        func(i *CreateItemRequest) { i.AreaHa = f64(math.NaN()) },
		"huge area":       func(i *CreateItemRequest) { i.AreaHa = f64(1_000_001) },
		"negative volume": func(i *CreateItemRequest) { i.VolumeKg = -0.5 },
		"infinite volume": func(i *CreateItemRequest) { i.VolumeKg = math.Inf(1) },
		"huge volume":     func(i *CreateItemRequest) { i.VolumeKg = 1e9 + 1 },
		"negative value":  func(i *CreateItemRequest) { i.Value = -1 },
		"NaN value":       func(i *CreateItemRequest) { i.Value = math.NaN() },
		"huge value":      func(i *CreateItemRequest) { i.Value = 1e12 + 1 },
	}
	for name, mutate := range cases {
		t.Run(name, func(t *testing.T) {
			r := validRequest()
			mutate(&r.Items[0])
			requireInvalid(t, r)
		})
	}
}

func TestValidateCreate_BoundsAreInclusive(t *testing.T) {
	r := validRequest()
	r.Items[0].AreaHa = f64(1_000_000)
	r.Items[0].VolumeKg = 1e9
	r.Items[0].Value = 1e12
	if _, err := validateCreate(r, testNow); err != nil {
		t.Fatalf("the documented upper bounds must be accepted: %v", err)
	}
}

func TestValidateCreate_NoAreaForcesVolumeAndValueToZero(t *testing.T) {
	r := validRequest()
	r.Items[0].AreaHa = nil
	r.Items[0].VolumeKg = 500
	r.Items[0].Value = 800

	got, err := validateCreate(r, testNow)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Items[0].AreaHa != nil || got.Items[0].VolumeKg != 0 || got.Items[0].Value != 0 {
		t.Fatalf("expected no area with 0 kg and 0 value, got %+v", got.Items[0])
	}
}

func TestValidateCreate_ZeroAreaCountsAsNoArea(t *testing.T) {
	r := validRequest()
	r.Items[0].AreaHa = f64(0)

	got, err := validateCreate(r, testNow)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Items[0].AreaHa != nil || got.Items[0].VolumeKg != 0 || got.Items[0].Value != 0 {
		t.Fatalf("a zero area must be stored as no area, got %+v", got.Items[0])
	}
}

func TestValidateCreate_NamesAreTrimmedAndCappedAtTwoHundredRunes(t *testing.T) {
	r := validRequest()
	r.ClientName = "  Fulano de Tal  "
	r.FarmName = "\tFazenda\n"
	got, err := validateCreate(r, testNow)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.ClientName != "Fulano de Tal" || got.FarmName != "Fazenda" {
		t.Fatalf("expected trimmed names, got %q and %q", got.ClientName, got.FarmName)
	}

	// 200 runas de dois bytes são 400 bytes: o limite conta runas, não bytes.
	r = validRequest()
	r.ClientName = strings.Repeat("ã", 200)
	if _, err := validateCreate(r, testNow); err != nil {
		t.Fatalf("200 runes must be accepted: %v", err)
	}

	// O app descarta um registro que a API rejeita, então uma razão social colada é cortada, nunca recusada.
	r = validRequest()
	r.ClientName = strings.Repeat("ã", 199) + " " + strings.Repeat("x", 50)
	r.FarmName = strings.Repeat("x", 201)
	r.Items[0].CultivarName = strings.Repeat("x", 201)
	r.Items[0].StandardName = strings.Repeat("x", 201)
	got, err = validateCreate(r, testNow)
	if err != nil {
		t.Fatalf("long names must be kept: %v", err)
	}
	if got.ClientName != strings.Repeat("ã", 199) {
		t.Fatalf("expected the client name cut to 200 runes and trimmed, got %q", got.ClientName)
	}
	for field, v := range map[string]string{"farm": got.FarmName, "cultivar": got.Items[0].CultivarName, "standard": got.Items[0].StandardName} {
		if utf8.RuneCountInString(v) != 200 {
			t.Fatalf("expected %s cut to 200 runes, got %d", field, utf8.RuneCountInString(v))
		}
	}
}

func TestValidateCreate_CultivarNameIsRequired(t *testing.T) {
	r := validRequest()
	r.Items[0].CultivarName = "   "
	requireInvalid(t, r)
}

func TestValidateCreate_CalculationMustBeAnObjectUnderSixteenKiB(t *testing.T) {
	r := validRequest()
	r.Items[0].Calculation = json.RawMessage(`{"pad":"` + strings.Repeat("x", 16*1024) + `"}`)
	requireInvalid(t, r)

	for name, raw := range map[string]string{
		"missing":    "",
		"not json":   "{oops",
		"an array":   `[1,2]`,
		"a null":     `null`,
		"a bare int": `7`,
	} {
		t.Run(name, func(t *testing.T) {
			r := validRequest()
			r.Items[0].Calculation = json.RawMessage(raw)
			requireInvalid(t, r)
		})
	}

	r = validRequest()
	r.Items[0].Calculation = json.RawMessage(`{"pad":"` + strings.Repeat("x", 16*1024-20) + `"}`)
	if _, err := validateCreate(r, testNow); err != nil {
		t.Fatalf("a calculation just under the cap must be accepted: %v", err)
	}
}

func TestValidateCreate_DeliveredAtIsClampedAtBothEnds(t *testing.T) {
	cases := map[string]struct {
		in   time.Time
		want time.Time
	}{
		"in the future":     {testNow.Add(3 * time.Hour), testNow},
		"inside the window": {testNow.Add(-48 * time.Hour), testNow.Add(-48 * time.Hour)},
		"exactly 30 days":   {testNow.Add(-30 * 24 * time.Hour), testNow.Add(-30 * 24 * time.Hour)},
		"older than 30":     {testNow.Add(-45 * 24 * time.Hour), testNow.Add(-30 * 24 * time.Hour)},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			r := validRequest()
			r.DeliveredAt = tc.in
			got, err := validateCreate(r, testNow)
			if err != nil {
				t.Fatalf("a wrong device clock must not lose the record: %v", err)
			}
			if !got.DeliveredAt.Equal(tc.want) {
				t.Fatalf("expected %v, got %v", tc.want, got.DeliveredAt)
			}
		})
	}
}

func TestValidateCreate_MissingDeliveredAtIsRejected(t *testing.T) {
	r := validRequest()
	r.DeliveredAt = time.Time{}
	requireInvalid(t, r)
}
