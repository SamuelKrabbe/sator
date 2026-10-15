//go:build integration

package cultivar

import (
	"context"
	"errors"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/translation"
	"github.com/google/uuid"
)

func seedActor(t *testing.T, q *sqlc.Queries) uuid.UUID {
	t.Helper()
	name := "Admin"
	u, err := q.CreateUser(context.Background(), sqlc.CreateUserParams{Name: &name, Email: "admin@example.com", PasswordHash: "hash"})
	if err != nil {
		t.Fatalf("creating user: %v", err)
	}
	return u.ID
}

func TestUpdateCultivar_EmptySpeciesClearsAndNilKeeps(t *testing.T) {
	ctx := context.Background()
	q := sqlc.New(testutil.Setup(t))
	actor := seedActor(t, q)

	species := "Urochloa brizantha"
	c, err := q.CreateCultivar(ctx, sqlc.CreateCultivarParams{
		Name: "Marandu", CreatedBy: actor, UpdatedBy: actor, Species: &species,
	})
	if err != nil {
		t.Fatalf("creating cultivar: %v", err)
	}

	params := sqlc.UpdateCultivarParams{ID: c.ID, Name: c.Name, UpdatedBy: actor, IsBrs: c.IsBrs}
	kept, err := q.UpdateCultivar(ctx, params)
	if err != nil {
		t.Fatalf("updating with nil species: %v", err)
	}
	if kept.Species == nil || *kept.Species != species {
		t.Fatalf("nil must leave species alone, got %v", kept.Species)
	}

	empty := ""
	params.Species = &empty
	cleared, err := q.UpdateCultivar(ctx, params)
	if err != nil {
		t.Fatalf("updating with empty species: %v", err)
	}
	if cleared.Species != nil {
		t.Fatalf("an empty string must clear species to NULL, got %q", *cleared.Species)
	}
}

func seedDetails(t *testing.T, q *sqlc.Queries, actor uuid.UUID) sqlc.CultivarDetail {
	t.Helper()
	ctx := context.Background()
	c, err := q.CreateCultivar(ctx, sqlc.CreateCultivarParams{Name: "Marandu", CreatedBy: actor, UpdatedBy: actor})
	if err != nil {
		t.Fatalf("creating cultivar: %v", err)
	}
	f := func(v float64) *float64 { return &v }
	n := int32(5)
	cycle := "perene"
	m := CultivarDetailsModel{
		CultivarID:                  c.ID,
		GrowthForm:                  &translation.Localized{PT: "Touceira", EN: "Bunch", ES: "Macolla", SourceLang: translation.LangPT},
		HeightCm:                    &NumRange{Lower: f(80), Upper: f(120)},
		Usage:                       &translation.Localized{PT: "Pastejo", EN: "Grazing", ES: "Pastoreo", SourceLang: translation.LangPT},
		RainfallMinMm:               &n,
		DryMatterProteinPercent:     &NumRange{Lower: f(8), Upper: f(12)},
		SowingDepthCm:               &NumRange{Lower: f(2), Upper: f(4)},
		GrowthCycle:                 &cycle,
		ForageProductionTonMsHaYear: &NumRange{Lower: f(10), Upper: f(20)},
		IndSoilFertility:            &n,
		IndDigestibility:            &n,
		IndPalatability:             &n,
		IndDroughtTolerance:         &n,
		IndColdTolerance:            &n,
		IndSpittlebugTolerance:      &n,
		CreatedBy:                   actor,
		UpdatedBy:                   actor,
	}
	d, err := q.CreateCultivarDetails(ctx, ToDetailsCreateParams(m))
	if err != nil {
		t.Fatalf("creating details: %v", err)
	}
	return d
}

func TestUpdateCultivarDetails_AbsentNumbersClearAndAbsentTextKeeps(t *testing.T) {
	ctx := context.Background()
	q := sqlc.New(testutil.Setup(t))
	actor := seedActor(t, q)
	seeded := seedDetails(t, q, actor)

	got, err := q.UpdateCultivarDetails(ctx, ToDetailsUpdateParams(CultivarDetailsModel{
		CultivarID: seeded.CultivarID,
		UpdatedBy:  actor,
	}))
	if err != nil {
		t.Fatalf("updating details: %v", err)
	}

	if got.HeightCm.Valid || got.DryMatterProteinPercent.Valid || got.SowingDepthCm.Valid || got.ForageProductionTonMsHaYear.Valid {
		t.Fatalf("an absent range must clear to NULL, got %v %v %v %v",
			got.HeightCm, got.DryMatterProteinPercent, got.SowingDepthCm, got.ForageProductionTonMsHaYear)
	}
	if got.RainfallMinMm != nil || got.GrowthCycle != nil {
		t.Fatalf("an absent rainfall/growth cycle must clear, got %v / %v", got.RainfallMinMm, got.GrowthCycle)
	}
	if got.IndSoilFertility != nil || got.IndDigestibility != nil || got.IndPalatability != nil ||
		got.IndDroughtTolerance != nil || got.IndColdTolerance != nil || got.IndSpittlebugTolerance != nil {
		t.Fatalf("an absent indicator must clear to NULL")
	}
	if got.GrowthFormPt == nil || *got.GrowthFormPt != "Touceira" || got.UsagePt == nil || *got.UsagePt != "Pastejo" {
		t.Fatalf("absent text must leave growth_form/usage alone, got %v / %v", got.GrowthFormPt, got.UsagePt)
	}
}

func newTestService(t *testing.T) (*CultivarService, *sqlc.Queries, uuid.UUID) {
	t.Helper()
	pool := testutil.Setup(t)
	q := sqlc.New(pool)
	actor := seedActor(t, q)
	return NewCultivarService(pool, q, sse.NewEventService(q, context.Background()), nil), q, actor
}

func TestCreateCultivarDetails_SecondCreateIsAConflictNotA500(t *testing.T) {
	ctx := context.Background()
	svc, q, actor := newTestService(t)
	c, err := q.CreateCultivar(ctx, sqlc.CreateCultivarParams{Name: "Marandu", CreatedBy: actor, UpdatedBy: actor})
	if err != nil {
		t.Fatalf("creating cultivar: %v", err)
	}
	n := int32(5)
	m := CultivarDetailsModel{CultivarID: c.ID, IndSoilFertility: &n, CreatedBy: actor, UpdatedBy: actor}

	if _, err := svc.CreateCultivarDetails(ctx, m); err != nil {
		t.Fatalf("first create: %v", err)
	}
	_, err = svc.CreateCultivarDetails(ctx, m)
	if !errors.Is(err, myerrors.ErrCultivarDetailsExists) {
		t.Fatalf("second create = %v, want ErrCultivarDetailsExists", err)
	}
}

func TestUpdateCultivarDetails_MissingRowIsNotFoundNot500(t *testing.T) {
	ctx := context.Background()
	svc, q, actor := newTestService(t)
	c, err := q.CreateCultivar(ctx, sqlc.CreateCultivarParams{Name: "Marandu", CreatedBy: actor, UpdatedBy: actor})
	if err != nil {
		t.Fatalf("creating cultivar: %v", err)
	}
	_, err = svc.UpdateCultivarDetails(ctx, CultivarDetailsModel{CultivarID: c.ID, UpdatedBy: actor})
	if !errors.Is(err, myerrors.ErrCultivarDetailsNotFound) {
		t.Fatalf("update of absent details = %v, want ErrCultivarDetailsNotFound", err)
	}
}
