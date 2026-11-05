package cultivar

import (
	"context"
	"errors"
	"strings"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

func strp(v string) *string { return &v }

// Testada direto: os dois escritores passam por ela antes do banco, e não há harness
// de pgx.Tx falso neste código.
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

// O NULLIF de UpdateCultivar precisa receber o ""; achatá-lo aqui tornava a limpeza um no-op.
func TestValidateSpecies_KeepsEmptyStringSoUpdateCanClear(t *testing.T) {
	got, err := validateSpecies(strp(""))
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if got == nil || *got != "" {
		t.Fatalf("expected the empty string to pass through, got %v", got)
	}
}

// Um insert grava um ponteiro não nil literalmente, então o create tem de achatar "".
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

func TestCreateCultivar_RejectsBlankName(t *testing.T) {
	s := NewCultivarService(nil, nil, nil)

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

func TestValidateDetails_Options(t *testing.T) {
	tests := []struct {
		name string
		m    CultivarDetailsModel
		bad  bool
	}{
		{"empty record", CultivarDetailsModel{}, false},
		{"every use", CultivarDetailsModel{Uses: []string{"pastejo", "cobertura_solo", "integracao", "feno", "silagem"}}, false},
		{"unknown use", CultivarDetailsModel{Uses: []string{"pastejo", "corte"}}, true},
		{"valid cycle", CultivarDetailsModel{GrowthCycle: strp("anual")}, false},
		{"unknown cycle", CultivarDetailsModel{GrowthCycle: strp("bienal")}, true},
		{"seedlings", CultivarDetailsModel{Propagation: strp("seedlings")}, false},
		{"unknown propagation", CultivarDetailsModel{Propagation: strp("mudas")}, true},
		{"every source type", CultivarDetailsModel{Sources: []DetailsSource{{Type: "embrapa"}, {Type: "unipasto"}, {Type: "other"}}}, false},
		{"unknown source type", CultivarDetailsModel{Sources: []DetailsSource{{Type: "embrapa"}, {Type: "germipasto"}}}, true},
		{"source without a type", CultivarDetailsModel{Sources: []DetailsSource{{Title: strp("IZ")}}}, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateDetails(tt.m)
			if tt.bad != errors.Is(err, myerrors.ErrInvalidOption) {
				t.Fatalf("err = %v, want invalid=%v", err, tt.bad)
			}
		})
	}
}

func TestValidateDetails_Ranges(t *testing.T) {
	f := func(v float64) *float64 { return &v }
	tests := []struct {
		name string
		m    CultivarDetailsModel
		want error
	}{
		{"ordered", CultivarDetailsModel{SeedingRateKgSpvHa: &NumRange{Lower: f(2), Upper: f(4)}}, nil},
		{"open upper", CultivarDetailsModel{TargetPlantsM2: &NumRange{Lower: f(9)}}, nil},
		{"inverted, last range", CultivarDetailsModel{SowingDepthCm: &NumRange{Lower: f(3), Upper: f(1)}}, myerrors.ErrRangeInverted},
		{"negative yield", CultivarDetailsModel{DmYieldTHaYear: &NumRange{Lower: f(-1), Upper: f(4)}}, myerrors.ErrRangeNegative},
		{"negative open lower", CultivarDetailsModel{StockingRateUaHa: &NumRange{Upper: f(-2)}}, myerrors.ErrRangeNegative},
		{"dry-season weight loss", CultivarDetailsModel{DailyGainG: &NumRange{Lower: f(-100), Upper: f(600)}}, nil},
		{"protein at 100", CultivarDetailsModel{CrudeProteinPct: &NumRange{Lower: f(8), Upper: f(100)}}, nil},
		{"protein over 100", CultivarDetailsModel{CrudeProteinPct: &NumRange{Lower: f(8), Upper: f(120)}}, myerrors.ErrPercentOutOfRange},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateDetails(tt.m)
			if (tt.want == nil && err != nil) || (tt.want != nil && !errors.Is(err, tt.want)) {
				t.Fatalf("err = %v, want %v", err, tt.want)
			}
		})
	}
}

func src(s DetailsSource) CultivarDetailsModel {
	return CultivarDetailsModel{Sources: []DetailsSource{s}}
}

func TestValidateDetails_Source(t *testing.T) {
	tests := []struct {
		name string
		m    CultivarDetailsModel
		want error
	}{
		{"pasto certo link", src(DetailsSource{Type: "other", URL: strp("https://www.pastocerto.com/details/12/brs-piata")}), nil},
		{"plain http", src(DetailsSource{Type: "other", URL: strp("http://example.com/ficha.pdf")}), nil},
		{"no scheme", src(DetailsSource{Type: "other", URL: strp("www.pastocerto.com/details/12")}), myerrors.ErrInvalidSourceURL},
		{"script scheme", src(DetailsSource{Type: "other", URL: strp("javascript:alert(1)")}), myerrors.ErrInvalidSourceURL},
		{"too long", src(DetailsSource{Type: "other", URL: strp("https://x.com/" + strings.Repeat("a", 2048))}), myerrors.ErrInvalidSourceURL},
		{"title at the cap", src(DetailsSource{Type: "other", Title: strp(strings.Repeat("é", 200))}), nil},
		{"title over the cap", src(DetailsSource{Type: "other", Title: strp(strings.Repeat("é", 201))}), myerrors.ErrSourceTitleTooLong},
		{"ten sources pass the cap", CultivarDetailsModel{Sources: make([]DetailsSource, 10)}, myerrors.ErrInvalidOption},
		{"eleven sources", CultivarDetailsModel{Sources: make([]DetailsSource, 11)}, myerrors.ErrTooManySources},
		{"a bad url past the first", CultivarDetailsModel{Sources: []DetailsSource{{Type: "embrapa"}, {Type: "other", URL: strp("ftp://x.com")}}}, myerrors.ErrInvalidSourceURL},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateDetails(tt.m)
			if (tt.want == nil && err != nil) || (tt.want != nil && !errors.Is(err, tt.want)) {
				t.Fatalf("err = %v, want %v", err, tt.want)
			}
		})
	}
}
