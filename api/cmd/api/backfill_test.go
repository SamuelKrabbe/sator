package main

import (
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/translation"
	"github.com/google/uuid"
)

func strPtr(s string) *string { return &s }

func TestFieldsNeedingBackfill_GrowthFormOnly(t *testing.T) {
	id := uuid.New()
	row := sqlc.CultivarDetail{
		ID:           id,
		GrowthFormPt: strPtr("Touceira"),
	}

	got := fieldsNeedingBackfill(row)
	if len(got) != 1 {
		t.Fatalf("len(got) = %d, want 1", len(got))
	}
	if got[0].name != "growth_form" || got[0].sourceText != "Touceira" || got[0].rowID != id {
		t.Errorf("got %+v, want growth_form field with source Touceira", got[0])
	}
}

func TestFieldsNeedingBackfill_UsageOnly(t *testing.T) {
	id := uuid.New()
	row := sqlc.CultivarDetail{
		ID:      id,
		UsagePt: strPtr("Pastejo"),
	}

	got := fieldsNeedingBackfill(row)
	if len(got) != 1 {
		t.Fatalf("len(got) = %d, want 1", len(got))
	}
	if got[0].name != "usage" || got[0].sourceText != "Pastejo" {
		t.Errorf("got %+v, want usage field with source Pastejo", got[0])
	}
}

func TestFieldsNeedingBackfill_BothFieldsNeedWork(t *testing.T) {
	row := sqlc.CultivarDetail{
		ID:           uuid.New(),
		GrowthFormPt: strPtr("Touceira"),
		UsagePt:      strPtr("Pastejo"),
	}

	got := fieldsNeedingBackfill(row)
	if len(got) != 2 {
		t.Fatalf("len(got) = %d, want 2", len(got))
	}
}

func TestFieldsNeedingBackfill_PartiallyTranslatedFieldStillNeedsWork(t *testing.T) {
	// en already backfilled, es is not: the field still needs work because
	// "either target column is null" is an OR, not an AND.
	row := sqlc.CultivarDetail{
		ID:           uuid.New(),
		GrowthFormPt: strPtr("Touceira"),
		GrowthFormEn: strPtr("Bunch grass"),
		GrowthFormEs: nil,
	}

	got := fieldsNeedingBackfill(row)
	if len(got) != 1 {
		t.Fatalf("len(got) = %d, want 1 (es still null)", len(got))
	}
}

func TestFieldsNeedingBackfill_EmptyPtSourceIsNotAField(t *testing.T) {
	row := sqlc.CultivarDetail{
		ID:           uuid.New(),
		GrowthFormPt: strPtr(""),
	}

	got := fieldsNeedingBackfill(row)
	if len(got) != 0 {
		t.Fatalf("len(got) = %d, want 0 (empty pt source is not a real field)", len(got))
	}
}

func TestFieldsNeedingBackfill_NilPtSourceIsNotAField(t *testing.T) {
	row := sqlc.CultivarDetail{ID: uuid.New()}

	got := fieldsNeedingBackfill(row)
	if len(got) != 0 {
		t.Fatalf("len(got) = %d, want 0", len(got))
	}
}

func TestFieldsNeedingBackfill_FullyTranslatedFieldNeedsNoWork(t *testing.T) {
	row := sqlc.CultivarDetail{
		ID:           uuid.New(),
		GrowthFormPt: strPtr("Touceira"),
		GrowthFormEn: strPtr("Bunch grass"),
		GrowthFormEs: strPtr("Pasto en macolla"),
	}

	got := fieldsNeedingBackfill(row)
	if len(got) != 0 {
		t.Fatalf("len(got) = %d, want 0 (already fully translated)", len(got))
	}
}

func TestBackfillWriteParams_GrowthFormOnlyTouchesGrowthFormColumns(t *testing.T) {
	id := uuid.New()
	f := backfillField{rowID: id, name: "growth_form", sourceText: "Touceira"}
	loc := translation.Localized{PT: "Touceira", EN: "Bunch grass", ES: "Pasto en macolla", SourceLang: translation.LangPT}

	params := backfillWriteParams(f, loc)

	if params.ID != id {
		t.Errorf("ID = %v, want %v", params.ID, id)
	}
	if params.GrowthFormPt == nil || *params.GrowthFormPt != "Touceira" {
		t.Errorf("GrowthFormPt = %v, want Touceira", params.GrowthFormPt)
	}
	if params.GrowthFormEn == nil || *params.GrowthFormEn != "Bunch grass" {
		t.Errorf("GrowthFormEn = %v, want Bunch grass", params.GrowthFormEn)
	}
	if params.GrowthFormEs == nil || *params.GrowthFormEs != "Pasto en macolla" {
		t.Errorf("GrowthFormEs = %v, want Pasto en macolla", params.GrowthFormEs)
	}
	if params.GrowthFormSourceLang == nil || *params.GrowthFormSourceLang != "pt" {
		t.Errorf("GrowthFormSourceLang = %v, want pt", params.GrowthFormSourceLang)
	}
	if params.UsagePt != nil || params.UsageEn != nil || params.UsageEs != nil || params.UsageSourceLang != nil {
		t.Errorf("usage params should stay nil so COALESCE leaves usage columns untouched, got %+v", params)
	}
}

func TestBackfillWriteParams_UsageOnlyTouchesUsageColumns(t *testing.T) {
	id := uuid.New()
	f := backfillField{rowID: id, name: "usage", sourceText: "Pastejo"}
	loc := translation.Localized{PT: "Pastejo", EN: "Grazing", ES: "Pastoreo", SourceLang: translation.LangPT}

	params := backfillWriteParams(f, loc)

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
	if params.GrowthFormPt != nil || params.GrowthFormEn != nil || params.GrowthFormEs != nil || params.GrowthFormSourceLang != nil {
		t.Errorf("growth_form params should stay nil, got %+v", params)
	}
}

func TestClassifyRowOutcome_NoFieldsNeededIsSkipped(t *testing.T) {
	if got := classifyRowOutcome(0, 0); got != rowSkipped {
		t.Errorf("classifyRowOutcome(0, 0) = %v, want rowSkipped", got)
	}
}

func TestClassifyRowOutcome_AnyFailureFailsTheRow(t *testing.T) {
	if got := classifyRowOutcome(2, 1); got != rowFailed {
		t.Errorf("classifyRowOutcome(2, 1) = %v, want rowFailed", got)
	}
}

func TestClassifyRowOutcome_AllSucceededIsProcessed(t *testing.T) {
	if got := classifyRowOutcome(2, 0); got != rowProcessed {
		t.Errorf("classifyRowOutcome(2, 0) = %v, want rowProcessed", got)
	}
}

func TestSummarizeBackfill_CountsEachOutcome(t *testing.T) {
	outcomes := []rowOutcome{rowProcessed, rowProcessed, rowSkipped, rowFailed}

	got := summarizeBackfill(outcomes)

	want := backfillSummary{Processed: 2, Skipped: 1, Failed: 1}
	if got != want {
		t.Errorf("summarizeBackfill(...) = %+v, want %+v", got, want)
	}
}

func TestSummarizeBackfill_EmptyRunIsAllZero(t *testing.T) {
	got := summarizeBackfill(nil)
	want := backfillSummary{}
	if got != want {
		t.Errorf("summarizeBackfill(nil) = %+v, want %+v", got, want)
	}
}
