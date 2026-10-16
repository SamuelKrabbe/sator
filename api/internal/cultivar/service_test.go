package cultivar

import (
	"context"
	"errors"
	"strings"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/translation"
	"github.com/google/uuid"
)

func int32p(v int32) *int32 { return &v }

func strp(v string) *string { return &v }

// Duplicated from translation's own fake: test helpers are not importable, and
// exporting one would put test-only code in the shipped API.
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

// Tested directly: both writers route through it before touching the db, and there
// is no fake pgx.Tx harness in this codebase.
func TestValidateSpecies(t *testing.T) {
	tests := []struct {
		name    string
		species *string
		wantErr error
	}{
		{"nil is absent, not validated", nil, nil},
		{"empty string is accepted and kept as a clear request", strp(""), nil},
		{"a known binomial succeeds", strp("Urochloa brizantha"), nil},
		{"an unknown value is rejected", strp("Nonsense grass"), myerrors.ErrInvalidSpecies},
		{"a synonym is rejected, only the accepted binomial validates", strp("Brachiaria brizantha"), myerrors.ErrInvalidSpecies},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := validateSpecies(tt.species)
			if tt.wantErr == nil && tt.species != nil && (got == nil || *got != *tt.species) {
				t.Fatalf("expected the value to pass through unchanged, got %v", got)
			}
			if tt.wantErr == nil && err != nil {
				t.Fatalf("expected no error, got %v", err)
			}
			if tt.wantErr != nil && !errors.Is(err, tt.wantErr) {
				t.Fatalf("expected %v, got %v", tt.wantErr, err)
			}
		})
	}
}

// UpdateCultivar's NULLIF needs the "" to reach it; flattening here made a clear a no-op.
func TestValidateSpecies_KeepsEmptyStringSoUpdateCanClear(t *testing.T) {
	got, err := validateSpecies(strp(""))
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if got == nil || *got != "" {
		t.Fatalf("expected the empty string to pass through, got %v", got)
	}
}

// An insert stores a non-nil pointer literally, so create must flatten "".
func TestSpeciesForInsert_FlattensEmptyStringToNil(t *testing.T) {
	if got := speciesForInsert(strp("")); got != nil {
		t.Fatalf("expected nil, got %q", *got)
	}
	if got := speciesForInsert(strp("Urochloa brizantha")); got == nil || *got != "Urochloa brizantha" {
		t.Fatalf("expected a value to pass through, got %v", got)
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

// The only part of the details write path a unit test reaches; anything past Begin
// needs the integration harness. These assert localization only.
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

func TestValidateRanges(t *testing.T) {
	f := func(v float64) *float64 { return &v }
	tests := []struct {
		name string
		r    *NumRange
		bad  bool
	}{
		{"nil", nil, false},
		{"equal bounds", &NumRange{Lower: f(5), Upper: f(5)}, false},
		{"ordered", &NumRange{Lower: f(1), Upper: f(2)}, false},
		{"open upper", &NumRange{Lower: f(9)}, false},
		{"open lower", &NumRange{Upper: f(1)}, false},
		{"inverted", &NumRange{Lower: f(10), Upper: f(2)}, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateRanges(CultivarDetailsModel{HeightCm: tt.r})
			if tt.bad != errors.Is(err, myerrors.ErrRangeInverted) {
				t.Fatalf("err = %v, want inverted=%v", err, tt.bad)
			}
		})
	}
	if err := validateRanges(CultivarDetailsModel{ForageProductionTonMsHaYear: &NumRange{Lower: f(3), Upper: f(1)}}); !errors.Is(err, myerrors.ErrRangeInverted) {
		t.Fatalf("the last range must be checked too, got %v", err)
	}
}

func TestCreateCultivar_RejectsBlankName(t *testing.T) {
	s := NewCultivarService(nil, nil, nil, nil)

	_, err := s.CreateCultivar(context.Background(), "  ", false, nil, uuid.New())
	if !errors.Is(err, myerrors.ErrCultivarNameRequired) {
		t.Fatalf("expected ErrCultivarNameRequired, got %v", err)
	}
}

func TestResolveName(t *testing.T) {
	padded, blank := " Xaraes ", "\t"

	if got, err := resolveName("Old", &padded); err != nil || got != "Xaraes" {
		t.Fatalf("got %q, %v; want the trimmed name", got, err)
	}
	if got, err := resolveName("Old", nil); err != nil || got != "Old" {
		t.Fatalf("got %q, %v; want the current name kept", got, err)
	}
	if _, err := resolveName("Old", &blank); !errors.Is(err, myerrors.ErrCultivarNameRequired) {
		t.Fatalf("expected ErrCultivarNameRequired, got %v", err)
	}
}

func TestValidateRainfall(t *testing.T) {
	f := func(v int32) *int32 { return &v }
	tests := []struct {
		name string
		v    *int32
		bad  bool
	}{
		{"nil", nil, false},
		{"zero", f(0), false},
		{"positive", f(1200), false},
		{"negative", f(-1), true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateRainfall(CultivarDetailsModel{RainfallMinMm: tt.v})
			if tt.bad != errors.Is(err, myerrors.ErrRainfallNegative) {
				t.Fatalf("err = %v, want negative=%v", err, tt.bad)
			}
		})
	}
}
