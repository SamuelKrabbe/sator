package cultivar

import (
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

// A row holding only ranges or a growth cycle used to map to details:null, so the
// admin POSTed a create that hit UNIQUE(cultivar_id).
func TestFromWithDetailsRow_PresenceFollowsTheDetailsRowID(t *testing.T) {
	id := uuid.New()
	lower := pgtype.Numeric{}
	_ = lower.Scan("8")
	rng := pgtype.Range[pgtype.Numeric]{Lower: lower, Upper: lower, LowerType: pgtype.Inclusive, UpperType: pgtype.Inclusive, Valid: true}

	get := FromWithDetailsRow(sqlc.GetCultivarWithDetailsByIDRow{DetailsID: &id, CrudeProteinPct: rng})
	if get.Details == nil || get.Details.ID != id {
		t.Errorf("get: Details = %+v, want one carrying id %s", get.Details, id)
	}
	list := FromListWithDetailsRow(sqlc.ListCultivarsWithDetailsRow{DetailsID: &id, CrudeProteinPct: rng})
	if list.Details == nil || list.Details.ID != id {
		t.Errorf("list: Details = %+v, want one carrying id %s", list.Details, id)
	}

	if FromWithDetailsRow(sqlc.GetCultivarWithDetailsByIDRow{}).Details != nil {
		t.Error("get: a cultivar with no details row must map to nil")
	}
	if FromListWithDetailsRow(sqlc.ListCultivarsWithDetailsRow{}).Details != nil {
		t.Error("list: a cultivar with no details row must map to nil")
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
		SourceTitle: strp("  Pasto Certo 4.0 "),
		SourceURL:   strp(""),
	}, uuid.New(), uuid.New())
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Uses) != 2 || got.Uses[0] != "feno" || got.Uses[1] != "pastejo" {
		t.Errorf("Uses = %v, want [feno pastejo]: trimmed, deduplicated, blanks dropped", got.Uses)
	}
	if got.Propagation != nil || got.SourceURL != nil {
		t.Errorf("a blank string must clear, got %v %v", got.Propagation, got.SourceURL)
	}
	if got.SourceTitle == nil || *got.SourceTitle != "Pasto Certo 4.0" {
		t.Errorf("SourceTitle = %v, want trimmed", got.SourceTitle)
	}
}

func TestFromDetailsRequest_SourceCheckedOn(t *testing.T) {
	got, err := FromDetailsRequest(&CultivarDetailsRequest{SourceCheckedOn: strp("2026-10-19")}, uuid.New(), uuid.New())
	if err != nil || got.SourceCheckedOn == nil || !got.SourceCheckedOn.Equal(time.Date(2026, 10, 19, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("got %v, %v; want 2026-10-19", got.SourceCheckedOn, err)
	}
	for _, bad := range []string{"19/10/2026", "2026-13-01", "2026-10-19T00:00:00Z"} {
		if _, err := FromDetailsRequest(&CultivarDetailsRequest{SourceCheckedOn: strp(bad)}, uuid.New(), uuid.New()); !errors.Is(err, myerrors.ErrInvalidDate) {
			t.Errorf("%q: err = %v, want ErrInvalidDate", bad, err)
		}
	}
}

// uses is NOT NULL: an omitted list must reach the insert as empty, not NULL.
func TestDetailsParams_AbsentUsesIsEmptyNotNull(t *testing.T) {
	if got := ToDetailsCreateParams(CultivarDetailsModel{}).Uses; got == nil || len(got) != 0 {
		t.Errorf("create Uses = %#v, want an empty non-nil slice", got)
	}
	if got := ToDetailsUpdateParams(CultivarDetailsModel{}).Uses; got == nil || len(got) != 0 {
		t.Errorf("update Uses = %#v, want an empty non-nil slice", got)
	}
}

// Frontends read uses without a null check, and the date as the admin form sends it.
func TestToDetailsResponse_UsesNeverNullAndDateOnly(t *testing.T) {
	day := time.Date(2026, 10, 19, 0, 0, 0, 0, time.UTC)
	resp := ToDetailsResponse(CultivarDetailsModel{SourceCheckedOn: &day})
	raw, err := json.Marshal(resp)
	if err != nil {
		t.Fatal(err)
	}
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	if uses, ok := out["uses"].([]any); !ok || len(uses) != 0 {
		t.Errorf("uses = %#v, want []", out["uses"])
	}
	if out["source_checked_on"] != "2026-10-19" {
		t.Errorf("source_checked_on = %#v, want 2026-10-19", out["source_checked_on"])
	}
}

func TestDetailsDateRoundTrip(t *testing.T) {
	day := time.Date(2026, 10, 19, 0, 0, 0, 0, time.UTC)
	if got := dateToModel(dateToDB(&day)); got == nil || !got.Equal(day) {
		t.Fatalf("got %v, want %v", got, day)
	}
	if dateToDB(nil).Valid || dateToModel(pgtype.Date{}) != nil {
		t.Fatal("nil must stay nil both ways")
	}
}

func f64p(v float64) *float64 { return &v }

// pgtype reads "NaN" and "Infinity" as numerics, and NaN passes every bound check.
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
