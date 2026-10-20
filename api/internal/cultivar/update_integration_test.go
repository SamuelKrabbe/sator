//go:build integration

package cultivar

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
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
	n := int16(4)
	cycle, seed, source, url := "perene", "seed", "embrapa", "https://www.pastocerto.com/details/1/marandu"
	day := time.Date(2026, 10, 19, 0, 0, 0, 0, time.UTC)
	r := &NumRange{Lower: f(2), Upper: f(4)}
	m := CultivarDetailsModel{
		CultivarID:            c.ID,
		Uses:                  []string{"pastejo", "feno"},
		GrowthCycle:           &cycle,
		Propagation:           &seed,
		FertilityRequirement:  &n,
		DroughtTolerance:      &n,
		WaterloggingTolerance: &n,
		ColdTolerance:         &n,
		SpittlebugResistance:  &n,
		DmYieldTHaYear:        r,
		CrudeProteinPct:       r,
		StockingRateUaHa:      r,
		DailyGainG:            r,
		GroundCoverSpeed:      &n,
		DesiccationEase:       &n,
		ShadeTolerance:        &n,
		IntercroppingEase:     &n,
		SeedingRateKgSpvHa:    r,
		TargetPlantsM2:        r,
		SowingDepthCm:         r,
		Source:                &source,
		SourceTitle:           &source,
		SourceURL:             &url,
		SourceCheckedOn:       &day,
		CreatedBy:             actor,
		UpdatedBy:             actor,
	}
	d, err := q.CreateCultivarDetails(ctx, ToDetailsCreateParams(m))
	if err != nil {
		t.Fatalf("creating details: %v", err)
	}
	return d
}

// The admin always sends the whole record, so an absent field is a clear.
func TestUpdateCultivarDetails_AbsentFieldsClear(t *testing.T) {
	ctx := context.Background()
	q := sqlc.New(testutil.Setup(t))
	actor := seedActor(t, q)
	seeded := seedDetails(t, q, actor)
	if len(seeded.Uses) != 2 || !seeded.SourceCheckedOn.Valid || seeded.FertilityRequirement == nil {
		t.Fatalf("seed did not round-trip: %+v", seeded)
	}

	got, err := q.UpdateCultivarDetails(ctx, ToDetailsUpdateParams(CultivarDetailsModel{
		CultivarID: seeded.CultivarID,
		UpdatedBy:  actor,
	}))
	if err != nil {
		t.Fatalf("updating details: %v", err)
	}

	m := FromDetailsDB(got)
	if len(m.Uses) != 0 || m.GrowthCycle != nil || m.Propagation != nil || m.Source != nil ||
		m.SourceTitle != nil || m.SourceURL != nil || m.SourceCheckedOn != nil {
		t.Fatalf("absent options and source must clear, got %+v", m)
	}
	for name, v := range map[string]*int16{
		"fertility": m.FertilityRequirement, "drought": m.DroughtTolerance, "waterlogging": m.WaterloggingTolerance,
		"cold": m.ColdTolerance, "spittlebug": m.SpittlebugResistance, "cover": m.GroundCoverSpeed,
		"desiccation": m.DesiccationEase, "shade": m.ShadeTolerance, "intercropping": m.IntercroppingEase,
	} {
		if v != nil {
			t.Errorf("%s: an absent scale must clear, got %d", name, *v)
		}
	}
	for name, v := range map[string]*NumRange{
		"yield": m.DmYieldTHaYear, "protein": m.CrudeProteinPct, "stocking": m.StockingRateUaHa, "gain": m.DailyGainG,
		"seeding": m.SeedingRateKgSpvHa, "target": m.TargetPlantsM2, "depth": m.SowingDepthCm,
	} {
		if v != nil {
			t.Errorf("%s: an absent range must clear, got %+v", name, v)
		}
	}
}

// The delete query matches on cultivar_id; passing the details row id deleted nothing
// and still answered 204.
func TestDeleteCultivarDetails_RemovesTheRow(t *testing.T) {
	ctx := context.Background()
	svc, q, actor := newTestService(t)
	seeded := seedDetails(t, q, actor)

	if err := svc.DeleteCultivarDetails(ctx, actor, seeded.CultivarID); err != nil {
		t.Fatalf("deleting: %v", err)
	}
	if _, err := svc.GetCultivarDetailsByCultivarID(ctx, seeded.CultivarID); !errors.Is(err, myerrors.ErrCultivarDetailsNotFound) {
		t.Fatalf("after delete: err = %v, want ErrCultivarDetailsNotFound", err)
	}
}

func newTestService(t *testing.T) (*CultivarService, *sqlc.Queries, uuid.UUID) {
	t.Helper()
	pool := testutil.Setup(t)
	q := sqlc.New(pool)
	actor := seedActor(t, q)
	return NewCultivarService(pool, q, sse.NewEventService(q, context.Background())), q, actor
}

func TestCreateCultivarDetails_SecondCreateIsAConflictNotA500(t *testing.T) {
	ctx := context.Background()
	svc, q, actor := newTestService(t)
	c, err := q.CreateCultivar(ctx, sqlc.CreateCultivarParams{Name: "Marandu", CreatedBy: actor, UpdatedBy: actor})
	if err != nil {
		t.Fatalf("creating cultivar: %v", err)
	}
	n := int16(5)
	m := CultivarDetailsModel{CultivarID: c.ID, FertilityRequirement: &n, CreatedBy: actor, UpdatedBy: actor}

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
