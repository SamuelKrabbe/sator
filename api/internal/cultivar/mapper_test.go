package cultivar

import (
	"errors"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/translation"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

// Every i18n column is COALESCE($n, col), so the mapper's pointer is the whole
// clearing contract: NULL leaves the column, a non-nil empty string clears it.
func TestToDetailsUpdateParams_AbsentFieldPassesNull(t *testing.T) {
	params := ToDetailsUpdateParams(CultivarDetailsModel{})

	if params.GrowthFormPt != nil || params.GrowthFormEn != nil || params.GrowthFormEs != nil {
		t.Errorf("growth form params = %v/%v/%v, want all nil so COALESCE leaves the columns unchanged",
			params.GrowthFormPt, params.GrowthFormEn, params.GrowthFormEs)
	}
	if params.GrowthFormSourceLang != nil {
		t.Errorf("GrowthFormSourceLang = %q, want nil — a non-nil value would overwrite the stored source language of an untouched field", *params.GrowthFormSourceLang)
	}
	if params.UsagePt != nil || params.UsageEn != nil || params.UsageEs != nil || params.UsageSourceLang != nil {
		t.Error("usage params are not all nil, want an absent field to leave every usage column unchanged")
	}
}

func TestToDetailsUpdateParams_EmptiedFieldPassesEmptyString(t *testing.T) {
	m := CultivarDetailsModel{
		GrowthForm: &translation.Localized{SourceLang: translation.LangPT},
	}

	params := ToDetailsUpdateParams(m)

	for name, got := range map[string]*string{
		"growth_form_pt": params.GrowthFormPt,
		"growth_form_en": params.GrowthFormEn,
		"growth_form_es": params.GrowthFormEs,
	} {
		if got == nil {
			t.Errorf("%s = nil, want a non-nil empty string so COALESCE('', col) clears the column", name)
			continue
		}
		if *got != "" {
			t.Errorf("%s = %q, want the empty string", name, *got)
		}
	}
	if params.GrowthFormSourceLang == nil || *params.GrowthFormSourceLang != "pt" {
		t.Errorf("GrowthFormSourceLang = %v, want a non-nil \"pt\" — the column is NOT NULL with a CHECK IN ('pt','en','es')", params.GrowthFormSourceLang)
	}
}

func TestToDetailsUpdateParams_PopulatedFieldPassesEveryLocale(t *testing.T) {
	m := CultivarDetailsModel{
		Usage: &translation.Localized{PT: "Pastejo", EN: "Grazing", ES: "Pastoreo", SourceLang: translation.LangPT},
	}

	params := ToDetailsUpdateParams(m)

	if params.UsagePt == nil || *params.UsagePt != "Pastejo" {
		t.Errorf("UsagePt = %v, want Pastejo", params.UsagePt)
	}
	if params.UsageEn == nil || *params.UsageEn != "Grazing" {
		t.Errorf("UsageEn = %v, want Grazing", params.UsageEn)
	}
	if params.UsageEs == nil || *params.UsageEs != "Pastoreo" {
		t.Errorf("UsageEs = %v, want Pastoreo", params.UsageEs)
	}
	if params.UsageSourceLang == nil || *params.UsageSourceLang != "pt" {
		t.Errorf("UsageSourceLang = %v, want pt", params.UsageSourceLang)
	}
}

// An absent field inserts NULL, but the NOT NULL source-lang columns still need a
// legal locale.
func TestToDetailsCreateParams_AbsentFieldIsNullWithAValidSourceLang(t *testing.T) {
	params := ToDetailsCreateParams(CultivarDetailsModel{})

	if params.GrowthFormPt != nil || params.GrowthFormEn != nil || params.GrowthFormEs != nil {
		t.Error("growth form params are not all nil, want NULL columns for an absent field")
	}
	if params.GrowthFormSourceLang != "pt" {
		t.Errorf("GrowthFormSourceLang = %q, want pt — '' would violate the CHECK constraint", params.GrowthFormSourceLang)
	}
	if params.UsageSourceLang != "pt" {
		t.Errorf("UsageSourceLang = %q, want pt", params.UsageSourceLang)
	}
}

func TestToDetailsCreateParams_PopulatedFieldCarriesEveryLocale(t *testing.T) {
	m := CultivarDetailsModel{
		GrowthForm: &translation.Localized{PT: "Touceira", EN: "Bunch grass", ES: "Pasto en macolla", SourceLang: translation.LangES},
	}

	params := ToDetailsCreateParams(m)

	if params.GrowthFormPt == nil || *params.GrowthFormPt != "Touceira" {
		t.Errorf("GrowthFormPt = %v, want Touceira", params.GrowthFormPt)
	}
	if params.GrowthFormEn == nil || *params.GrowthFormEn != "Bunch grass" {
		t.Errorf("GrowthFormEn = %v, want Bunch grass", params.GrowthFormEn)
	}
	if params.GrowthFormEs == nil || *params.GrowthFormEs != "Pasto en macolla" {
		t.Errorf("GrowthFormEs = %v, want Pasto en macolla", params.GrowthFormEs)
	}
	if params.GrowthFormSourceLang != "es" {
		t.Errorf("GrowthFormSourceLang = %q, want es", params.GrowthFormSourceLang)
	}
}

func TestFromDetailsRequest_KeepsAbsentAndEmptyApart(t *testing.T) {
	absent, err := FromDetailsRequest(&CultivarDetailsRequest{}, uuid.Nil, uuid.Nil)
	if err != nil {
		t.Fatalf("FromDetailsRequest: %v", err)
	}
	if absent.GrowthFormInput != nil || absent.UsageInput != nil {
		t.Error("absent request fields did not stay nil")
	}

	emptied, err := FromDetailsRequest(&CultivarDetailsRequest{GrowthForm: strp(""), Usage: strp("")}, uuid.Nil, uuid.Nil)
	if err != nil {
		t.Fatalf("FromDetailsRequest: %v", err)
	}
	if emptied.GrowthFormInput == nil || *emptied.GrowthFormInput != "" {
		t.Errorf("GrowthFormInput = %v, want a non-nil empty string", emptied.GrowthFormInput)
	}
	if emptied.UsageInput == nil || *emptied.UsageInput != "" {
		t.Errorf("UsageInput = %v, want a non-nil empty string", emptied.UsageInput)
	}
}

func TestToDetailsResponse_EmitsEveryLocale(t *testing.T) {
	m := CultivarDetailsModel{
		GrowthForm: &translation.Localized{PT: "Touceira", EN: "Bunch grass", ES: "Pasto en macolla", SourceLang: translation.LangPT},
	}

	resp := ToDetailsResponse(m)

	want := LocalizedText{PT: "Touceira", EN: "Bunch grass", ES: "Pasto en macolla", SourceLang: "pt"}
	if resp.GrowthForm != want {
		t.Errorf("GrowthForm = %+v, want %+v", resp.GrowthForm, want)
	}
	if resp.Usage.SourceLang != "pt" {
		t.Errorf("Usage.SourceLang = %q, want pt as the fallback for a field that has never been set", resp.Usage.SourceLang)
	}
}

// A row holding only ranges, indicators or a growth cycle used to map to details:null,
// so the admin POSTed a create that hit UNIQUE(cultivar_id).
func TestFromWithDetailsRow_PresenceFollowsTheDetailsRowID(t *testing.T) {
	id := uuid.New()
	lower := pgtype.Numeric{}
	_ = lower.Scan("8")
	rng := pgtype.Range[pgtype.Numeric]{Lower: lower, Upper: lower, LowerType: pgtype.Inclusive, UpperType: pgtype.Inclusive, Valid: true}

	get := FromWithDetailsRow(sqlc.GetCultivarWithDetailsByIDRow{DetailsID: &id, DryMatterProteinPercent: rng})
	if get.Details == nil || get.Details.ID != id {
		t.Errorf("get: Details = %+v, want one carrying id %s", get.Details, id)
	}
	list := FromListWithDetailsRow(sqlc.ListCultivarsWithDetailsRow{DetailsID: &id, DryMatterProteinPercent: rng})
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

func TestFromDetailsRequest_RejectsNonIntegerCounts(t *testing.T) {
	cases := map[string]CultivarDetailsRequest{
		"rainfall":  {RainfallMinMm: f64p(10.5)},
		"indicator": {IndSoilFertility: f64p(3.2)},
		"overflow":  {RainfallMinMm: f64p(1e12)},
	}
	for name, req := range cases {
		t.Run(name, func(t *testing.T) {
			_, err := FromDetailsRequest(&req, uuid.New(), uuid.New())
			if !errors.Is(err, myerrors.ErrIntegerRequired) {
				t.Fatalf("err = %v, want ErrIntegerRequired", err)
			}
		})
	}

	got, err := FromDetailsRequest(&CultivarDetailsRequest{RainfallMinMm: f64p(800), IndSoilFertility: f64p(3)}, uuid.New(), uuid.New())
	if err != nil {
		t.Fatalf("whole numbers: %v", err)
	}
	if got.RainfallMinMm == nil || *got.RainfallMinMm != 800 || got.IndSoilFertility == nil || *got.IndSoilFertility != 3 {
		t.Fatalf("whole numbers not carried: %v %v", got.RainfallMinMm, got.IndSoilFertility)
	}
}

func f64p(v float64) *float64 { return &v }
