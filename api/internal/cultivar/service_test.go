package cultivar

import (
	"context"
	"errors"
	"strings"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/translation"
)

func int32p(v int32) *int32 { return &v }

func strp(v string) *string { return &v }

// fakeTranslator mirrors the shape of internal/translation's own test fake;
// it is duplicated rather than exported because a package's test helpers are
// not importable and exporting one would put test-only code in the shipped
// API surface.
type fakeTranslator struct {
	detected translation.Lang
	out      map[translation.Lang]string
	err      error
	calls    []translation.Lang
}

func (f *fakeTranslator) Translate(ctx context.Context, text string, target translation.Lang) (string, translation.Lang, error) {
	f.calls = append(f.calls, target)
	if f.err != nil {
		return "", "", f.err
	}
	return f.out[target], f.detected, nil
}

// CreateCultivar and UpdateCultivar both route through validateSpecies before
// touching the db, so it's tested directly rather than through the full
// transactional create/update path — this codebase has no fake pgx.Tx/DB
// harness, and building one just for this check would be new test
// infrastructure the rest of the package doesn't use.
func TestValidateSpecies(t *testing.T) {
	tests := []struct {
		name    string
		species *string
		wantErr error
	}{
		{"nil is absent, not validated", nil, nil},
		{"empty string is accepted as a clear request", strp(""), nil},
		{"a known binomial succeeds", strp("Urochloa brizantha"), nil},
		{"an unknown value is rejected", strp("Nonsense grass"), myerrors.ErrInvalidSpecies},
		{"a synonym is rejected, only the accepted binomial validates", strp("Brachiaria brizantha"), myerrors.ErrInvalidSpecies},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := validateSpecies(tt.species)
			if tt.wantErr == nil && err != nil {
				t.Fatalf("expected no error, got %v", err)
			}
			if tt.wantErr != nil && !errors.Is(err, tt.wantErr) {
				t.Fatalf("expected %v, got %v", tt.wantErr, err)
			}
		})
	}
}

// pgx sends a non-nil *string as the literal value, not SQL NULL, so the
// pointer validateSpecies hands back to its callers is what actually reaches
// sqlc.Create/UpdateCultivarParams.Species. This is the coverage that was
// missing: TestValidateSpecies above only checked the error, never the
// pointer, so an empty string flattening to nil (clearing the column) versus
// surviving as &"" (persisting a literal empty string, and on update,
// surviving UpdateCultivar's `COALESCE($5, species)` as a no-op instead of
// clearing) was untested and shipped wrong.
func TestValidateSpecies_NormalizesEmptyStringToNil(t *testing.T) {
	got, err := validateSpecies(strp(""))
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if got != nil {
		t.Fatalf("expected empty string to normalize to nil, got %q", *got)
	}
}

func TestValidateSpecies_NilStaysNil(t *testing.T) {
	got, err := validateSpecies(nil)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if got != nil {
		t.Fatalf("expected nil to stay nil, got %q", *got)
	}
}

func TestValidateSpecies_ValidBinomialPassesThroughUnchanged(t *testing.T) {
	species := strp("Urochloa brizantha")
	got, err := validateSpecies(species)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if got != species {
		t.Fatal("expected the same pointer to pass through for a valid, non-empty species")
	}
}

func TestValidateIndicator_Bounds(t *testing.T) {
	tests := []struct {
		name    string
		val     *int32
		wantErr bool
	}{
		{"nil is allowed (optional field)", nil, false},
		{"zero is the minimum", int32p(0), false},
		{"twenty is the maximum", int32p(20), false},
		{"mid-range value", int32p(10), false},
		{"negative one is below range", int32p(-1), true},
		{"twenty-one is above range", int32p(21), true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateIndicator(tt.val, "ind_soil_fertility")
			if tt.wantErr && err == nil {
				t.Fatal("expected an error, got nil")
			}
			if !tt.wantErr && err != nil {
				t.Fatalf("expected no error, got %v", err)
			}
			if tt.wantErr {
				if !errors.Is(err, myerrors.ErrIndicatorOutOfRange) {
					t.Fatalf("expected ErrIndicatorOutOfRange, got %v", err)
				}
				if !strings.Contains(err.Error(), "ind_soil_fertility") {
					t.Fatalf("expected error to name the offending field, got %q", err.Error())
				}
			}
		})
	}
}

func TestValidateAllIndicators_ReportsFirstOffendingField(t *testing.T) {
	m := CultivarDetailsModel{
		IndSoilFertility:       int32p(5),
		IndDigestibility:       int32p(30), // out of range
		IndPalatability:        int32p(5),
		IndDroughtTolerance:    int32p(5),
		IndColdTolerance:       int32p(5),
		IndSpittlebugTolerance: int32p(5),
	}

	err := validateAllIndicators(m)
	if err == nil {
		t.Fatal("expected an error, got nil")
	}
	if !strings.Contains(err.Error(), "ind_digestibility") {
		t.Fatalf("expected error to name ind_digestibility, got %q", err.Error())
	}
}

func TestValidateAllIndicators_AllValid(t *testing.T) {
	m := CultivarDetailsModel{
		IndSoilFertility:       int32p(0),
		IndDigestibility:       int32p(20),
		IndPalatability:        nil,
		IndDroughtTolerance:    int32p(10),
		IndColdTolerance:       nil,
		IndSpittlebugTolerance: int32p(15),
	}

	if err := validateAllIndicators(m); err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
}

// localizeDetails runs before s.db.Begin, so it is the only part of the
// details write path a unit test can reach: everything past Begin builds its
// querier with sqlc.New(tx) inside the method, and this codebase has no fake
// querier or pgx-tx harness. These cases assert the localization contract
// only — "no row was written" and "no event was broadcast" would need the
// integration harness against a real Postgres.
func TestLocalizeDetails_FillsEveryLocaleFromTheDetectedSource(t *testing.T) {
	f := &fakeTranslator{
		detected: translation.LangPT,
		out: map[translation.Lang]string{
			translation.LangEN: "Bunch grass",
			translation.LangES: "Pasto en macolla",
		},
	}

	m := CultivarDetailsModel{GrowthFormInput: strp("Touceira")}

	got, err := localizeDetails(context.Background(), f, m)
	if err != nil {
		t.Fatalf("localizeDetails: %v", err)
	}
	if got.GrowthForm == nil {
		t.Fatal("GrowthForm is nil, want a populated Localized")
	}
	if got.GrowthForm.PT != "Touceira" {
		t.Errorf("PT = %q, want the raw input verbatim", got.GrowthForm.PT)
	}
	if got.GrowthForm.EN != "Bunch grass" || got.GrowthForm.ES != "Pasto en macolla" {
		t.Errorf("EN/ES = %q/%q, want the translated values", got.GrowthForm.EN, got.GrowthForm.ES)
	}
	if got.GrowthForm.SourceLang != translation.LangPT {
		t.Errorf("SourceLang = %q, want pt", got.GrowthForm.SourceLang)
	}
	if got.Usage != nil {
		t.Errorf("Usage = %+v, want nil for an absent request field", got.Usage)
	}
}

func TestLocalizeDetails_LocalizesBothFields(t *testing.T) {
	f := &fakeTranslator{
		detected: translation.LangPT,
		out: map[translation.Lang]string{
			translation.LangEN: "en",
			translation.LangES: "es",
		},
	}

	m := CultivarDetailsModel{GrowthFormInput: strp("Touceira"), UsageInput: strp("Pastejo")}

	got, err := localizeDetails(context.Background(), f, m)
	if err != nil {
		t.Fatalf("localizeDetails: %v", err)
	}
	if got.Usage == nil {
		t.Fatal("Usage is nil, want a populated Localized")
	}
	if got.Usage.PT != "Pastejo" || got.Usage.EN != "en" || got.Usage.ES != "es" {
		t.Errorf("Usage = %+v, want the raw pt plus both translations", *got.Usage)
	}
}

func TestLocalizeDetails_TranslationFailureAbortsTheSave(t *testing.T) {
	f := &fakeTranslator{err: errors.New("deepl down")}

	m := CultivarDetailsModel{GrowthFormInput: strp("Touceira")}

	got, err := localizeDetails(context.Background(), f, m)
	if err == nil {
		t.Fatal("localizeDetails succeeded, want an error so the caller returns before s.db.Begin")
	}
	if !errors.Is(err, myerrors.ErrTranslationFailed) {
		t.Errorf("error %v does not wrap ErrTranslationFailed, so the handler would answer 500 instead of 502", err)
	}
	if got.GrowthForm != nil {
		t.Errorf("GrowthForm = %+v, want nil on failure — a partially localized model must never reach the params mapper", *got.GrowthForm)
	}
}

func TestLocalizeDetails_EmptyTextMakesNoTranslationCall(t *testing.T) {
	f := &fakeTranslator{}

	m := CultivarDetailsModel{GrowthFormInput: strp("")}

	got, err := localizeDetails(context.Background(), f, m)
	if err != nil {
		t.Fatalf("localizeDetails: %v", err)
	}
	if len(f.calls) != 0 {
		t.Errorf("made %d translate calls for empty text, want 0", len(f.calls))
	}
	if got.GrowthForm == nil {
		t.Fatal("GrowthForm is nil, want a non-nil all-empty Localized — an emptied field must reach the mapper as a clear, not as absent")
	}
	if got.GrowthForm.PT != "" || got.GrowthForm.EN != "" || got.GrowthForm.ES != "" {
		t.Errorf("GrowthForm = %+v, want every locale empty", *got.GrowthForm)
	}
	if got.GrowthForm.SourceLang != translation.LangPT {
		t.Errorf("SourceLang = %q, want pt — the column is NOT NULL with a CHECK, so an empty source lang would fail the write", got.GrowthForm.SourceLang)
	}
}

func TestLocalizeDetails_AbsentFieldMakesNoTranslationCallAndStaysNil(t *testing.T) {
	f := &fakeTranslator{}

	got, err := localizeDetails(context.Background(), f, CultivarDetailsModel{})
	if err != nil {
		t.Fatalf("localizeDetails: %v", err)
	}
	if len(f.calls) != 0 {
		t.Errorf("made %d translate calls for an absent field, want 0", len(f.calls))
	}
	if got.GrowthForm != nil || got.Usage != nil {
		t.Errorf("got %+v/%+v, want both nil so the update passes SQL NULL and leaves the columns unchanged", got.GrowthForm, got.Usage)
	}
}
