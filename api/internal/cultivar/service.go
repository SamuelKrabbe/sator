package cultivar

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/translation"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type CultivarService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  *sse.EventService
	tr translation.Translator
}

func NewCultivarService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e *sse.EventService,
	tr translation.Translator,
) *CultivarService {
	return &CultivarService{db: db, q: q, e: e, tr: tr}
}

func (s *CultivarService) CreateCultivar(
	ctx context.Context,
	name string,
	isBrs bool,
	species *string,
	actorID uuid.UUID,
) (CultivarModel, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return CultivarModel{}, myerrors.ErrCultivarNameRequired
	}
	species, err := validateSpecies(species)
	if err != nil {
		return CultivarModel{}, err
	}
	species = speciesForInsert(species)

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return CultivarModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	dbCultivar, err := qtx.CreateCultivar(ctx, sqlc.CreateCultivarParams{
		Name:      name,
		CreatedBy: actorID,
		UpdatedBy: actorID,
		IsBrs:     isBrs,
		Species:   species,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return CultivarModel{}, myerrors.ErrCultivarExists
		}
		return CultivarModel{}, fmt.Errorf("creating cultivar: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_created",
		Entity:    "cultivars",
		CreatedBy: actorID,
	})
	if err != nil {
		return FromDB(dbCultivar), fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return CultivarModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromDB(dbCultivar), nil
}

func (s *CultivarService) UpdateCultivar(
	ctx context.Context,
	name *string,
	isBrs *bool,
	species *string,
	cultivarID, actorID uuid.UUID,
) (CultivarModel, error) {
	species, err := validateSpecies(species)
	if err != nil {
		return CultivarModel{}, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return CultivarModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	existing, err := qtx.GetCultivarByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CultivarModel{}, myerrors.ErrCultivarNotFound
		}
		return CultivarModel{}, fmt.Errorf("getting cultivar: %w", err)
	}

	updateName, err := resolveName(existing.Name, name)
	if err != nil {
		return CultivarModel{}, err
	}

	updateIsBrs := existing.IsBrs
	if isBrs != nil {
		updateIsBrs = *isBrs
	}

	dbCultivar, err := qtx.UpdateCultivar(ctx, sqlc.UpdateCultivarParams{
		ID:        cultivarID,
		Name:      updateName,
		UpdatedBy: actorID,
		IsBrs:     updateIsBrs,
		Species:   species,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return CultivarModel{}, myerrors.ErrCultivarNameUnavailable
		}
		return CultivarModel{}, fmt.Errorf("updating cultivar: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_updated",
		Entity:    "cultivars",
		CreatedBy: actorID,
	})
	if err != nil {
		return FromDB(dbCultivar), fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return CultivarModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromDB(dbCultivar), nil
}

func (s *CultivarService) DeleteCultivar(
	ctx context.Context,
	actorID, cultivarID uuid.UUID,
) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	cultivar, err := qtx.GetCultivarByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrCultivarNotFound
		}
		return fmt.Errorf("getting cultivar: %w", err)
	}

	if err := qtx.DeleteCultivar(ctx, cultivar.ID); err != nil {
		return fmt.Errorf("deleting cultivar: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_deleted",
		Entity:    "cultivars",
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return nil
}

func (s *CultivarService) ListCultivars(ctx context.Context) ([]CultivarModel, error) {
	dbCultivars, err := s.q.ListCultivars(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing cultivars: %w", err)
	}

	cultivars := make([]CultivarModel, 0, len(dbCultivars))
	for _, c := range dbCultivars {
		cultivars = append(cultivars, FromDB(c))
	}
	return cultivars, nil
}

func (s *CultivarService) ListCultivarsWithDetails(ctx context.Context) ([]CultivarWithDetailsModel, error) {
	dbRows, err := s.q.ListCultivarsWithDetails(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing cultivars with details: %w", err)
	}

	cultivars := make([]CultivarWithDetailsModel, 0, len(dbRows))
	for _, row := range dbRows {
		cultivars = append(cultivars, FromListWithDetailsRow(row))
	}
	return cultivars, nil
}

func (s *CultivarService) GetCultivarByID(
	ctx context.Context,
	cultivarID uuid.UUID,
) (CultivarModel, error) {
	dbCultivar, err := s.q.GetCultivarByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CultivarModel{}, myerrors.ErrCultivarNotFound
		}
		return CultivarModel{}, fmt.Errorf("getting cultivar: %w", err)
	}
	return FromDB(dbCultivar), nil
}

func (s *CultivarService) GetCultivarWithDetailsByID(
	ctx context.Context,
	cultivarID uuid.UUID,
) (CultivarWithDetailsModel, error) {
	dbRow, err := s.q.GetCultivarWithDetailsByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CultivarWithDetailsModel{}, myerrors.ErrCultivarNotFound
		}
		return CultivarWithDetailsModel{}, fmt.Errorf("getting cultivar with details: %w", err)
	}
	return FromWithDetailsRow(dbRow), nil
}

// "" passes through: UpdateCultivar's NULLIF reads it as a clear request, while
// CreateCultivar flattens it itself because an insert would store it literally.
func validateSpecies(species *string) (*string, error) {
	if species == nil || *species == "" {
		return species, nil
	}
	if !IsValidSpecies(*species) {
		return nil, myerrors.ErrInvalidSpecies
	}
	return species, nil
}

func speciesForInsert(species *string) *string {
	if species != nil && *species == "" {
		return nil
	}
	return species
}

func validateRanges(m CultivarDetailsModel) error {
	fields := []struct {
		val  *NumRange
		name string
	}{
		{m.HeightCm, "height_cm"},
		{m.DryMatterProteinPercent, "dry_matter_protein_percent"},
		{m.SowingDepthCm, "sowing_depth_cm"},
		{m.ForageProductionTonMsHaYear, "forage_production_ton_ms_ha_year"},
	}
	for _, f := range fields {
		if f.val != nil && f.val.Lower != nil && f.val.Upper != nil && *f.val.Lower > *f.val.Upper {
			return fmt.Errorf("%s: %w", f.name, myerrors.ErrRangeInverted)
		}
	}
	return nil
}

// wholeNumber accepts negatives (they are integers), so the floor is enforced here.
func validateRainfall(m CultivarDetailsModel) error {
	if m.RainfallMinMm != nil && *m.RainfallMinMm < 0 {
		return fmt.Errorf("rainfall_min_mm: %w", myerrors.ErrRainfallNegative)
	}
	return nil
}

func validateIndicator(i *int32, field string) error {
	if i != nil && (*i < 0 || *i > 20) {
		return fmt.Errorf("%s: %w", field, myerrors.ErrIndicatorOutOfRange)
	}
	return nil
}

func validateAllIndicators(m CultivarDetailsModel) error {
	fields := []struct {
		val  *int32
		name string
	}{
		{m.IndSoilFertility, "ind_soil_fertility"},
		{m.IndDigestibility, "ind_digestibility"},
		{m.IndPalatability, "ind_palatability"},
		{m.IndDroughtTolerance, "ind_drought_tolerance"},
		{m.IndColdTolerance, "ind_cold_tolerance"},
		{m.IndSpittlebugTolerance, "ind_spittlebug_tolerance"},
	}
	for _, f := range fields {
		if err := validateIndicator(f.val, f.name); err != nil {
			return err
		}
	}
	return nil
}

// Runs before the transaction and is split out to be testable without a database.
// A nil field stays nil so COALESCE skips it; a non-nil empty string clears it.
func localizeDetails(
	ctx context.Context,
	tr translation.Translator,
	m CultivarDetailsModel,
) (CultivarDetailsModel, error) {
	if m.GrowthFormInput != nil {
		growthForm, err := translation.Localize(ctx, tr, *m.GrowthFormInput)
		if err != nil {
			return CultivarDetailsModel{}, fmt.Errorf("%w: localizing growth form: %v", myerrors.ErrTranslationFailed, err)
		}
		m.GrowthForm = &growthForm
	}

	if m.UsageInput != nil {
		usage, err := translation.Localize(ctx, tr, *m.UsageInput)
		if err != nil {
			return CultivarDetailsModel{}, fmt.Errorf("%w: localizing usage: %v", myerrors.ErrTranslationFailed, err)
		}
		m.Usage = &usage
	}

	return m, nil
}

func (s *CultivarService) CreateCultivarDetails(
	ctx context.Context,
	m CultivarDetailsModel,
) (CultivarDetailsModel, error) {
	if m.CultivarID == (uuid.UUID{}) {
		return CultivarDetailsModel{}, myerrors.ErrCultivarIDRequired
	}

	if err := validateAllIndicators(m); err != nil {
		return CultivarDetailsModel{}, err
	}
	if err := validateRanges(m); err != nil {
		return CultivarDetailsModel{}, err
	}
	if err := validateRainfall(m); err != nil {
		return CultivarDetailsModel{}, err
	}

	// Before the transaction, never inside: an open tx across this HTTP call pins a
	// pool connection for the whole round-trip.
	m, err := localizeDetails(ctx, s.tr, m)
	if err != nil {
		return CultivarDetailsModel{}, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)
	params := ToDetailsCreateParams(m)

	cultivarDetails, err := qtx.CreateCultivarDetails(ctx, params)
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return CultivarDetailsModel{}, myerrors.ErrCultivarDetailsExists
		}
		return CultivarDetailsModel{}, fmt.Errorf("creating cultivar details: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_details_created",
		Entity:    "cultivar_details",
		CreatedBy: params.CreatedBy,
	})
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromDetailsDB(cultivarDetails), nil
}

func (s *CultivarService) UpdateCultivarDetails(
	ctx context.Context,
	m CultivarDetailsModel,
) (CultivarDetailsModel, error) {
	if m.CultivarID == (uuid.UUID{}) {
		return CultivarDetailsModel{}, myerrors.ErrCultivarIDRequired
	}

	if err := validateAllIndicators(m); err != nil {
		return CultivarDetailsModel{}, err
	}
	if err := validateRanges(m); err != nil {
		return CultivarDetailsModel{}, err
	}
	if err := validateRainfall(m); err != nil {
		return CultivarDetailsModel{}, err
	}

	// The DeepL round-trip must finish before the transaction opens.
	m, err := localizeDetails(ctx, s.tr, m)
	if err != nil {
		return CultivarDetailsModel{}, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)
	params := ToDetailsUpdateParams(m)

	cultivarDetails, err := qtx.UpdateCultivarDetails(ctx, params)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CultivarDetailsModel{}, myerrors.ErrCultivarDetailsNotFound
		}
		return CultivarDetailsModel{}, fmt.Errorf("updating cultivar details: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_details_updated",
		Entity:    "cultivar_details",
		CreatedBy: m.UpdatedBy,
	})
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromDetailsDB(cultivarDetails), nil
}

func (s *CultivarService) GetCultivarDetailsByCultivarID(
	ctx context.Context,
	cultivarID uuid.UUID,
) (CultivarDetailsModel, error) {
	if cultivarID == (uuid.UUID{}) {
		return CultivarDetailsModel{}, myerrors.ErrCultivarIDRequired
	}

	cultivarDetails, err := s.q.GetCultivarDetailsByCultivarID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CultivarDetailsModel{}, myerrors.ErrCultivarDetailsNotFound
		}
		return CultivarDetailsModel{}, fmt.Errorf("getting cultivar details: %w", err)
	}
	return FromDetailsDB(cultivarDetails), nil
}

func (s *CultivarService) DeleteCultivarDetails(
	ctx context.Context,
	actorID, cultivarID uuid.UUID,
) error {
	if cultivarID == (uuid.UUID{}) {
		return myerrors.ErrCultivarIDRequired
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	cultivarDetails, err := qtx.GetCultivarDetailsByCultivarID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrCultivarDetailsNotFound
		}
		return fmt.Errorf("getting cultivar details: %w", err)
	}

	if err := qtx.DeleteCultivarDetails(ctx, cultivarDetails.ID); err != nil {
		return fmt.Errorf("deleting cultivar details: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_details_deleted",
		Entity:    "cultivar_details",
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return nil
}

// A name of only spaces is as empty as "", and padding would dodge the unique name check.
func resolveName(current string, req *string) (string, error) {
	if req == nil {
		return current, nil
	}
	name := strings.TrimSpace(*req)
	if name == "" {
		return "", myerrors.ErrCultivarNameRequired
	}
	return name, nil
}
