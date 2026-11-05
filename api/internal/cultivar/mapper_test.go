package cultivar

import (
	"encoding/json"
	"errors"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

// Uma linha só com faixas ou ciclo virava details:null, e o admin mandava um POST de
// criação que batia em UNIQUE(cultivar_id).
func TestFromWithDetailsRow_PresenceFollowsTheDetailsRowID(t *testing.T) {
	id := uuid.New()
	lower := pgtype.Numeric{}
	_ = lower.Scan("8")
	rng := pgtype.Range[pgtype.Numeric]{Lower: lower, Upper: lower, LowerType: pgtype.Inclusive, UpperType: pgtype.Inclusive, Valid: true}

	get, err := FromWithDetailsRow(sqlc.GetCultivarWithDetailsByIDRow{DetailsID: &id, CrudeProteinPct: rng})
	if err != nil || get.Details == nil || get.Details.ID != id {
		t.Errorf("get: Details = %+v, %v; want one carrying id %s", get.Details, err, id)
	}
	list, err := FromListWithDetailsRow(sqlc.ListCultivarsWithDetailsRow{DetailsID: &id, CrudeProteinPct: rng})
	if err != nil || list.Details == nil || list.Details.ID != id {
		t.Errorf("list: Details = %+v, %v; want one carrying id %s", list.Details, err, id)
	}

	if got, err := FromWithDetailsRow(sqlc.GetCultivarWithDetailsByIDRow{}); err != nil || got.Details != nil {
		t.Errorf("get: a cultivar with no details row must map to nil, got %+v, %v", got.Details, err)
	}
	if got, err := FromListWithDetailsRow(sqlc.ListCultivarsWithDetailsRow{}); err != nil || got.Details != nil {
		t.Errorf("list: a cultivar with no details row must map to nil, got %+v, %v", got.Details, err)
	}
}

func TestFromDetailsRequest_RejectsNonIntegerScales(t *testing.T) {
	cases := map[string]CultivarDetailsRequest{
		"decimal":  {FertilityRequirement: f64p(3.2)},
		"overflow": {ShadeTolerance: f64p(1e12)},
	}
	for name, req := range cases {
		t.Run(name, func(t *testing.T) {
			_, err := FromDetailsRequest(&req, uuid.New(), uuid.New())
			if !errors.Is(err, myerrors.ErrIntegerRequired) {
				t.Fatalf("err = %v, want ErrIntegerRequired", err)
			}
		})
	}
}

func TestFromDetailsRequest_ScaleBounds(t *testing.T) {
	for _, v := range []float64{0, 6, -1} {
		_, err := FromDetailsRequest(&CultivarDetailsRequest{IntercroppingEase: f64p(v)}, uuid.New(), uuid.New())
		if !errors.Is(err, myerrors.ErrScaleOutOfRange) {
			t.Fatalf("%v: err = %v, want ErrScaleOutOfRange", v, err)
		}
	}
	for _, v := range []float64{ScaleMin, ScaleMax} {
		got, err := FromDetailsRequest(&CultivarDetailsRequest{IntercroppingEase: f64p(v)}, uuid.New(), uuid.New())
		if err != nil || got.IntercroppingEase == nil || float64(*got.IntercroppingEase) != v {
			t.Fatalf("%v: got %v, %v; want it carried", v, got.IntercroppingEase, err)
		}
	}
}

func TestFromDetailsRequest_NormalisesTextAndUses(t *testing.T) {
	got, err := FromDetailsRequest(&CultivarDetailsRequest{
		Uses:        []string{" feno ", "pastejo", "feno", ""},
		Propagation: strp("  "),
		Sources:     []DetailsSourceRequest{{Type: strp(" embrapa "), Title: strp("  Pasto Certo 4.0 "), URL: strp("")}},
	}, uuid.New(), uuid.New())
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Uses) != 2 || got.Uses[0] != "feno" || got.Uses[1] != "pastejo" {
		t.Errorf("Uses = %v, want [feno pastejo]: trimmed, deduplicated, blanks dropped", got.Uses)
	}
	src := got.Sources[0]
	if got.Propagation != nil || src.URL != nil {
		t.Errorf("a blank string must clear, got %v %v", got.Propagation, src.URL)
	}
	if src.Type != "embrapa" || src.Title == nil || *src.Title != "Pasto Certo 4.0" {
		t.Errorf("source = %+v, want type and title trimmed", src)
	}
}

func TestFromDetailsRequest_SourceCheckedOn(t *testing.T) {
	got, err := FromDetailsRequest(&CultivarDetailsRequest{Sources: []DetailsSourceRequest{{Type: strp("other"), CheckedOn: strp(" 2026-10-19 ")}}}, uuid.New(), uuid.New())
	if err != nil || got.Sources[0].CheckedOn == nil || *got.Sources[0].CheckedOn != "2026-10-19" {
		t.Fatalf("got %+v, %v; want 2026-10-19", got.Sources, err)
	}
	for _, bad := range []string{"19/10/2026", "2026-13-01", "2026-10-19T00:00:00Z"} {
		req := &CultivarDetailsRequest{Sources: []DetailsSourceRequest{{Type: strp("other"), CheckedOn: strp(bad)}}}
		if _, err := FromDetailsRequest(req, uuid.New(), uuid.New()); !errors.Is(err, myerrors.ErrInvalidDate) {
			t.Errorf("%q: err = %v, want ErrInvalidDate", bad, err)
		}
	}
}

// A ordem é a precedência pela qual o app cita, então tem de sobreviver ao armazenamento.
func TestSources_RoundTripThroughStorageInOrder(t *testing.T) {
	in := []DetailsSource{{Type: "embrapa", Title: strp("CT 06-2022"), CheckedOn: strp("2026-10-19")}, {Type: "other", URL: strp("https://iz.sp.gov.br/")}}
	raw, err := sourcesForDB(in)
	if err != nil {
		t.Fatal(err)
	}
	out, err := sourcesFromDB(raw)
	if err != nil || len(out) != 2 || out[0].Type != "embrapa" || *out[0].CheckedOn != "2026-10-19" || out[1].Type != "other" || *out[1].URL != "https://iz.sp.gov.br/" {
		t.Fatalf("got %+v, %v; want the input back in order", out, err)
	}
	if raw, _ := sourcesForDB(nil); string(raw) != "[]" {
		t.Errorf("nil sources stored as %s, want [] for the NOT NULL column", raw)
	}
	if _, err := sourcesFromDB([]byte(`{"type":"embrapa"}`)); err == nil {
		t.Error("a stored object must fail loudly, not read as no sources")
	}
}

// uses é NOT NULL: lista omitida chega ao insert vazia, não NULL.
func TestDetailsParams_AbsentUsesIsEmptyNotNull(t *testing.T) {
	if got, err := ToDetailsCreateParams(CultivarDetailsModel{}); err != nil || got.Uses == nil || len(got.Uses) != 0 {
		t.Errorf("create Uses = %#v, %v; want an empty non-nil slice", got.Uses, err)
	}
	if got, err := ToDetailsUpdateParams(CultivarDetailsModel{}); err != nil || got.Uses == nil || len(got.Uses) != 0 {
		t.Errorf("update Uses = %#v, %v; want an empty non-nil slice", got.Uses, err)
	}
}

// Os frontends leem uses e sources sem checar null, e os campos ausentes de uma fonte
// como nulls explícitos.
func TestToDetailsResponse_ListsNeverNull(t *testing.T) {
	for _, m := range []CultivarDetailsModel{{}, {Sources: []DetailsSource{{Type: "embrapa"}}}} {
		raw, err := json.Marshal(ToDetailsResponse(m))
		if err != nil {
			t.Fatal(err)
		}
		var out map[string]any
		if err := json.Unmarshal(raw, &out); err != nil {
			t.Fatal(err)
		}
		if uses, ok := out["uses"].([]any); !ok || len(uses) != 0 {
			t.Errorf("uses = %#v, want []", out["uses"])
		}
		sources, ok := out["sources"].([]any)
		if !ok || len(sources) != len(m.Sources) {
			t.Fatalf("sources = %#v, want %d entries", out["sources"], len(m.Sources))
		}
		if len(sources) == 1 {
			if src := sources[0].(map[string]any); src["type"] != "embrapa" || src["checked_on"] != nil || !hasKey(src, "checked_on") {
				t.Errorf("source = %#v, want type and an explicit null checked_on", src)
			}
		}
	}
}

func hasKey(m map[string]any, k string) bool { _, ok := m[k]; return ok }

func f64p(v float64) *float64 { return &v }

// pgtype lê "NaN" e "Infinity" como numéricos, e NaN passa por toda checagem de limite.
func TestFromDetailsRequest_RejectsNonFiniteRanges(t *testing.T) {
	for _, raw := range []string{"NaN", "Infinity", "-Infinity"} {
		t.Run(raw, func(t *testing.T) {
			req := CultivarDetailsRequest{CrudeProteinPct: &NumericRangeRequest{Lower: strp(raw)}}
			if _, err := FromDetailsRequest(&req, uuid.New(), uuid.New()); err == nil {
				t.Fatalf("%s accepted as a range bound", raw)
			}
		})
	}
}
