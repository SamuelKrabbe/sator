package cultivar

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type CultivarService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  *sse.EventService
}

func NewCultivarService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e *sse.EventService,
) *CultivarService {
	return &CultivarService{db: db, q: q, e: e}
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
		c, err := FromListWithDetailsRow(row)
		if err != nil {
			return nil, fmt.Errorf("cultivar %s: %w", row.ID, err)
		}
		cultivars = append(cultivars, c)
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
	return FromWithDetailsRow(dbRow)
}

// "" passa direto: o NULLIF de UpdateCultivar o lê como pedido de limpar, e
// CreateCultivar o achata sozinho porque um insert o gravaria literalmente.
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

// Os cinco níveis do Pasto Certo, de Baixa a Alta.
const (
	ScaleMin = 1
	ScaleMax = 5
)

const (
	maxSourceTitleRunes = 200
	maxSourceURLLength  = 2048
	// Aruana cita sete; passando de dez, a lista deixa de ser citação.
	maxSources = 10
)

var (
	validUses         = []string{"pastejo", "cobertura_solo", "integracao", "feno", "silagem"}
	validGrowthCycles = []string{"perene", "anual"}
	validPropagations = []string{"seed", "seedlings"}
	validSources      = []string{"embrapa", "unipasto", "other"}
)

func validateOption(v *string, options []string, field string) error {
	if v != nil && !slices.Contains(options, *v) {
		return fmt.Errorf("%s: %w", field, myerrors.ErrInvalidOption)
	}
	return nil
}

// Só o ganho diário pode ser negativo: a seca pode custar peso.
func validateDetailRanges(m CultivarDetailsModel) error {
	fields := []struct {
		val           *NumRange
		name          string
		allowNegative bool
	}{
		{m.DmYieldTHaYear, "dm_yield_t_ha_year", false},
		{m.CrudeProteinPct, "crude_protein_pct", false},
		{m.StockingRateUaHa, "stocking_rate_ua_ha", false},
		{m.DailyGainG, "daily_gain_g", true},
		{m.SeedingRateKgSpvHa, "seeding_rate_kg_spv_ha", false},
		{m.TargetPlantsM2, "target_plants_m2", false},
		{m.SowingDepthCm, "sowing_depth_cm", false},
	}
	for _, f := range fields {
		if f.val == nil {
			continue
		}
		if f.val.Lower != nil && f.val.Upper != nil && *f.val.Lower > *f.val.Upper {
			return fmt.Errorf("%s: %w", f.name, myerrors.ErrRangeInverted)
		}
		if !f.allowNegative && ((f.val.Lower != nil && *f.val.Lower < 0) || (f.val.Upper != nil && *f.val.Upper < 0)) {
			return fmt.Errorf("%s: %w", f.name, myerrors.ErrRangeNegative)
		}
	}
	if p := m.CrudeProteinPct; p != nil && ((p.Lower != nil && *p.Lower > 100) || (p.Upper != nil && *p.Upper > 100)) {
		return fmt.Errorf("crude_protein_pct: %w", myerrors.ErrPercentOutOfRange)
	}
	return nil
}

func validateSources(sources []DetailsSource) error {
	if len(sources) > maxSources {
		return fmt.Errorf("sources: %w", myerrors.ErrTooManySources)
	}
	for i, src := range sources {
		if !slices.Contains(validSources, src.Type) {
			return fmt.Errorf("sources[%d].type: %w", i, myerrors.ErrInvalidOption)
		}
		if src.Title != nil && utf8.RuneCountInString(*src.Title) > maxSourceTitleRunes {
			return fmt.Errorf("sources[%d].title: %w", i, myerrors.ErrSourceTitleTooLong)
		}
		if src.URL == nil {
			continue
		}
		u, err := url.Parse(*src.URL)
		if err != nil || len(*src.URL) > maxSourceURLLength || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
			return fmt.Errorf("sources[%d].url: %w", i, myerrors.ErrInvalidSourceURL)
		}
	}
	return nil
}

// Limites de escala e números inteiros são checados ao analisar o request.
func validateDetails(m CultivarDetailsModel) error {
	for _, u := range m.Uses {
		if !slices.Contains(validUses, u) {
			return fmt.Errorf("uses: %w", myerrors.ErrInvalidOption)
		}
	}
	if err := validateOption(m.GrowthCycle, validGrowthCycles, "growth_cycle"); err != nil {
		return err
	}
	if err := validateOption(m.Propagation, validPropagations, "propagation"); err != nil {
		return err
	}
	if err := validateDetailRanges(m); err != nil {
		return err
	}
	return validateSources(m.Sources)
}

func (s *CultivarService) CreateCultivarDetails(
	ctx context.Context,
	m CultivarDetailsModel,
) (CultivarDetailsModel, error) {
	if m.CultivarID == (uuid.UUID{}) {
		return CultivarDetailsModel{}, myerrors.ErrCultivarIDRequired
	}

	if err := validateDetails(m); err != nil {
		return CultivarDetailsModel{}, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)
	params, err := ToDetailsCreateParams(m)
	if err != nil {
		return CultivarDetailsModel{}, err
	}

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
	return FromDetailsDB(cultivarDetails)
}

func (s *CultivarService) UpdateCultivarDetails(
	ctx context.Context,
	m CultivarDetailsModel,
) (CultivarDetailsModel, error) {
	if m.CultivarID == (uuid.UUID{}) {
		return CultivarDetailsModel{}, myerrors.ErrCultivarIDRequired
	}

	if err := validateDetails(m); err != nil {
		return CultivarDetailsModel{}, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)
	params, err := ToDetailsUpdateParams(m)
	if err != nil {
		return CultivarDetailsModel{}, err
	}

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
	return FromDetailsDB(cultivarDetails)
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
	return FromDetailsDB(cultivarDetails)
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

	if err := qtx.DeleteCultivarDetails(ctx, cultivarDetails.CultivarID); err != nil {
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

// Nome só de espaços vale "", e espaços nas pontas burlariam a checagem de nome único.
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
