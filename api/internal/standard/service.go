package standard

import (
	"context"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const eventEntity = "brand_standards"

type StandardService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  *sse.EventService
}

func NewStandardService(db helpers.PGXTransactor, q sqlc.Querier, e *sse.EventService) *StandardService {
	return &StandardService{db: db, q: q, e: e}
}

func (s *StandardService) CreateStandard(
	ctx context.Context,
	brandID uuid.UUID,
	name string,
	mode SourceMode,
	from *uuid.UUID,
	actorID uuid.UUID,
) (StandardModel, error) {
	if err := validateStandardName(name); err != nil {
		return StandardModel{}, err
	}
	if err := validateCreateSource(mode, from); err != nil {
		return StandardModel{}, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return StandardModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	var pmsSetID uuid.UUID
	switch mode {
	case SourceShare:
		source, err := qtx.GetBrandStandardByID(ctx, *from)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return StandardModel{}, myerrors.ErrSourceStandardNotFound
			}
			return StandardModel{}, fmt.Errorf("getting source standard: %w", err)
		}
		pmsSetID = source.PmsSetID

	case SourceCopy:
		source, err := qtx.GetBrandStandardByID(ctx, *from)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return StandardModel{}, myerrors.ErrSourceStandardNotFound
			}
			return StandardModel{}, fmt.Errorf("getting source standard: %w", err)
		}
		set, err := qtx.CreatePmsSet(ctx, actorID)
		if err != nil {
			return StandardModel{}, fmt.Errorf("creating pms set: %w", err)
		}
		if err := qtx.CopyPmsSetValues(ctx, sqlc.CopyPmsSetValuesParams{
			PmsSetID:   set.ID,
			PmsSetID_2: source.PmsSetID,
		}); err != nil {
			return StandardModel{}, fmt.Errorf("copying pms values: %w", err)
		}
		pmsSetID = set.ID

	default:
		set, err := qtx.CreatePmsSet(ctx, actorID)
		if err != nil {
			return StandardModel{}, fmt.Errorf("creating pms set: %w", err)
		}
		pmsSetID = set.ID
	}

	created, err := qtx.CreateBrandStandard(ctx, sqlc.CreateBrandStandardParams{
		BrandID:   brandID,
		PmsSetID:  pmsSetID,
		Name:      name,
		CreatedBy: actorID,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return StandardModel{}, myerrors.ErrStandardNameUnavailable
		}
		return StandardModel{}, fmt.Errorf("creating standard: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "standard_created",
		Entity:    eventEntity,
		CreatedBy: actorID,
	})
	if err != nil {
		return FromDB(created), fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return StandardModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromDB(created), nil
}

func (s *StandardService) UpdateStandard(
	ctx context.Context,
	standardID uuid.UUID,
	name *string,
	detach bool,
	actorID uuid.UUID,
) (StandardModel, error) {
	if name != nil {
		if err := validateStandardName(*name); err != nil {
			return StandardModel{}, err
		}
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return StandardModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	existing, err := qtx.GetBrandStandardByID(ctx, standardID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return StandardModel{}, myerrors.ErrStandardNotFound
		}
		return StandardModel{}, fmt.Errorf("getting standard: %w", err)
	}

	current := existing

	if detach {
		count, err := qtx.CountStandardsByPmsSet(ctx, existing.PmsSetID)
		if err != nil {
			return StandardModel{}, fmt.Errorf("counting standards on set: %w", err)
		}
		// Só bifurca quando outra marca está de fato neste conjunto; desvincular um padrão não
		// compartilhado deixaria o conjunto antigo órfão à toa.
		if count > 1 {
			set, err := qtx.CreatePmsSet(ctx, actorID)
			if err != nil {
				return StandardModel{}, fmt.Errorf("creating pms set: %w", err)
			}
			if err := qtx.CopyPmsSetValues(ctx, sqlc.CopyPmsSetValuesParams{
				PmsSetID:   set.ID,
				PmsSetID_2: existing.PmsSetID,
			}); err != nil {
				return StandardModel{}, fmt.Errorf("copying pms values: %w", err)
			}
			current, err = qtx.UpdateBrandStandardPmsSet(ctx, sqlc.UpdateBrandStandardPmsSetParams{
				ID:        standardID,
				PmsSetID:  set.ID,
				UpdatedBy: actorID,
			})
			if err != nil {
				return StandardModel{}, fmt.Errorf("detaching standard: %w", err)
			}
		}
	}

	if name != nil {
		current, err = qtx.UpdateBrandStandardName(ctx, sqlc.UpdateBrandStandardNameParams{
			ID:        standardID,
			Name:      *name,
			UpdatedBy: actorID,
		})
		if err != nil {
			if helpers.IsUniqueViolation(err) {
				return StandardModel{}, myerrors.ErrStandardNameUnavailable
			}
			return StandardModel{}, fmt.Errorf("renaming standard: %w", err)
		}
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "standard_updated",
		Entity:    eventEntity,
		CreatedBy: actorID,
	})
	if err != nil {
		return FromDB(current), fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return StandardModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromDB(current), nil
}

func (s *StandardService) DeleteStandard(ctx context.Context, standardID, actorID uuid.UUID) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	existing, err := qtx.GetBrandStandardByID(ctx, standardID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrStandardNotFound
		}
		return fmt.Errorf("getting standard: %w", err)
	}

	if err := qtx.DeleteBrandStandard(ctx, standardID); err != nil {
		return fmt.Errorf("deleting standard: %w", err)
	}

	remaining, err := qtx.CountStandardsByPmsSet(ctx, existing.PmsSetID)
	if err != nil {
		return fmt.Errorf("counting standards on set: %w", err)
	}
	// Um conjunto sem referência é inalcançável: o admin nunca lista conjuntos, então
	// mantê-lo acumularia linhas invisíveis para sempre.
	if remaining == 0 {
		if err := qtx.DeletePmsSet(ctx, existing.PmsSetID); err != nil {
			return fmt.Errorf("deleting orphaned pms set: %w", err)
		}
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "standard_deleted",
		Entity:    eventEntity,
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

// ListSharingBrandsForStandard existe porque compartilhar é ter duas linhas de brand_standards no
// mesmo pms_set_id; exportado para create/update devolverem o estado real, não assumirem nenhum.
func (s *StandardService) ListSharingBrandsForStandard(
	ctx context.Context,
	pmsSetID, standardID uuid.UUID,
) ([]SharingBrandModel, error) {
	sharing, err := s.q.ListSharingBrands(ctx, sqlc.ListSharingBrandsParams{
		PmsSetID: pmsSetID,
		ID:       standardID,
	})
	if err != nil {
		return nil, fmt.Errorf("listing sharing brands: %w", err)
	}
	shared := make([]SharingBrandModel, 0, len(sharing))
	for _, b := range sharing {
		shared = append(shared, SharingBrandModel{BrandID: b.ID, BrandName: b.Name})
	}
	return shared, nil
}

func (s *StandardService) ListStandardsForBrand(
	ctx context.Context,
	brandID uuid.UUID,
) ([]StandardWithSharingModel, error) {
	rows, err := s.q.ListBrandStandardsByBrand(ctx, brandID)
	if err != nil {
		return nil, fmt.Errorf("listing standards: %w", err)
	}

	out := make([]StandardWithSharingModel, 0, len(rows))
	for _, r := range rows {
		shared, err := s.ListSharingBrandsForStandard(ctx, r.PmsSetID, r.ID)
		if err != nil {
			return nil, err
		}
		out = append(out, StandardWithSharingModel{StandardModel: FromDB(r), SharedWith: shared})
	}
	return out, nil
}

func (s *StandardService) ListPmsValues(
	ctx context.Context,
	standardID uuid.UUID,
) ([]PmsValueModel, error) {
	std, err := s.q.GetBrandStandardByID(ctx, standardID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, myerrors.ErrStandardNotFound
		}
		return nil, fmt.Errorf("getting standard: %w", err)
	}

	rows, err := s.q.ListPmsValuesByStandard(ctx, std.PmsSetID)
	if err != nil {
		return nil, fmt.Errorf("listing pms values: %w", err)
	}

	out := make([]PmsValueModel, 0, len(rows))
	for _, r := range rows {
		out = append(out, PmsValueModel{
			CultivarID:   r.CultivarID,
			CultivarName: r.CultivarName,
			Pms:          NumericToFloat(r.Pms),
		})
	}
	return out, nil
}

func (s *StandardService) SetPmsValue(
	ctx context.Context,
	standardID, cultivarID uuid.UUID,
	pms float64,
	actorID uuid.UUID,
) error {
	if err := validatePms(pms); err != nil {
		return err
	}

	numeric, err := ToNumeric(pms)
	if err != nil {
		return err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	std, err := qtx.GetBrandStandardByID(ctx, standardID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrStandardNotFound
		}
		return fmt.Errorf("getting standard: %w", err)
	}

	if err := qtx.UpsertPmsValue(ctx, sqlc.UpsertPmsValueParams{
		PmsSetID:   std.PmsSetID,
		CultivarID: cultivarID,
		Pms:        numeric,
	}); err != nil {
		return fmt.Errorf("setting pms value: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "standard_pms_updated",
		Entity:    eventEntity,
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

func (s *StandardService) ClearPmsValue(
	ctx context.Context,
	standardID, cultivarID, actorID uuid.UUID,
) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	std, err := qtx.GetBrandStandardByID(ctx, standardID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrStandardNotFound
		}
		return fmt.Errorf("getting standard: %w", err)
	}

	if err := qtx.DeletePmsValue(ctx, sqlc.DeletePmsValueParams{
		PmsSetID:   std.PmsSetID,
		CultivarID: cultivarID,
	}); err != nil {
		return fmt.Errorf("clearing pms value: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "standard_pms_cleared",
		Entity:    eventEntity,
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

// ListAllStandards alimenta o seletor de origem entre marcas do diálogo de criação do admin.
func (s *StandardService) ListAllStandards(ctx context.Context) ([]StandardWithBrandModel, error) {
	rows, err := s.q.ListAllBrandStandards(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing all standards: %w", err)
	}

	out := make([]StandardWithBrandModel, 0, len(rows))
	for _, r := range rows {
		out = append(out, StandardWithBrandModel{
			ID:        r.ID,
			BrandID:   r.BrandID,
			Name:      r.Name,
			BrandName: r.BrandName,
		})
	}
	return out, nil
}

func (s *StandardService) ListStandardsWithPmsForBrand(
	ctx context.Context,
	brandID uuid.UUID,
) ([]StandardWithPmsModel, error) {
	rows, err := s.q.ListStandardsWithPmsByBrand(ctx, brandID)
	if err != nil {
		return nil, fmt.Errorf("listing standards with pms: %w", err)
	}

	order := make([]uuid.UUID, 0)
	byID := make(map[uuid.UUID]*StandardWithPmsModel)

	for _, r := range rows {
		m, ok := byID[r.StandardID]
		if !ok {
			m = &StandardWithPmsModel{
				ID:   r.StandardID,
				Name: r.StandardName,
				Pms:  make(map[uuid.UUID]float64),
			}
			byID[r.StandardID] = m
			order = append(order, r.StandardID)
		}
		// LEFT JOIN: um padrão sem valores gera uma linha com cultivar_id nulo, que não pode
		// virar entrada no map.
		if r.CultivarID != nil {
			if v := NumericToFloat(r.Pms); v != nil {
				m.Pms[*r.CultivarID] = *v
			}
		}
	}

	out := make([]StandardWithPmsModel, 0, len(order))
	for _, id := range order {
		out = append(out, *byID[id])
	}
	return out, nil
}
